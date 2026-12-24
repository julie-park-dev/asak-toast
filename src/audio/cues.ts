/**
 * Which sounds a game-state change makes. Pure: compares the state before and after one dispatch
 * (the store does not say which action ran) and returns cue names. No Web Audio here, so it is unit
 * tested like src/game, and src/game itself never knows about sound.
 */
import { DONENESS, squareness } from '../game/cooking'
import { isReady, SHIFT, shiftScore, type GameState, type GriddleItem } from '../game/state'

export type Cue =
  | 'pick' // took something (from a bin or the griddle)
  | 'drop' // put it down (griddle, board, or back)
  | 'pour' // egg mix poured on the griddle
  | 'flip' // ham / hash brown / bacon turned over
  | 'scrape' // rubbing the egg (continuous while it lasts)
  | 'ready' // an item can come off now (once per item)
  | 'burn' // an item starts to burn (once per item)
  | 'trash' // thrown in the bin
  | 'pack' // wrapped
  | 'serve' // order handed over
  | 'customer' // the next customer arrives
  | 'tick' // one second, in the last 30 s
  | 'tickUrgent' // one second, in the last 10 s
  | 'finishGreat'
  | 'finishGood'
  | 'finishSad'
  | 'ranked' // ranking entry saved (sent by the UI, not by a state change)

/** Doneness the "starts to burn" cue uses (the grade after 'perfect'). */
export const BURN_AT = DONENESS.over

/** How cooked an item is, for the burn warning: the hotter face for two-sided items. */
export const heat = (it: GriddleItem) => (it.kind === 'sided' ? Math.max(it.sides[0], it.sides[1]) : it.doneness)

const byUid = (items: readonly GriddleItem[]) => new Map(items.map((i) => [i.uid, i]))

/** Sounds for the change prev → next. */
export function cuesFor(prev: GameState, next: GameState): Cue[] {
  if (prev === next) return []
  // a new shift: just the first customer
  if (next.results.length < prev.results.length || next.elapsed < prev.elapsed) return ['customer']

  const out: Cue[] = []
  const before = byUid(prev.griddle)
  const after = byUid(next.griddle)

  // ------------------------------------------------ hands
  const trashed = next.trashed > prev.trashed
  if (trashed) out.push('trash')
  if (!prev.held && next.held) out.push('pick')
  else if (prev.held && !next.held && !trashed) {
    const poured = next.griddle.some((i) => i.kind === 'egg' && !before.has(i.uid))
    out.push(poured ? 'pour' : 'drop')
  }

  // ------------------------------------------------ griddle
  for (const [uid, b] of after) {
    const a = before.get(uid)
    if (!a) continue
    if (a.kind === 'sided' && b.kind === 'sided' && b.flips > a.flips) out.push('flip')
    if (!isReady(a) && isReady(b)) out.push('ready')
    if (heat(a) < BURN_AT && heat(b) >= BURN_AT) out.push('burn')
    // rubbing: the egg's shape changed without the clock moving (a tick only relaxes it)
    if (a.kind === 'egg' && b.kind === 'egg' && next.elapsed === prev.elapsed && a.shape !== b.shape && squareness(b.shape) !== squareness(a.shape))
      out.push('scrape')
  }

  // ------------------------------------------------ order flow
  if (prev.phase === 'playing' && next.phase === 'packed') out.push('pack')
  if (next.results.length > prev.results.length) {
    const last = next.results[next.results.length - 1]
    if (!last.timedOut) out.push('serve')
    if (next.phase !== 'over') out.push('customer')
  }
  if (prev.phase !== 'over' && next.phase === 'over') out.push(finishCue(next))

  // ------------------------------------------------ clock: every second of the last 30
  if (next.phase !== 'over') {
    const leftBefore = Math.ceil(SHIFT.timeLimit - prev.elapsed)
    const leftNow = Math.ceil(SHIFT.timeLimit - next.elapsed)
    if (leftNow < leftBefore && leftNow <= 30 && leftNow > 0) out.push(leftNow <= 10 ? 'tickUrgent' : 'tick')
  }
  return out
}

/** The end-of-shift jingle for the score band (same bands as the boss's verdict). */
export function finishCue(s: Pick<GameState, 'results' | 'trashed'>): Cue {
  const { total, max } = shiftScore(s)
  const r = total / max
  return r >= 0.8 ? 'finishGreat' : r >= 0.55 ? 'finishGood' : 'finishSad'
}

// ------------------------------------------------------------------ rate limits

/** Shortest gap (ms) between two plays of the same cue, and how long one play keeps a voice busy. */
export const CUE_TIMING: Record<Cue, { gap: number; length: number }> = {
  pick: { gap: 60, length: 80 },
  drop: { gap: 60, length: 100 },
  pour: { gap: 250, length: 700 },
  flip: { gap: 80, length: 160 },
  scrape: { gap: 0, length: 0 }, // a loop, not a voice
  ready: { gap: 250, length: 700 },
  burn: { gap: 400, length: 300 },
  trash: { gap: 120, length: 300 },
  pack: { gap: 300, length: 400 },
  serve: { gap: 300, length: 900 },
  customer: { gap: 400, length: 200 },
  tick: { gap: 300, length: 40 },
  tickUrgent: { gap: 300, length: 60 },
  finishGreat: { gap: 2000, length: 1400 },
  finishGood: { gap: 2000, length: 1000 },
  finishSad: { gap: 2000, length: 1100 },
  ranked: { gap: 1000, length: 800 },
}

/**
 * Sounds that must not be lost: they still keep their own gap, but they are played even when the
 * voice cap is full (the end-of-shift jingle comes right after a burst of stacking taps).
 */
export const PRIORITY: ReadonlySet<Cue> = new Set<Cue>(['serve', 'finishGreat', 'finishGood', 'finishSad', 'ranked'])

/** At most this many one-shot sounds at once (loops not counted; priority sounds may go over). */
export const MAX_VOICES = 6

/**
 * Keeps cues from piling up: the same cue not twice within its gap (so one frame never stacks it),
 * and no more than MAX_VOICES at once. Times in ms, passed in (testable without a clock).
 */
export class CueLimiter {
  private last = new Map<Cue, number>()
  private busyUntil: number[] = []

  private timing: Record<Cue, { gap: number; length: number }>
  private maxVoices: number

  constructor(timing = CUE_TIMING, maxVoices = MAX_VOICES) {
    this.timing = timing
    this.maxVoices = maxVoices
  }

  allow(cue: Cue, now: number): boolean {
    const t = this.timing[cue]
    const prev = this.last.get(cue)
    if (prev !== undefined && now - prev < t.gap) return false
    this.busyUntil = this.busyUntil.filter((end) => end > now)
    if (t.length > 0 && this.busyUntil.length >= this.maxVoices && !PRIORITY.has(cue)) return false
    this.last.set(cue, now)
    if (t.length > 0) this.busyUntil.push(now + t.length)
    return true
  }
}

/** Sizzle loudness 0..1 for the number of items on the griddle (0 = silent, grows a little per item). */
export const sizzleLevel = (items: number) => (items <= 0 ? 0 : Math.min(1, 0.55 + 0.15 * (items - 1)))
