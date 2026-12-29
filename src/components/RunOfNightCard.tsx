import { Check, Clock } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { formatMinutes, type NightTask, type RunOfNight } from '../services/runOfNight'
import { cn } from './ui/utils'
import { Card, CardTitle } from './ui/Card'

const UPCOMING_SHOWN = 4

function clock(date: Date) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

function headline(night: RunOfNight) {
  if (night.phase === 'before') return `Starts in ${formatMinutes(night.minutesUntilStart)}`
  if (night.phase === 'live') return `Party on for ${formatMinutes(night.minutesUntilStart)}`
  return 'The night is over'
}

export function RunOfNightCard({
  night,
  onDone,
}: {
  night: RunOfNight
  onDone: (taskId: string) => void
}) {
  const { eventId } = useParams()

  if (night.phase === 'no-date') {
    return (
      <Card>
        <CardTitle>Run of the night</CardTitle>
        <p className="mt-2 text-sm text-slate-300">
          Set when the party starts and this page counts down, then tells you what to do next.
        </p>
        <Link
          to={`/event/${eventId}/plan`}
          className="mt-4 inline-block rounded-xl bg-emerald-500/20 px-4 py-2.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/30"
        >
          Set the start time
        </Link>
      </Card>
    )
  }

  const upcoming = night.upcoming.slice(0, UPCOMING_SHOWN)

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <CardTitle className="text-xl">{headline(night)}</CardTitle>
        <p className="text-sm text-slate-400">
          {night.doneCount} of {night.totalCount} done
        </p>
      </div>

      {night.overdue.length > 0 && (
        <TaskGroup title={night.phase === 'after' ? 'Left undone' : 'Overdue'}>
          {night.overdue.map((task) => (
            <TaskRow key={task.id} task={task} onDone={onDone} overdue={night.phase !== 'after'} />
          ))}
        </TaskGroup>
      )}

      {upcoming.length > 0 && (
        <TaskGroup title="Next">
          {upcoming.map((task) => (
            <TaskRow key={task.id} task={task} onDone={onDone} />
          ))}
        </TaskGroup>
      )}

      {night.overdue.length + night.upcoming.length === 0 && (
        <p className="mt-4 text-sm text-emerald-300">Everything on the timeline is done.</p>
      )}

      <Link
        to={`/event/${eventId}/${night.phase === 'after' ? 'post-party' : 'timeline'}`}
        className="mt-5 inline-block text-sm font-semibold text-emerald-400 hover:text-emerald-300"
      >
        {night.phase === 'after' ? 'Write up how it went' : 'Edit the timeline'}
      </Link>
    </Card>
  )
}

function TaskGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5" aria-label={title}>
      <h5 className="text-sm font-semibold text-slate-400">{title}</h5>
      <ul className="mt-2 space-y-2">{children}</ul>
    </section>
  )
}

function TaskRow({
  task,
  onDone,
  overdue = false,
}: {
  task: NightTask
  onDone: (taskId: string) => void
  overdue?: boolean
}) {
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-xl border p-3',
        overdue ? 'border-rose-500/30 bg-rose-500/10' : 'border-white/[0.06] bg-white/[0.03]',
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium text-white">{task.title}</p>
        <p className={cn('mt-0.5 flex items-center gap-1.5 text-sm', overdue ? 'text-rose-300' : 'text-slate-400')}>
          <Clock className="size-3.5 shrink-0" aria-hidden />
          {clock(task.dueAt)},{' '}
          {task.minutesUntilDue < 0
            ? `${formatMinutes(task.minutesUntilDue)} ago`
            : `in ${formatMinutes(task.minutesUntilDue)}`}
          {task.assignee ? ` · ${task.assignee}` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onDone(task.id)}
        aria-label={`Mark done: ${task.title}`}
        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/30 active:scale-95"
      >
        <Check className="size-4" aria-hidden />
        Done
      </button>
    </li>
  )
}
