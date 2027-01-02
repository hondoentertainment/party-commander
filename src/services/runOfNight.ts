import type { ItemStatus, PartyState, TimelineTask } from '../state/types'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** Hours after the start (or the last task) when the night counts as finished. */
const NIGHT_LENGTH_HOURS = 6

export interface NightTask {
  id: string
  title: string
  assignee?: string
  status: ItemStatus
  dueAt: Date
  /** Negative once the task is overdue. */
  minutesUntilDue: number
}

export interface RunOfNight {
  phase: 'no-date' | 'before' | 'live' | 'after'
  startsAt: Date | null
  minutesUntilStart: number
  /** Not done and past due, longest overdue first. */
  overdue: NightTask[]
  /** Not done and still ahead, soonest first. */
  upcoming: NightTask[]
  doneCount: number
  totalCount: number
}

/** Party dates are saved as local time: "2026-06-05T19:30", or "2026-06-05" with no time. */
export function parsePartyDate(value: string): Date | null {
  if (!value) return null
  const date = new Date(value.includes('T') ? value : `${value}T00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatPartyDate(value: string): string {
  const date = parsePartyDate(value)
  if (!date) return value
  return date.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(value.includes('T') ? { hour: 'numeric', minute: '2-digit' } : {}),
  })
}

/** 5 → "5 min", 135 → "2 h 15 min", 3000 → "2 days". */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(Math.abs(minutes)))
  if (total < 60) return `${total} min`
  if (total < 48 * 60) {
    const rest = total % 60
    return `${Math.floor(total / 60)} h${rest ? ` ${rest} min` : ''}`
  }
  return `${Math.round(total / (24 * 60))} days`
}

export function buildRunOfNight(tasks: TimelineTask[], partyDate: string, now: Date): RunOfNight {
  const startsAt = parsePartyDate(partyDate)
  const doneCount = tasks.filter((task) => task.status === 'done').length
  const base = { startsAt, doneCount, totalCount: tasks.length }

  if (!startsAt) {
    return { ...base, phase: 'no-date', minutesUntilStart: 0, overdue: [], upcoming: [] }
  }

  const open = tasks
    .filter((task) => task.status !== 'done')
    .map((task): NightTask => {
      const dueAt = new Date(startsAt.getTime() + task.offsetHours * HOUR)
      return {
        id: task.id,
        title: task.title,
        assignee: task.assignee,
        status: task.status,
        dueAt,
        minutesUntilDue: Math.round((dueAt.getTime() - now.getTime()) / MINUTE),
      }
    })
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())

  const lastOffset = Math.max(NIGHT_LENGTH_HOURS, ...tasks.map((task) => task.offsetHours + 1))
  const endsAt = startsAt.getTime() + lastOffset * HOUR
  const phase = now < startsAt ? 'before' : now.getTime() < endsAt ? 'live' : 'after'

  return {
    ...base,
    phase,
    minutesUntilStart: Math.round((startsAt.getTime() - now.getTime()) / MINUTE),
    overdue: open.filter((task) => task.minutesUntilDue < 0),
    upcoming: open.filter((task) => task.minutesUntilDue >= 0),
  }
}

/** Moves everything still to do by this many minutes, for a night that is running late. */
export function shiftOpenTasks(tasks: TimelineTask[], minutes: number): TimelineTask[] {
  return tasks.map((task) =>
    task.status === 'done' ? task : { ...task, offsetHours: task.offsetHours + minutes / 60 },
  )
}

/** Tasks whose time has come, soonest due last. */
export function dueNow(night: RunOfNight): NightTask[] {
  return [...night.overdue, ...night.upcoming].filter((task) => task.minutesUntilDue <= 0)
}

export interface HeadCount {
  expected: number
  /** People through the door, plus-ones included. */
  arrived: number
}

/** The check-in list wins once it exists; before that, the RSVP count is all we have. */
export function headCount(state: Pick<PartyState, 'entry' | 'invites'>): HeadCount {
  const guests = state.entry.guestCheckin ?? []
  const people = (list: typeof guests) =>
    list.reduce((sum, guest) => sum + 1 + (guest.plusOnes ?? 0), 0)
  return {
    expected: guests.length ? people(guests) : state.invites.guestCount,
    arrived: people(guests.filter((guest) => guest.checkedIn)),
  }
}

export const PLAYLIST_LABELS: Record<keyof PartyState['music']['playlists'], string> = {
  pregame: 'Pregame',
  arrival: 'Arrival',
  peak: 'Peak',
  late: 'Late',
  windDown: 'Wind down',
}

/** The playlist phase for this point in the night, and its link if one is set. */
export function playlistForNow(
  music: PartyState['music'],
  night: Pick<RunOfNight, 'startsAt' | 'minutesUntilStart'>,
): { label: string; link: string } {
  const hoursIn = -night.minutesUntilStart / 60
  const phase: keyof typeof PLAYLIST_LABELS =
    !night.startsAt || hoursIn < 0
      ? 'pregame'
      : hoursIn < 1
        ? 'arrival'
        : hoursIn < 3
          ? 'peak'
          : hoursIn < 4.5
            ? 'late'
            : 'windDown'
  const own = safeLink(music.playlists[phase])
  return own
    ? { label: PLAYLIST_LABELS[phase], link: own }
    : { label: 'Main playlist', link: safeLink(music.mainLink) }
}

/** Links are typed in by hand, so only web addresses become something to tap. */
function safeLink(value: string): string {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}
