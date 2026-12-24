/**
 * Minimal external store around the pure reducer (no React, no deps).
 * The 3D view reads `getState()` inside useFrame (no re-render per frame);
 * the HTML UI subscribes with a selector through `useGame` (src/ui/useGame.ts).
 */
import { createInitialState, reduce, type Action, type GameState } from './state'

export interface GameStore {
  getState(): GameState
  dispatch(action: Action): void
  subscribe(listener: () => void): () => void
}

export function createGameStore(initial: GameState = createInitialState()): GameStore {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    getState: () => state,
    dispatch(action) {
      const next = reduce(state, action)
      if (next === state) return
      state = next
      listeners.forEach((l) => l())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** The app's single game instance. */
export const game = createGameStore()
