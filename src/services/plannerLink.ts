import type { PartyState, TimelineTask } from '../state/types'

/**
 * Opens an event from party-planner. The whole event travels in the link after
 * the "#", so it goes from one page to the other without passing through a server.
 *
 * party-planner writes the link in its `src/lib/runNightLink.ts`. Change both together.
 */
export interface PlannerParty {
  /** The event's page in party-planner. Also how a second import finds the same party. */
  url: string
  name: string
  /** ISO time, or empty when the event has no date. */
  startsAt: string
  place: string
  playlist: string
  guests: { name: string; plusOnes: number }[]
  /** Hours from the start; negative is before it. */
  tasks: { title: string; assignee: string; offsetHours: number }[]
  afterwards: string[]
}

const MAX_BYTES = 1_000_000
const MAX_GUESTS = 1000
const MAX_TASKS = 200

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const list = (value: unknown, max: number): unknown[] => (Array.isArray(value) ? value.slice(0, max) : [])

function webAddress(value: unknown): string {
  try {
    const url = new URL(text(value, 2000))
    return url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1' ? url.href : ''
  } catch {
    return ''
  }
}

async function inflate(code: string): Promise<string> {
  const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return out + decoder.decode()
    out += decoder.decode(value, { stream: true })
    if (out.length > MAX_BYTES) throw new Error('Too big')
  }
}

/** Tasks arrive without a time, so space them from four hours before to half an hour before. */
function spread(index: number, count: number): number {
  const step = count > 1 ? 3.5 / (count - 1) : 0
  return Math.round((-4 + index * step) * 4) / 4
}

/** Reads the part of the link after "#". Null when it isn't a party-planner event. */
export async function readPlannerLink(hash: string): Promise<PlannerParty | null> {
  try {
    const raw = JSON.parse(await inflate(hash.replace(/^#/, ''))) as Record<string, unknown>
    const url = webAddress(raw.url)
    const name = text(raw.name)
    if (raw.v !== 1 || !url || !name) return null
    const tasks = list(raw.tasks, MAX_TASKS)
      .map((entry) => (Array.isArray(entry) ? { title: text(entry[0]), assignee: text(entry[1], 80) } : null))
      .filter((task) => task !== null && task.title !== '') as { title: string; assignee: string }[]
    const startsAt = text(raw.startsAt, 40)
    return {
      url: url.replace(/\/$/, ''),
      name,
      startsAt: Number.isNaN(Date.parse(startsAt)) ? '' : startsAt,
      place: text(raw.place, 300),
      playlist: webAddress(raw.playlist),
      guests: list(raw.guests, MAX_GUESTS)
        .map((entry) =>
          Array.isArray(entry)
            ? { name: text(entry[0], 120), plusOnes: Math.min(50, Math.max(0, Math.floor(Number(entry[1]) || 0))) }
            : { name: '', plusOnes: 0 },
        )
        .filter((guest) => guest.name),
      tasks: tasks.map((task, index) => ({ ...task, offsetHours: spread(index, tasks.length) })),
      afterwards: list(raw.afterwards, MAX_TASKS).map((entry) => text(entry)).filter(Boolean),
    }
  } catch {
    return null
  }
}

const two = (n: number) => String(n).padStart(2, '0')

/** ISO time to the local "2027-06-05T19:00" that parties are saved with. */
function localTime(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
}

/** "18:30" on the day of a 19:00 party is -0.5. Early hours count as after midnight. */
export function offsetFromClock(time: string, startsAt: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  const start = new Date(startsAt)
  const offset = hours + minutes / 60 - (start.getHours() + start.getMinutes() / 60)
  return offset < -14 ? offset + 24 : offset
}

export function clockFromOffset(offsetHours: number, startsAt: string): string {
  const due = new Date(Date.parse(startsAt) + offsetHours * 3_600_000)
  return `${two(due.getHours())}:${two(due.getMinutes())}`
}

/** Keys each guest by name, and the second Sam as a different person from the first. */
function byName<T extends { name: string }>(guests: T[]): [string, T][] {
  const seen = new Map<string, number>()
  return guests.map((guest) => {
    const nth = (seen.get(guest.name) ?? 0) + 1
    seen.set(guest.name, nth)
    return [`${guest.name}#${nth}`, guest]
  })
}

/**
 * Puts an event into a party. Used for a new party and for a second import, so it
 * keeps who has arrived, which tasks are done and the times already set.
 */
export function applyPlannerParty(party: PartyState, incoming: PlannerParty): PartyState {
  const again = party.core.plannerUrl === incoming.url
  const arrived = new Map(again ? byName(party.entry.guestCheckin ?? []) : [])
  const invited = byName(incoming.guests)
  const guests = invited.map(([key, guest]) => ({
    id: `planner-${key}`,
    checkedIn: false,
    ...arrived.get(key),
    ...guest,
  }))
  // Anyone added at the door, or already in, stays on the list.
  const keys = new Set(invited.map(([key]) => key))
  const doorGuests = [...arrived]
    .filter(([key, guest]) => !keys.has(key) && (guest.checkedIn || !guest.id.startsWith('planner-')))
    .map(([, guest]) => guest)

  const known = new Set(again ? party.timeline.tasks.map((task) => task.title) : [])
  const newTasks = incoming.tasks
    .filter((task) => !known.has(task.title))
    .map(
      (task): TimelineTask => ({
        id: crypto.randomUUID(),
        title: task.title,
        offsetHours: task.offsetHours,
        status: 'not_started',
        ...(task.assignee ? { assignee: task.assignee } : {}),
      }),
    )
  const checklist = new Set([...(again ? party.postParty.cleanupChecklist : []), ...incoming.afterwards])

  return {
    ...party,
    core: {
      ...party.core,
      name: incoming.name,
      date: incoming.startsAt ? localTime(incoming.startsAt) : party.core.date,
      location: incoming.place,
      plannerUrl: incoming.url,
      onboardingComplete: true,
    },
    invites: {
      ...party.invites,
      guestCount: guests.reduce((sum, guest) => sum + 1 + guest.plusOnes, 0),
    },
    entry: { ...party.entry, guestCheckin: [...guests, ...doorGuests] },
    timeline: {
      ...party.timeline,
      tasks: again ? [...party.timeline.tasks, ...newTasks] : newTasks.length ? newTasks : party.timeline.tasks,
    },
    music: { ...party.music, mainLink: incoming.playlist || party.music.mainLink },
    postParty: {
      ...party.postParty,
      cleanupChecklist: checklist.size ? [...checklist] : party.postParty.cleanupChecklist,
    },
  }
}
