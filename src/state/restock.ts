import type { LiveState } from './types'

export type RestockKey = keyof LiveState['restockAlerts']

export const RESTOCK_LABELS: Record<RestockKey, string> = {
  ice: 'Ice',
  cups: 'Cups',
  mixers: 'Mixers',
  trash: 'Trash',
  napkins: 'Napkins',
  bathroom: 'Bathroom',
}

export const RESTOCK_KEYS = Object.keys(RESTOCK_LABELS) as RestockKey[]
