import { useCallback, useEffect, useRef, useState } from 'react'
import { dueNow, type RunOfNight } from '../services/runOfNight'

/** Two soft notes, made on the device so they play with no connection. */
function chime(audio: AudioContext) {
  void audio.resume()
  for (const [index, pitch] of [880, 1175].entries()) {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    const start = audio.currentTime + index * 0.25
    tone.frequency.value = pitch
    volume.gain.setValueAtTime(0.0001, start)
    volume.gain.exponentialRampToValueAtTime(0.4, start + 0.03)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.7)
    tone.connect(volume).connect(audio.destination)
    tone.start(start)
    tone.stop(start + 0.75)
  }
}

/** Keeps the screen on and chimes as each task comes due. Starts from a tap, as browsers require. */
export function useCues(night: RunOfNight) {
  const [on, setOn] = useState(false)
  const [screenStaysOn, setScreenStaysOn] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const called = useRef(new Set<string>())

  const toggle = useCallback(() => {
    if (on) {
      setOn(false)
      return
    }
    audio.current ??= new AudioContext()
    chime(audio.current)
    // What is already late is on screen; only call out what comes due from here.
    called.current = new Set(dueNow(night).map((task) => task.id))
    setOn(true)
  }, [on, night])

  useEffect(() => {
    if (!on || !audio.current) return
    const due = dueNow(night)
    const fresh = due.filter((task) => !called.current.has(task.id))
    // A task moved later is called out again when its new time comes.
    called.current = new Set(due.map((task) => task.id))
    if (fresh.length === 0) return
    chime(audio.current)
    navigator.vibrate?.([200, 100, 200])
  }, [on, night])

  useEffect(() => {
    if (!on) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const hold = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null
        if (stopped) await lock?.release()
        else setScreenStaysOn(lock !== null)
      } catch {
        setScreenStaysOn(false)
      }
    }
    void hold()
    // Browsers drop the lock when the page is hidden.
    document.addEventListener('visibilitychange', hold)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [on])

  return { on, screenStaysOn, toggle }
}
