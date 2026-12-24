/**
 * Where things sit on the counter. Two arrangements: wide (landscape) and tall (portrait).
 * World units are metres; y is the counter top unless stated.
 */
import type { IngredientId } from '../game/ingredients'
import { GRIDDLE_SLOTS } from '../game/state'
import { COUNTER_TOP } from './Counter'
import { GRIDDLE } from './Griddle'

export const GRIDDLE_Z = -0.2
export const SURFACE_Y = COUNTER_TOP + GRIDDLE.surfaceY

/** 2×2 cooking slots on the plate (x, z), relative to the world. */
export const SLOTS: [number, number][] = [
  [-0.36, GRIDDLE_Z - 0.19],
  [0.36, GRIDDLE_Z - 0.19],
  [-0.36, GRIDDLE_Z + 0.19],
  [0.36, GRIDDLE_Z + 0.19],
]
if (SLOTS.length !== GRIDDLE_SLOTS) throw new Error('slot count mismatch')
/** Half size (x, z) of one slot's cell: half the distance to the neighbouring slot. */
export const SLOT_HALF: [number, number] = [Math.abs(SLOTS[1][0] - SLOTS[0][0]) / 2, Math.abs(SLOTS[2][1] - SLOTS[0][1]) / 2]

export function nearestSlot(x: number, z: number, among: number[]): number | undefined {
  let best: number | undefined
  let bestD = Infinity
  for (const i of among) {
    const d = (SLOTS[i][0] - x) ** 2 + (SLOTS[i][1] - z) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

export type SourceKind = 'crate' | 'bowl' | 'bottle'
export interface SourceSpot {
  ingredient: IngredientId
  kind: SourceKind
  x: number
  z: number
  /** Visual + hit size (bins are shrunk a little on narrow screens). */
  scale?: number
}

export interface Layout {
  sources: SourceSpot[]
  board: { x: number; z: number; rotY: number }
  trash: { x: number; z: number; scale?: number }
}

/** Cooked on the griddle (bread, both eggs, the two-sided ones), then the toppings and the sauce. */
const COOKED: { ingredient: IngredientId; kind: SourceKind }[] = [
  { ingredient: 'bread', kind: 'crate' },
  { ingredient: 'egg', kind: 'bowl' },
  { ingredient: 'friedEgg', kind: 'crate' },
  { ingredient: 'ham', kind: 'crate' },
  { ingredient: 'bacon', kind: 'crate' },
  { ingredient: 'hashbrown', kind: 'crate' },
]
const TOPPINGS: { ingredient: IngredientId; kind: SourceKind }[] = [
  { ingredient: 'cheese', kind: 'crate' },
  { ingredient: 'corn', kind: 'bowl' },
  { ingredient: 'cabbage', kind: 'bowl' },
  { ingredient: 'sauce', kind: 'bottle' },
]

/**
 * Wide: a column on each side of the griddle (left: bread / beaten egg / eggs for frying,
 * right: cheese / corn / cabbage), and a front row: ham / bacon / hash brown, the board, the sauce.
 */
const WIDE: Layout = {
  sources: [
    { ...COOKED[0], x: -1.1, z: -0.55 },
    { ...COOKED[1], x: -1.1, z: -0.17 },
    { ...COOKED[2], x: -1.1, z: 0.21 },
    { ...COOKED[3], x: -0.96, z: 0.5, scale: 0.8 },
    { ...COOKED[4], x: -0.67, z: 0.5, scale: 0.8 },
    { ...COOKED[5], x: -0.38, z: 0.5, scale: 0.8 },
    { ...TOPPINGS[0], x: 1.1, z: -0.55 },
    { ...TOPPINGS[1], x: 1.1, z: -0.17 },
    { ...TOPPINGS[2], x: 1.1, z: 0.21 },
    { ...TOPPINGS[3], x: 0.56, z: 0.5 },
  ],
  board: { x: 0.16, z: 0.55, rotY: 0 },
  trash: { x: 0.84, z: 0.47, scale: 0.85 },
}

/** Tall: two rows in front of the griddle: the six cooked ones, then toppings + sauce + the board. */
const TALL_X = [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]
const TALL: Layout = {
  sources: [
    ...COOKED.map((c, i) => ({ ...c, x: TALL_X[i], z: 0.45, scale: 0.82 })),
    ...TOPPINGS.map((c, i) => ({ ...c, x: [-0.71, -0.45, -0.19, 0.03][i], z: 0.8, scale: 0.76 })),
  ],
  board: { x: 0.56, z: 0.8, rotY: 0 },
  trash: { x: 0.22, z: 0.8, scale: 0.85 },
}

export const layoutFor = (tall: boolean): Layout => (tall ? TALL : WIDE)

export { COUNTER_TOP }
