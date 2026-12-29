import { useEffect, useMemo, useState } from 'react'
import { buildRunOfNight } from '../services/runOfNight'
import { useParty } from '../state/PartyContext'

/** The party's running order against the clock, refreshed every 20 seconds. */
export function useRunOfNight() {
  const { state } = useParty()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = setInterval(refresh, 20_000)
    // Phones pause timers while the screen is off, so catch up on return.
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return useMemo(
    () => buildRunOfNight(state.timeline.tasks, state.core.date, now),
    [state.timeline.tasks, state.core.date, now],
  )
}
