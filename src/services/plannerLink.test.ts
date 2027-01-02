// @vitest-environment node
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { defaultPartyState } from '../state/defaults'
import { applyPlannerParty, clockFromOffset, offsetFromClock, readPlannerLink, type PlannerParty } from './plannerLink'

const code = (data: unknown) => '#' + deflateRawSync(JSON.stringify(data)).toString('base64url')

/** What party-planner sends; its own test checks the same shape. */
const sent = {
  v: 1,
  url: 'https://planner.test/events/e1',
  name: 'Roof party',
  startsAt: new Date('2027-06-05T19:00').toISOString(),
  place: 'Fifth floor',
  playlist: 'https://open.spotify.com/playlist/1',
  guests: [['Zoë', 2], ['Sam', 0]],
  tasks: [['Move chairs', ''], ['Chill drinks', 'Ana']],
  afterwards: ['Send thanks'],
}
const read = async (more = {}) => (await readPlannerLink(code({ ...sent, ...more }))) as PlannerParty

describe('readPlannerLink', () => {
  it('reads an event and spaces its tasks before the start', async () => {
    const party = await read()
    expect(party).toMatchObject({ name: 'Roof party', guests: [{ name: 'Zoë', plusOnes: 2 }, { name: 'Sam', plusOnes: 0 }] })
    expect(party.tasks).toEqual([
      { title: 'Move chairs', assignee: '', offsetHours: -4 },
      { title: 'Chill drinks', assignee: 'Ana', offsetHours: -0.5 },
    ])
  })

  it('turns down links that are cut short, foreign or unsafe', async () => {
    expect(await readPlannerLink('')).toBeNull()
    expect(await readPlannerLink(code(sent).slice(0, 60))).toBeNull()
    expect(await readPlannerLink(code({ ...sent, v: 2 }))).toBeNull()
    expect(await readPlannerLink(code({ ...sent, url: 'javascript:alert(1)' }))).toBeNull()
    expect((await read({ playlist: 'javascript:alert(1)' })).playlist).toBe('')
    expect((await read({ guests: 'x', tasks: [[7]], startsAt: 'soon' }))).toMatchObject({ guests: [], tasks: [], startsAt: '' })
    expect(await readPlannerLink(code({ ...sent, place: 'x'.repeat(2_000_000) }))).toBeNull()
  })
})

describe('task times', () => {
  const start = new Date('2027-06-05T19:00').toISOString()
  it('turns clock times into hours from the start, past midnight too', () => {
    expect(offsetFromClock('18:30', start)).toBe(-0.5)
    expect(offsetFromClock('21:00', start)).toBe(2)
    expect(offsetFromClock('01:00', start)).toBe(6)
    expect(clockFromOffset(-0.5, start)).toBe('18:30')
  })
})

describe('applyPlannerParty', () => {
  it('fills a new party', async () => {
    const party = applyPlannerParty(defaultPartyState, await read())
    expect(party.core).toMatchObject({ name: 'Roof party', date: '2027-06-05T19:00', plannerUrl: sent.url })
    expect(party.invites.guestCount).toBe(4)
    expect(party.timeline.tasks.map((t) => t.title)).toEqual(['Move chairs', 'Chill drinks'])
    expect(party.postParty.cleanupChecklist).toEqual(['Send thanks'])
  })

  it('keeps two guests with one name apart', async () => {
    const twoSams = await read({ guests: [['Sam', 0], ['Sam', 1]] })
    const first = applyPlannerParty(defaultPartyState, twoSams)
    const [a, b] = first.entry.guestCheckin!
    const oneIn = { ...first, entry: { ...first.entry, guestCheckin: [a, { ...b, checkedIn: true }] } }
    const again = applyPlannerParty(oneIn, twoSams).entry.guestCheckin!
    expect(again.map((g) => g.checkedIn)).toEqual([false, true])
    expect(new Set(again.map((g) => g.id)).size).toBe(2)
  })

  it('keeps the night so far when the event is opened again', async () => {
    const first = applyPlannerParty(defaultPartyState, await read())
    const underway = {
      ...first,
      timeline: { tasks: first.timeline.tasks.map((t) => ({ ...t, status: 'done' as const, offsetHours: -2 })) },
      entry: {
        ...first.entry,
        guestCheckin: [
          ...first.entry.guestCheckin!.map((g) => ({ ...g, checkedIn: g.name === 'Zoë' })),
          { id: 'door', name: 'Walk-in', checkedIn: false },
        ],
      },
    }
    const again = applyPlannerParty(underway, await read({
      guests: [['Zoë', 3], ['New guest', 0]],
      tasks: [['Move chairs', ''], ['Get ice', '']],
    }))
    expect(again.entry.guestCheckin!.map((g) => [g.name, g.checkedIn, g.plusOnes])).toEqual([
      ['Zoë', true, 3], ['New guest', false, 0], ['Walk-in', false, undefined],
    ])
    expect(again.timeline.tasks.map((t) => [t.title, t.status])).toEqual([
      ['Move chairs', 'done'], ['Chill drinks', 'done'], ['Get ice', 'not_started'],
    ])
  })
})
