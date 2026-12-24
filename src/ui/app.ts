/**
 * App-level UI state outside the game rules: which screen is up (loading → title → game), and what is
 * saved in localStorage (best record, walkthrough seen). Tiny external store, like src/game/store.ts.
 */
import { GAME } from '../game/config'
import { isBetter, parseBest, type BestRecord } from '../game/ranking'

export type Screen = 'loading' | 'title' | 'game'

interface AppState {
  screen: Screen
  /** The 3D scene finished loading its models and rendered. */
  sceneReady: boolean
}

let state: AppState = { screen: 'loading', sceneReady: false }
const listeners = new Set<() => void>()

export const app = {
  get: () => state,
  set(patch: Partial<AppState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

// ------------------------------------------------------------------ localStorage

const key = (k: string) => GAME.storagePrefix + k

function read(k: string): string | null {
  try {
    return localStorage.getItem(key(k))
  } catch {
    return null
  }
}

function write(k: string, v: string) {
  try {
    localStorage.setItem(key(k), v)
  } catch {
    /* storage blocked: the game still works, it just forgets */
  }
}

/** `toast-griddle_best`: the player's best shift on this device. */
export const loadBest = () => parseBest(read('best'))

/** Keep `rec` if it beats the saved best; true when it did. */
export function saveBest(rec: BestRecord): boolean {
  if (!isBetter(rec, loadBest())) return false
  write('best', JSON.stringify(rec))
  return true
}

export const tutorialDone = () => read('tutorial') === 'done'
export const markTutorialDone = () => write('tutorial', 'done')
