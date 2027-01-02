import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, CardTitle } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { clockFromOffset, offsetFromClock, readPlannerLink, type PlannerParty } from '../services/plannerLink'
import { formatPartyDate } from '../services/runOfNight'
import { useParty } from '../state/PartyContext'
import { setGuestModeEnabled } from '../state/storage'
import type { PartyState } from '../state/types'

/** Shows an event sent from party-planner, asks when each task happens, then opens Live. */
export function ImportPage() {
  const { state, parties, partyLoading, openPlannerParty } = useParty()
  const navigate = useNavigate()
  const [party, setParty] = useState<PlannerParty | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    void readPlannerLink(window.location.hash).then(setParty)
  }, [])

  if (party === undefined || !state.auth.initialized || partyLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#020617]">
        <Loader2 className="size-10 animate-spin text-emerald-500" aria-label="Opening your party" />
      </main>
    )
  }

  if (party === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#020617] px-6 text-center">
        <h1 className="text-2xl font-bold text-white">This link is incomplete</h1>
        <p className="max-w-md text-slate-300">
          In Party Planner, open your event and choose “Run the night” again. Long links can get cut off in messages.
        </p>
        <Link to="/" className="font-semibold text-emerald-400">Go to your parties</Link>
      </main>
    )
  }

  const existing = parties.find((row) => (row.state as Partial<PartyState> | null)?.core?.plannerUrl === party.url)
  const knownTasks = new Set((existing?.state as Partial<PartyState> | undefined)?.timeline?.tasks.map((t) => t.title))
  const people = party.guests.reduce((sum, guest) => sum + 1 + guest.plusOnes, 0)
  const toTime = party.startsAt ? party.tasks.filter((task) => !knownTasks.has(task.title)) : []

  const setTime = (title: string, time: string) => {
    if (!time) return
    setParty({
      ...party,
      tasks: party.tasks.map((task) =>
        task.title === title ? { ...task, offsetHours: offsetFromClock(time, party.startsAt) } : task,
      ),
    })
  }

  const open = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const id = await openPlannerParty(party)
      if (!state.auth.user) setGuestModeEnabled(true)
      navigate(`/event/${id}/live`, { replace: true })
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#020617] px-4 py-10">
      <div className="mx-auto max-w-lg space-y-6">
        <div>
          <p className="text-sm font-semibold text-emerald-400">From Party Planner</p>
          <h1 className="mt-1 text-3xl font-bold text-white">{party.name}</h1>
          <p className="mt-2 text-slate-300">
            {party.startsAt ? formatPartyDate(toLocal(party.startsAt)) : 'No start time yet'}
            {party.place ? `, ${party.place}` : ''}
          </p>
          <p className="text-slate-300">
            {people === 1 ? '1 person' : `${people} people`} on the door list.
          </p>
        </div>

        {toTime.length > 0 && (
          <Card>
            <CardTitle>When does each one happen?</CardTitle>
            <p className="mt-1 text-sm text-slate-400">These times are a guess. Live calls each task out at its time.</p>
            <ul className="mt-4 space-y-2">
              {toTime.map((task) => (
                <li key={task.title}>
                  <label className="flex items-center justify-between gap-3 text-sm text-white">
                    <span className="min-w-0">{task.title}</span>
                    <Input
                      type="time"
                      className="w-32 shrink-0"
                      value={clockFromOffset(task.offsetHours, party.startsAt)}
                      onChange={(e) => setTime(task.title, e.target.value)}
                    />
                  </label>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {failed && <p role="alert" className="text-sm text-rose-300">That didn’t save. Try again.</p>}
        <Button type="button" size="lg" className="w-full" disabled={busy} onClick={open}>
          {existing ? 'Update this party' : 'Run this party'}
        </Button>
        <p className="text-center text-sm text-slate-400">
          {existing
            ? 'Keeps who has arrived, what is done and the times you set.'
            : state.auth.user
              ? 'Saved to your account.'
              : 'Saved on this device. No account needed.'}
        </p>
      </div>
    </main>
  )
}

/** Same local wall-clock form that parties are saved with. */
function toLocal(iso: string) {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
