import { byFormula } from '../chemistry/formula'

export const tabs = ['reaction', 'calculator', 'history'] as const
export type Tab = typeof tabs[number]
export const modes = ['builder', 'products', 'balance'] as const
export type Mode = typeof modes[number]
export type Replay = { tab: 'reaction' | 'calculator'; mode?: Mode; fields: Record<string, string> }
export type HistoryEntry = { id: string; date: number; label: string; result: string; replay: Replay }
export const STORAGE_KEY = 'pixel-chemistry-lab'
export const inventorySize = 18
type Stored = { version: 1; tab: Tab; slots: (string | null)[]; history: HistoryEntry[] }
const empty = (): Stored => ({ version: 1, tab: 'reaction', slots: Array(inventorySize).fill(null), history: [] })

function entryValid(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false
  const { id, date, label, result, replay } = value as Partial<HistoryEntry>
  return typeof id === 'string' && typeof date === 'number' && Math.abs(date) <= 8.64e15
    && typeof label === 'string' && typeof result === 'string'
    && !!replay && (replay.tab === 'calculator' || replay.tab === 'reaction')
    && (replay.mode === undefined || modes.includes(replay.mode))
    && !!replay.fields && typeof replay.fields === 'object' && !Array.isArray(replay.fields)
    && Object.values(replay.fields).every(field => typeof field === 'string')
}

export function readStorage(): Stored {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Stored> | null
    if (data?.version !== 1) return empty()
    const result = empty()
    if (data.tab && tabs.includes(data.tab)) result.tab = data.tab
    if (Array.isArray(data.slots)) {
      const seen = new Set()
      result.slots = result.slots.map((_, i) => {
        const formula = data.slots?.[i]
        if (typeof formula !== 'string' || seen.has(formula) || !byFormula.has(formula)) return null
        seen.add(formula)
        return formula
      })
    }
    if (Array.isArray(data.history)) result.history = data.history.filter(entryValid).slice(0, 100)
    return result
  } catch {
    return empty()
  }
}

export function writeStorage(value: Stored) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
