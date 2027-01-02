import { describe, expect, it } from 'vitest'
import { defaultPartyState } from '../state/defaults'
import type { TimelineTask } from '../state/types'
import {
  buildRunOfNight,
  dueNow,
  formatMinutes,
  formatPartyDate,
  headCount,
  parsePartyDate,
  playlistForNow,
  shiftOpenTasks,
} from './runOfNight'

const task = (id: string, offsetHours: number, status: TimelineTask['status'] = 'not_started') => ({
  id,
  title: id,
  offsetHours,
  status,
})
const START = '2027-06-05T19:00'
const at = (time: string) => new Date(`2027-06-${time}`)

describe('buildRunOfNight', () => {
  const tasks = [task('ice', -2), task('doors', 0), task('last call', 4), task('menu', -24, 'done')]

  it('asks for a date when there is none, or a damaged one', () => {
    expect(buildRunOfNight(tasks, '', at('05T12:00')).phase).toBe('no-date')
    expect(buildRunOfNight(tasks, 'soon', at('05T12:00')).phase).toBe('no-date')
  })

  it('counts down before the start', () => {
    const night = buildRunOfNight(tasks, START, at('05T16:30'))
    expect(night.phase).toBe('before')
    expect(night.minutesUntilStart).toBe(150)
    expect(night.upcoming.map((t) => t.id)).toEqual(['ice', 'doors', 'last call'])
    expect(night.overdue).toEqual([])
    expect(night.doneCount).toBe(1)
  })

  it('splits late work from what is next once the party is on', () => {
    const night = buildRunOfNight(tasks, START, at('05T19:20'))
    expect(night.phase).toBe('live')
    expect(night.overdue.map((t) => t.id)).toEqual(['ice', 'doors'])
    expect(night.overdue[1].minutesUntilDue).toBe(-20)
    expect(night.upcoming.map((t) => t.id)).toEqual(['last call'])
  })

  it('stays live past midnight and until the last task is due', () => {
    expect(buildRunOfNight(tasks, START, at('06T00:30')).phase).toBe('live')
    expect(buildRunOfNight(tasks, START, at('06T01:30')).phase).toBe('after')
    expect(buildRunOfNight([task('breakfast', 12)], START, at('06T06:00')).phase).toBe('live')
  })
})

describe('dates', () => {
  it('reads a date with no time as that day, not the day before', () => {
    expect(parsePartyDate('2027-06-05')?.getDate()).toBe(5)
    expect(formatPartyDate('2027-06-05')).toBe('Sat, Jun 5, 2027')
    expect(formatPartyDate(START)).toMatch(/Sat, Jun 5, 2027.*7:00\sPM/)
  })

  it('leaves text it cannot read alone', () => {
    expect(formatPartyDate('next Friday')).toBe('next Friday')
    expect(formatPartyDate('')).toBe('')
  })

  it.each([
    [0, '0 min'],
    [-20, '20 min'],
    [120, '2 h'],
    [135, '2 h 15 min'],
    [3 * 24 * 60, '3 days'],
  ])('writes %s minutes as %s', (minutes, text) => {
    expect(formatMinutes(minutes)).toBe(text)
  })
})

describe('headCount', () => {
  it('uses the RSVP number until there is a check-in list', () => {
    const invites = { ...defaultPartyState.invites, guestCount: 12 }
    expect(headCount({ invites, entry: defaultPartyState.entry })).toEqual({ expected: 12, arrived: 0 })
  })

  it('counts plus-ones with the person who brought them', () => {
    const entry = {
      ...defaultPartyState.entry,
      guestCheckin: [
        { id: '1', name: 'Sam', checkedIn: true, plusOnes: 2 },
        { id: '2', name: 'Ana', checkedIn: false },
      ],
    }
    expect(headCount({ invites: defaultPartyState.invites, entry })).toEqual({ expected: 4, arrived: 3 })
  })
})

describe('playlistForNow', () => {
  const music = {
    mainLink: 'https://music.example/main',
    playlists: {
      pregame: '',
      arrival: 'https://music.example/arrival',
      peak: 'javascript:alert(1)',
      late: '',
      windDown: 'https://music.example/wind-down',
    },
  }
  const linkAt = (now: Date) => playlistForNow(music, buildRunOfNight([], START, now)).link

  it('follows the night and falls back to the main playlist', () => {
    expect(linkAt(at('05T18:00'))).toBe('https://music.example/main')
    expect(linkAt(at('05T19:30'))).toBe('https://music.example/arrival')
    expect(linkAt(at('06T00:00'))).toBe('https://music.example/wind-down')
  })

  it('never offers something that is not a web address', () => {
    expect(linkAt(at('05T21:00'))).toBe('https://music.example/main')
  })
})

describe('running late', () => {
  it('moves only what is left, and knows what is due', () => {
    const tasks = [task('ice', -2, 'done'), task('doors', 0), task('cake', 1)]
    expect(dueNow(buildRunOfNight(tasks, START, at('05T19:00'))).map((t) => t.id)).toEqual(['doors'])
    const later = shiftOpenTasks(tasks, 15)
    expect(later.map((t) => t.offsetHours)).toEqual([-2, 0.25, 1.25])
    expect(dueNow(buildRunOfNight(later, START, at('05T19:00')))).toEqual([])
  })
})
