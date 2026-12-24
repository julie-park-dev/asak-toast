/**
 * Cooking rules: doneness grades and the egg's shaping model. Pure functions.
 */

export type Grade = 'raw' | 'under' | 'perfect' | 'over' | 'burnt'

/** Doneness thresholds shared by every cooked ingredient (0 raw → 1 charcoal). */
export const DONENESS = {
  under: 0.3, // below: raw
  perfect: 0.4, // [0.4, 0.65): perfect
  over: 0.65, // [0.65, 0.8): a bit over
  burnt: 0.8, // ≥ 0.8: burnt
} as const

export function grade(v: number): Grade {
  if (v < DONENESS.under) return 'raw'
  if (v < DONENESS.perfect) return 'under'
  if (v < DONENESS.over) return 'perfect'
  if (v < DONENESS.burnt) return 'over'
  return 'burnt'
}

export const GRADE_SCORE: Record<Grade, number> = { raw: 0, under: 0.5, perfect: 1, over: 0.5, burnt: 0 }

// ---------------------------------------------------------------- egg

/**
 * Egg phases by doneness (egg cookRate is 1/27.3 per second at 1×):
 *  liquid  [0, 0.055): just poured, runny (~1.5 s). Pushing it does little: it flows back.
 *  curd    [0.055, 0.5): 몽글몽글 (~1.5 s → 13.6 s). The shaping window: strokes stick.
 *  set     [0.5, …): firm. The shape is locked; from here it's only about not burning it.
 *
 * Quick set: once the player has pushed it square (squareness ≥ squareFull) it firms up within
 * `quickSet` seconds: doneness is raised steadily to `lockAt` over that time (the colour deepens, the
 * view shows steam). Left unshaped, it sets at ~13.6 s, in whatever shape it has.
 * Either way, from the moment it sets the doneness is 0.5, so browning and burning are counted from
 * the set moment: perfect for ~4.1 s, a bit over until ~8.2 s, burnt after that.
 *
 * Shaping budget: the patty needs a bin sum of 16 × 0.75 = 12.
 *  - Rubbing: one metre adds gain × (0.25 × 16 + 0.75 × 5.3) ≈ gain × 8 to the sum (a uniform share plus a
 *    gaussian push at the stroke's angle and half of it on the opposite side). "Steady rubbing" is taken as
 *    ~0.7 m/s in world units (scrubbing an egg's width ~3 times a second), so ~1.75 m = ~2.5 s → gain 0.9.
 *  - Tapping: each tap adds `tapUniform` to every bin plus a `tapLocal` push where it lands, so ~10 taps
 *    square it even when they all land on the same spot (taps spread around the edge need ~8).
 * The curd window (~12 s) still leaves plenty of time for shaping (~2.5 s of rubbing) before it sets.
 */
export const EGG = {
  liquidUntil: 0.055,
  lockAt: 0.5,
  /** Angular bins used to track how straight each part of the edge has been pushed. */
  bins: 16,
  /** Shape gained per metre of rubbing (see the budget above). */
  strokeGain: 0.9,
  /** Share of a rub stroke spread evenly over the whole edge (the rest goes where you push). */
  rubUniform: 0.25,
  /** Per tap: added to every bin, and the peak push at the tapped side. */
  tapUniform: 0.065,
  tapLocal: 0.1,
  /** Shaping efficiency while still liquid. */
  liquidEff: 0.35,
  /** While liquid, shaping relaxes back by this fraction per second. */
  liquidRelax: 0.5,
  /** Squareness (mean of bins) needed for full / half shape score. */
  squareFull: 0.75,
  squareHalf: 0.45,
  /** Seconds from "square" to set (1.5 s before the faster tempo, scaled with the egg's 0.75×). */
  quickSet: 1.1,
} as const

export type EggPhase = 'liquid' | 'curd' | 'set'

export function eggPhase(v: number): EggPhase {
  if (v < EGG.liquidUntil) return 'liquid'
  if (v < EGG.lockAt) return 'curd'
  return 'set'
}

/** What the egg looks like: runny, soft curds, then cooked (or too much). */
export type EggState = 'liquid' | 'curd' | 'perfect' | 'over' | 'burnt'

export function eggState(v: number): EggState {
  if (v < EGG.liquidUntil) return 'liquid'
  if (v < DONENESS.perfect) return 'curd'
  return grade(v) as 'perfect' | 'over' | 'burnt'
}

export function newEggShape(): number[] {
  return new Array(EGG.bins).fill(0)
}

/** Mean squareness 0..1 of the egg's edge bins. */
export function squareness(shape: readonly number[]): number {
  return shape.reduce((a, b) => a + b, 0) / shape.length
}

/** Gaussian push centred on the angle of (x, z), plus half of it on the opposite side (a squeeze). */
function pushWeights(n: number, x: number, z: number): number[] {
  const center = ((Math.atan2(z, x) / (Math.PI * 2)) * n + n) % n
  const opposite = (center + n / 2) % n
  const dist = (i: number, c: number) => {
    const d = Math.abs(i - c)
    return Math.min(d, n - d)
  }
  return Array.from({ length: n }, (_, i) => Math.exp(-(dist(i, center) ** 2) / 4) + 0.5 * Math.exp(-(dist(i, opposite) ** 2) / 4))
}

/**
 * One rub stroke at (x, z) relative to the egg centre, with the given stroke length (metres),
 * or one tap there (`tap: true`, length ignored). Returns a new array.
 */
export function stirEgg(shape: readonly number[], doneness: number, x: number, z: number, length: number, tap = false): number[] {
  const phase = eggPhase(doneness)
  if (phase === 'set') return shape.slice()
  const eff = phase === 'liquid' ? EGG.liquidEff : 1
  const w = pushWeights(shape.length, x, z)
  return shape.map((v, i) => {
    const add = tap
      ? EGG.tapUniform + EGG.tapLocal * w[i]
      : length * EGG.strokeGain * (EGG.rubUniform + (1 - EGG.rubUniform) * w[i])
    return Math.min(1, v + add * eff)
  })
}

export interface EggCook {
  doneness: number
  shape: number[]
  /** Seconds into the quick set (null: not started). */
  setting: number | null
}

/**
 * Advance a beaten egg by dt seconds of griddle time (rate: doneness per second).
 * Normal cooking, plus the quick set once it is square (see EGG.quickSet).
 */
export function cookEgg(e: EggCook, rate: number, dt: number): EggCook {
  let doneness = Math.min(1, e.doneness + rate * dt)
  let setting = e.setting
  if (setting === null && eggPhase(e.doneness) === 'curd' && squareness(e.shape) >= EGG.squareFull) setting = 0
  if (setting !== null) {
    if (e.doneness < EGG.lockAt) {
      const remain = EGG.quickSet - setting
      // close the gap to lockAt linearly over the remaining quick-set time
      doneness =
        remain <= dt ? Math.max(doneness, EGG.lockAt) : Math.max(doneness, e.doneness + (EGG.lockAt - e.doneness) * (dt / remain))
    }
    setting += dt
  }
  return { doneness, shape: relaxEgg(e.shape, doneness, dt), setting }
}

/** 0..1 while the egg is firming up after being squared (the view shows steam); 0 otherwise. */
export function eggSetting(e: { setting: number | null }): number {
  if (e.setting === null) return 0
  if (e.setting < EGG.quickSet) return Math.min(1, 0.4 + e.setting / EGG.quickSet)
  return Math.max(0, 1 - (e.setting - EGG.quickSet) / 0.8) // the steam fades out after it sets
}

/** Liquid egg flows back: shaping decays while the egg is still runny. */
export function relaxEgg(shape: readonly number[], doneness: number, dt: number): number[] {
  if (eggPhase(doneness) !== 'liquid') return shape as number[]
  const k = Math.max(0, 1 - EGG.liquidRelax * dt)
  return shape.map((s) => s * k)
}

export function shapeScore(shape: readonly number[]): number {
  const s = squareness(shape)
  if (s >= EGG.squareFull) return 1
  if (s >= EGG.squareHalf) return 0.5
  return 0
}

export type ShapeGrade = 'square' | 'half' | 'none'

export function shapeGrade(shape: readonly number[]): ShapeGrade {
  const s = squareness(shape)
  if (s >= EGG.squareFull) return 'square'
  if (s >= EGG.squareHalf) return 'half'
  return 'none'
}
