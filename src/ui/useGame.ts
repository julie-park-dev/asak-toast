import { useCallback, useRef, useSyncExternalStore } from 'react'
import { game } from '../game/store'
import type { GameState } from '../game/state'

/**
 * Structural equality for plain data (arrays / objects / primitives). Selectors here return small
 * values, and useSyncExternalStore needs the same snapshot back while the data is unchanged.
 */
export function dataEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  if (ka.length !== kb.length) return false
  return ka.every((k) => dataEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/**
 * Subscribe to a slice of the game state. The store ticks every frame, so selectors should
 * return coarse values (rounded seconds, ids) to keep React re-renders rare.
 */
export function useGame<T>(selector: (s: GameState) => T, equal: (a: T, b: T) => boolean = dataEqual): T {
  const last = useRef<{ value: T } | null>(null)
  const getSnapshot = useCallback(() => {
    const next = selector(game.getState())
    if (last.current && equal(last.current.value, next)) return last.current.value
    last.current = { value: next }
    return next
  }, [selector, equal])
  return useSyncExternalStore(game.subscribe, getSnapshot, getSnapshot)
}
