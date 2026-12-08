import { useSyncExternalStore } from 'react'
import type { Symptom } from './types'

export type SheetState =
  | { type: 'odometer' }
  | { type: 'service'; partIds?: string[]; editId?: number }
  | { type: 'symptom'; editId?: number; preset?: Partial<Pick<Symptom, 'title' | 'category' | 'severity' | 'description'>> }
  | { type: 'check' }
  | { type: 'fuel'; editId?: number }
  | { type: 'oil'; editId?: number }
  | { type: 'actions' }
  | null

/** How long the sheet takes to slide away before it unmounts */
export const SHEET_EXIT_MS = 260

let state: SheetState = null
let leaving = false
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function openSheet(s: SheetState) {
  clearTimeout(timer)
  leaving = false
  state = s
  emit()
}

/** Plays the exit animation, then unmounts the sheet */
export function closeSheet() {
  if (!state || leaving) return
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) return openSheet(null)
  leaving = true
  emit()
  timer = setTimeout(() => openSheet(null), SHEET_EXIT_MS)
}

export function useSheet(): SheetState {
  return useSyncExternalStore(subscribe, () => state)
}

export function useSheetLeaving(): boolean {
  return useSyncExternalStore(subscribe, () => leaving)
}
