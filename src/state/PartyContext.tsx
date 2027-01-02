import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { v4 as uuid } from 'uuid'
import { supabase } from '../services/auth'
import { PartyProfileService, type PartyProfile } from '../services/partyProfile'
import { PartyService, type PartyRow } from '../services/parties'
import { EventService } from '../services/events'
import { useToast } from '../context/ToastContext'
import { defaultPartyState } from './defaults'
import { applyEngines } from './engines'
import { applyPlannerParty, type PlannerParty } from '../services/plannerLink'
import { mergeStoredWithDefaults, reducer, type PartyAction } from './reducer'
import { getLastPartyId, getLocalParties, addLocalParty, updateLocalParty, isLocalParty, loadState, saveState, setLastPartyId } from './storage'
import { RESTOCK_LABELS } from './restock'
import type { PartyState } from './types'

function getLocalPartyOwnerKeys(profileId: string | null, userId: string | null): string[] {
  return [profileId, userId ? `local:${userId}` : null, 'local'].filter(
    (value): value is string => Boolean(value),
  )
}

function getLocalPartiesForOwner(profileId: string | null, userId: string | null): PartyRow[] {
  const ownerKeys = new Set(getLocalPartyOwnerKeys(profileId, userId))
  return getLocalParties().filter((party) => ownerKeys.has(party.party_profile_id)) as PartyRow[]
}

function mergePartyLists(remote: PartyRow[], local: PartyRow[]): PartyRow[] {
  const seen = new Set(remote.map((party) => party.id))
  const merged = [...remote]
  for (const party of local) {
    if (!seen.has(party.id)) {
      seen.add(party.id)
      merged.unshift(party)
    }
  }
  merged.sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  )
  return merged
}

type PartyContextValue = {
  state: PartyState
  dispatch: React.Dispatch<PartyAction>
  partyProfile: PartyProfile | null
  currentPartyId: string | null
  parties: PartyRow[]
  partyLoading: boolean
  switchParty: (id: string) => Promise<void>
  createParty: (useCurrentState?: boolean, start?: PartyState) => Promise<string>
  /** Adds a party-planner event, or refreshes the party already made from it. */
  openPlannerParty: (incoming: PlannerParty) => Promise<string>
  refreshParties: () => Promise<void>
}

const PartyContext = createContext<PartyContextValue | null>(null)

export function PartyProvider({ children }: { children: React.ReactNode }) {
  const { addToast } = useToast()
  const [partyProfile, setPartyProfile] = useState<PartyProfile | null>(null)
  const [currentPartyId, setCurrentPartyId] = useState<string | null>(null)
  const [parties, setParties] = useState<PartyRow[]>([])
  const [partyLoading, setPartyLoading] = useState(true)
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [state, dispatch] = useReducer(reducer, defaultPartyState, () => {
    const stored = loadState()
    return mergeStoredWithDefaults(stored)
  })

  const restockAlertsRef = useRef(state.live.restockAlerts)
  restockAlertsRef.current = state.live.restockAlerts

  const refreshParties = useCallback(async () => {
    const user = state.auth.user as { id: string } | null
    const localParties = getLocalPartiesForOwner(partyProfile?.id ?? null, user?.id ?? null)
    if (!partyProfile) {
      setParties(localParties)
      return
    }
    const remoteParties = await PartyService.list(partyProfile.id, user?.id)
    setParties(mergePartyLists(remoteParties, localParties))
  }, [partyProfile, state.auth.user])

  const switchParty = useCallback(
    async (id: string) => {
      const local = getLocalParties().find((p) => p.id === id) as PartyRow | undefined
      const row = local ?? (await PartyService.get(id))
      if (!row) {
        throw new Error('Party not found')
      }
      const stored = row.state as Partial<PartyState>
      const merged = mergeStoredWithDefaults(stored)
      let events = merged.events.items
      try {
        const dbEvents = local ? [] : await EventService.listByParty(id)
        if (dbEvents.length > 0) {
          events = dbEvents.map((dbEv) => {
            const stateEv = merged.events.items.find((e) => e.id === dbEv.id)
            return {
              ...dbEv,
              tasks: stateEv?.tasks,
              leads: stateEv?.leads,
              menuItems: stateEv?.menuItems,
            }
          })
        }
      } catch {
        // Fallback to embedded events from party state
      }
      dispatch({
        type: 'set_state',
        payload: { ...merged, events: { items: events }, auth: state.auth },
      })
      setCurrentPartyId(id)
      setLastPartyId(id)
      setParties((prev) => mergePartyLists(prev, [row]))
    },
    [state.auth]
  )

  const createParty = useCallback(
    async (useCurrentState = true, start?: PartyState): Promise<string> => {
      const user = state.auth.user as { id: string } | null
      const initialState = start ? { ...start, auth: state.auth } : useCurrentState ? state : { ...defaultPartyState, core: { ...defaultPartyState.core, name: '' }, auth: state.auth }
      const localOwnerKey = partyProfile?.id ?? (user?.id ? `local:${user.id}` : 'local')

      // Try Supabase first if we have a real profile
      if (partyProfile) {
        try {
          const row = await PartyService.create(partyProfile.id, initialState)
          setCurrentPartyId(row.id)
          setLastPartyId(row.id)
          setParties((prev) => mergePartyLists(prev, [row]))
          if (!useCurrentState) {
            dispatch({ type: 'set_state', payload: { ...applyEngines(initialState), auth: state.auth } })
          }
          return row.id
        } catch (error) {
          console.error('Falling back to local party creation:', error)
          // Fall through to local creation
        }
      }

      // Fallback: create locally
      const id = uuid()
      const now = new Date().toISOString()
      const { auth: _omitAuth, ...stateForStore } = initialState
      const row: PartyRow = {
        id,
        party_profile_id: localOwnerKey,
        name: initialState.core.name || 'New Party',
        state: stateForStore,
        created_at: now,
        updated_at: now,
      }
      addLocalParty(row)
      setCurrentPartyId(id)
      setLastPartyId(id)
      setParties((prev) => mergePartyLists(prev, [row]))
      if (!useCurrentState) {
        dispatch({ type: 'set_state', payload: { ...applyEngines(initialState), auth: state.auth } })
      }
      return id
    },
    [partyProfile, state]
  )

  const openPlannerParty = useCallback(
    async (incoming: PlannerParty): Promise<string> => {
      const existing = parties.find(
        (party) => (party.state as Partial<PartyState> | null)?.core?.plannerUrl === incoming.url,
      )
      if (!existing) return createParty(false, applyPlannerParty(defaultPartyState, incoming))

      const row = getLocalParties().find((party) => party.id === existing.id) ?? (await PartyService.get(existing.id))
      if (!row) throw new Error('Party not found')
      const current = mergeStoredWithDefaults(row.state as Partial<PartyState>)
      setCurrentPartyId(existing.id)
      setLastPartyId(existing.id)
      dispatch({ type: 'set_state', payload: { ...applyPlannerParty(current, incoming), auth: state.auth } })
      return existing.id
    },
    [parties, createParty, state.auth],
  )

  // Auth state change + bootstrap getSession (prevents infinite spinner if callback is delayed)
  useEffect(() => {
    let mounted = true
    const init = (user: unknown) => {
      if (mounted) dispatch({ type: 'update_auth', payload: { user, initialized: true } })
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => init(session?.user ?? null))
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) init(session?.user ?? null)
    })
    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  // Load party profile and parties when user logs in
  useEffect(() => {
    const user = state.auth.user as { id: string } | null
    if (!user?.id || !state.auth.initialized) {
      setPartyProfile(null)
      setCurrentPartyId(null)
      setParties(state.auth.initialized ? getLocalPartiesForOwner(null, null) : [])
      setPartyLoading(false)
      return
    }

    const auth = state.auth
    let cancelled = false
    setPartyLoading(true)

    ;(async () => {
      try {
        const profile = await PartyProfileService.ensureForUser(user.id)
        if (cancelled) return
        setPartyProfile(profile)

        const remoteParties = await PartyService.list(profile.id, user.id)
        const localForProfile = getLocalPartiesForOwner(profile.id, user.id)
        const list = mergePartyLists(remoteParties, localForProfile)
        if (cancelled) return
        setParties(list)

        const lastId = getLastPartyId()
        const toLoad = list.find((p) => p.id === lastId) ?? list[0]
        if (toLoad) {
          let row = await PartyService.get(toLoad.id)
          if (!row && isLocalParty(toLoad.id)) row = toLoad
          if (cancelled || !row) return
          const stored = row.state as Partial<PartyState>
          const merged = mergeStoredWithDefaults(stored)
          let events = merged.events.items
          try {
            const dbEvents = await EventService.listByParty(row.id)
            if (dbEvents.length > 0) {
              events = dbEvents.map((dbEv) => {
                const stateEv = merged.events.items.find((e) => e.id === dbEv.id)
                return {
                  ...dbEv,
                  tasks: stateEv?.tasks,
                  leads: stateEv?.leads,
                  menuItems: stateEv?.menuItems,
                }
              })
            }
          } catch {
            // Fallback to embedded events from party state
          }
          dispatch({
            type: 'set_state',
            payload: { ...merged, events: { items: events }, auth },
          })
          setCurrentPartyId(row.id)
          setLastPartyId(row.id)
        } else {
          dispatch({
            type: 'set_state',
            payload: {
              ...defaultPartyState,
              core: { ...defaultPartyState.core, name: '' },
              auth,
            },
          })
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load party profile:', err)
          const localParties = getLocalPartiesForOwner(null, user.id)
          setPartyProfile(null)
          setParties(localParties)
          const toLoad = localParties.find((party) => party.id === getLastPartyId()) ?? localParties[0]
          if (toLoad) {
            const stored = toLoad.state as Partial<PartyState>
            const merged = mergeStoredWithDefaults(stored)
            dispatch({
              type: 'set_state',
              payload: { ...merged, auth },
            })
            setCurrentPartyId(toLoad.id)
            setLastPartyId(toLoad.id)
          } else {
            dispatch({
              type: 'set_state',
              payload: {
                ...defaultPartyState,
                core: { ...defaultPartyState.core, name: '' },
                auth,
              },
            })
          }
        }
      } finally {
        if (!cancelled) setPartyLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [state.auth.user?.id, state.auth.initialized])

  // Persist: localStorage (always) + Supabase (when logged in with current party)
  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    if (!currentPartyId) return

    // A party on this device needs no account and no waiting: closing the tab
    // straight after an edit must not lose it.
    if (isLocalParty(currentPartyId)) {
      const { auth: _omitAuth2, ...rest } = state
      updateLocalParty(currentPartyId, rest, state.core.name)
      return
    }

    if (!state.auth.user) return

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = setTimeout(() => {
      PartyService.update(currentPartyId, state).catch((err) => {
        console.error('PartyService.update failed:', err)
        addToast('Could not save – check connection', 'error')
      })
      EventService.sync(currentPartyId, state.events.items).catch((err) => {
        console.error('EventService.sync failed:', err)
        addToast('Could not sync events', 'error')
      })
      saveTimeoutRef.current = null
    }, 1000)

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    }
  }, [state, currentPartyId, state.auth.user, addToast])

  // Keep the name on the home screen and in the switcher in step with the plan
  useEffect(() => {
    if (!currentPartyId || !state.core.name) return
    setParties((prev) =>
      prev.map((party) =>
        party.id === currentPartyId && party.name !== state.core.name
          ? { ...party, name: state.core.name }
          : party,
      ),
    )
  }, [currentPartyId, state.core.name])

  // Supabase Realtime: subscribe to party updates from co-hosts for live restock alerts
  useEffect(() => {
    if (!currentPartyId || isLocalParty(currentPartyId) || !state.auth.user) return

    const channel = supabase
      .channel(`party:${currentPartyId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'parties',
          filter: `id=eq.${currentPartyId}`,
        },
        (payload) => {
          const row = payload.new as PartyRow | undefined
          const remoteState = row?.state as { live?: { restockAlerts?: Record<string, boolean> } } | undefined
          const newAlerts = remoteState?.live?.restockAlerts

          if (!newAlerts || typeof newAlerts !== 'object') return

          const prevAlerts = restockAlertsRef.current
          const merged = { ...prevAlerts, ...newAlerts }

          const prevMap = prevAlerts as Record<string, boolean>
          const newlySet = (Object.keys(newAlerts) as (keyof typeof prevAlerts)[]).filter(
            (key) => newAlerts[key] === true && prevMap[key] === false,
          )

          if (newlySet.length > 0) {
            dispatch({
              type: 'update_live',
              payload: { restockAlerts: merged },
            })
            for (const key of newlySet) {
              const label = RESTOCK_LABELS[key]
              addToast(`Co-host marked ${label} needs restocking`, 'info')
            }
          } else if (JSON.stringify(merged) !== JSON.stringify(prevAlerts)) {
            dispatch({
              type: 'update_live',
              payload: { restockAlerts: merged },
            })
          }
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [currentPartyId, state.auth.user, addToast])

  const value = useMemo(
    () => ({
      state,
      dispatch,
      partyProfile,
      currentPartyId,
      parties,
      partyLoading,
      switchParty,
      createParty,
      openPlannerParty,
      refreshParties,
    }),
    [
      state,
      partyProfile,
      currentPartyId,
      parties,
      partyLoading,
      switchParty,
      createParty,
      openPlannerParty,
      refreshParties,
    ]
  )

  return <PartyContext.Provider value={value}>{children}</PartyContext.Provider>
}

export function useParty() {
  const context = useContext(PartyContext)
  if (!context) {
    throw new Error('useParty must be used within PartyProvider')
  }
  return context
}
