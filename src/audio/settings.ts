/**
 * Sound on/off (saved as `toast-griddle_sound`) and the AudioContext, which must be created or resumed
 * inside a user gesture (iOS Safari): `unlockAudio()` runs synchronously in the 시작 button's handler.
 * The synth engine itself is a separate chunk loaded after that (no cost before the game starts).
 * Everything here is a no-op where Web Audio is missing.
 */
import { GAME } from '../game/config'
import type { Cue } from './cues'

const KEY = GAME.storagePrefix + 'sound'
type Listener = () => void
const listeners = new Set<Listener>()

function readOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

let on = readOn()
let ctx: AudioContext | null = null
let engine: { play(cue: Cue): void; setOn(on: boolean): void; debug(): unknown } | null = null

export const sound = {
  isOn: () => on,
  subscribe(l: Listener) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  toggle() {
    on = !on
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off')
    } catch {
      /* not saved: still applies now */
    }
    if (on) unlockAudio() // the toggle is a gesture too
    engine?.setOn(on)
    listeners.forEach((l) => l())
  },
}

/** Create / resume the context. Call from a tap or click handler. */
export function unlockAudio(): AudioContext | null {
  const AC = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  try {
    ctx ??= new AC({ latencyHint: 'interactive' })
    if (ctx.state === 'suspended' && on && document.visibilityState === 'visible') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/** Called from 시작: unlock now, then load the engine and start following the game. */
export function startAudio() {
  const c = unlockAudio()
  if (!c || engine) return
  import('./engine').then((m) => {
    engine ??= m.createEngine(c, on)
  })
}

/** ?dev: what the engine is doing (scripts read it as window.__sound()). */
export const soundDebug = () => ({ on, loaded: !!engine, ...(engine?.debug() as object) })

/** For sounds the game state does not show (ranking saved). */
export const playCue = (cue: Cue) => engine?.play(cue)
