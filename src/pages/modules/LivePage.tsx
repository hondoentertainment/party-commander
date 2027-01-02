import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useParty } from '../../state/PartyContext'
import { cn } from '../../components/ui/utils'
import { Button } from '../../components/ui/Button'
import { Card, CardTitle } from '../../components/ui/Card'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Input } from '../../components/ui/Input'
import { RunOfNightCard } from '../../components/RunOfNightCard'
import { useCues } from '../../hooks/useCues'
import { useRunOfNight } from '../../hooks/useRunOfNight'
import { headCount, playlistForNow, shiftOpenTasks } from '../../services/runOfNight'
import { RESTOCK_KEYS, RESTOCK_LABELS, type RestockKey } from '../../state/restock'

const RESTOCK_ICONS: Record<RestockKey, string> = {
  ice: '🧊',
  cups: '🥤',
  mixers: '🍹',
  trash: '🗑️',
  napkins: '🧻',
  bathroom: '🚽',
}

export function LivePage() {
  const { state, dispatch } = useParty()
  const [confirmingRemove, setConfirmingRemove] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [shifted, setShifted] = useState(0)

  const { eventId } = useParams()
  const night = useRunOfNight()
  const cues = useCues(night)
  const playlist = playlistForNow(state.music, night)
  const people = headCount(state)

  const markTaskDone = (id: string) => {
    dispatch({
      type: 'update_timeline',
      payload: {
        tasks: state.timeline.tasks.map((task) =>
          task.id === id ? { ...task, status: 'done' as const } : task,
        ),
      },
    })
  }

  const shift = (minutes: number) => {
    dispatch({ type: 'update_timeline', payload: { tasks: shiftOpenTasks(state.timeline.tasks, minutes) } })
    setShifted((total) => total + minutes)
  }

  const toggleAlert = (key: RestockKey) => {
    dispatch({
      type: 'update_live',
      payload: {
        restockAlerts: {
          ...state.live.restockAlerts,
          [key]: !state.live.restockAlerts[key],
        },
      },
    })
  }

  const addNote = () => {
    if (!note.trim()) return
    dispatch({
      type: 'update_live',
      payload: { quickNotes: [...state.live.quickNotes, note.trim()] },
    })
    setNote('')
  }

  const removeNote = (text: string) => {
    dispatch({
      type: 'update_live',
      payload: { quickNotes: state.live.quickNotes.filter((n) => n !== text) },
    })
  }

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <h3 className="text-2xl font-semibold text-white">Live Party Mode</h3>
      <p className="text-sm text-slate-300">What to do next, who is here, and what is running low.</p>

      <RunOfNightCard night={night} onDone={markTaskDone} />

      {(night.phase === 'before' || night.phase === 'live') && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <CardTitle>{cues.on ? 'Cues are on' : 'Call out each task'}</CardTitle>
              <p className="mt-1 text-sm text-slate-400">
                {cues.on
                  ? cues.screenStaysOn
                    ? 'This phone stays awake and chimes when something is due.'
                    : 'Chimes when something is due. This browser can’t keep the screen on, so turn off auto-lock.'
                  : 'Keeps the screen on and chimes when something is due. Works without signal.'}
              </p>
            </div>
            <Button type="button" variant={cues.on ? 'outline' : undefined} onClick={cues.toggle} aria-pressed={cues.on}>
              {cues.on ? 'Turn off' : 'Turn on cues'}
            </Button>
          </div>
          {night.overdue.length + night.upcoming.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/5 pt-4">
              <p className="text-sm text-slate-300">Running late? Move everything left.</p>
              {[15, 30].map((minutes) => (
                <Button key={minutes} type="button" variant="outline" onClick={() => shift(minutes)}>
                  {minutes} min later
                </Button>
              ))}
              {shifted !== 0 && (
                <Button type="button" variant="ghost" onClick={() => shift(-shifted)}>
                  Undo {shifted} min
                </Button>
              )}
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>Music for now</CardTitle>
          {playlist.link ? (
            <a
              href={playlist.link}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-500/20 px-4 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/30"
            >
              Open {playlist.label}
            </a>
          ) : (
            <p className="mt-2 text-sm text-slate-300">
              No playlist yet.{' '}
              <Link to={`/event/${eventId}/music`} className="font-semibold text-emerald-400">
                Add one
              </Link>
            </p>
          )}
        </Card>

        <Card>
          <CardTitle>Who is here</CardTitle>
          <p className="mt-2 text-sm text-slate-300">
            <span className="text-2xl font-bold text-white">{people.arrived}</span> of{' '}
            {people.expected} arrived.{' '}
            <Link to={`/event/${eventId}/entry`} className="font-semibold text-emerald-400">
              Check people in
            </Link>
          </p>
        </Card>
      </div>

      <Card>
        <CardTitle>Running low</CardTitle>
        <p className="mt-2 text-sm text-slate-400">Tap what needs a top-up. Co-hosts signed in to this party see it too.</p>
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3">
          {RESTOCK_KEYS.map((key) => {
            const value = Boolean(state.live.restockAlerts[key])
            return (
            <button
              key={key}
              type="button"
              aria-pressed={value}
              onClick={() => toggleAlert(key)}
              className={cn(
                'group relative flex flex-col items-center gap-3 rounded-[2rem] border p-6 transition-all duration-300 active:scale-95',
                value
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-400 shadow-[0_0_30px_rgba(244,63,94,0.2)]'
                  : 'border-white/5 bg-white/5 text-slate-400 hover:bg-white/10'
              )}
            >
              <div className={cn(
                'flex size-12 items-center justify-center rounded-2xl transition-all duration-300',
                value ? 'bg-rose-500/20 shadow-[0_0_15px_rgba(244,63,94,0.3)]' : 'bg-black/40'
              )}>
                <span aria-hidden>{RESTOCK_ICONS[key]}</span>
              </div>
              <span className="text-xs font-bold uppercase tracking-widest">{RESTOCK_LABELS[key]}</span>
              {value && (
                <div className="absolute -right-1 -top-1 size-3 rounded-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.8)] animate-pulse" />
              )}
            </button>
            )
          })}
        </div>
      </Card>

      <Card>
        <CardTitle>Quick notes</CardTitle>
        <div className="mt-4 flex gap-2">
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="flex-1"
            placeholder="Need more ice by 9 PM"
          />
          <Button type="button" onClick={addNote}>
            Add
          </Button>
        </div>
        <ul className="mt-4 space-y-2 text-sm text-slate-300">
          {state.live.quickNotes.map((entry) => (
            <li
              key={entry}
              className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2"
            >
              {entry}
              <Button
                variant="ghost"
                onClick={() => setConfirmingRemove(entry)}
                className="text-xs"
                aria-label={`Remove note: ${entry}`}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      <ConfirmDialog
        open={!!confirmingRemove}
        onClose={() => setConfirmingRemove(null)}
        onConfirm={() => { if (confirmingRemove) removeNote(confirmingRemove) }}
        title="Remove note"
        description={
          confirmingRemove
            ? `Remove "${confirmingRemove}"? This cannot be undone.`
            : ''
        }
      />
    </div>
  )
}

export default LivePage
