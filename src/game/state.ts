/**
 * Game state + reducer. Pure TS: no React, no three.js, no timers of its own.
 * The view calls `dispatch(action)` and drives time with `{ type: 'tick', dt }`.
 *
 * One game = one shift ("영업 한 판"): SHIFT.orders orders, one at a time, against one shift clock.
 * Serving an order judges it and brings up the next one straight away; whatever is on the griddle
 * stays there (the next order's things can be cooking already). When the clock runs out, the order in
 * progress and the ones not reached yet score 0.
 */
import { INGREDIENTS, isSided, type IngredientId, type SidedId } from './ingredients'
import { cookEgg, DONENESS, EGG, eggPhase, newEggShape, stirEgg } from './cooking'
import { getRecipe } from './recipes'
import { judge, mainDeduction, type Result } from './judge'
import { SHIFT_ORDERS } from './customers'
import type { Message, Reason } from './text'

export const GRIDDLE_SLOTS = 4

/** Tunables of one shift. */
export const SHIFT = {
  orders: SHIFT_ORDERS.length,
  /** Seconds of game time for the whole shift. */
  timeLimit: 180,
  /** Points off the shift total per ingredient thrown in the bin. */
  trashPenalty: 2,
} as const

export type GriddleItem =
  | { uid: number; slot: number; kind: 'toast'; ingredient: 'bread'; doneness: number }
  /** sides[0] starts facing up; `up` says which side currently faces up (the other one cooks). */
  | { uid: number; slot: number; kind: 'sided'; ingredient: SidedId; sides: [number, number]; up: 0 | 1; flips: number }
  | { uid: number; slot: number; kind: 'egg'; ingredient: 'egg'; doneness: number; shape: number[]; age: number; setting: number | null }
  | { uid: number; slot: number; kind: 'fried'; ingredient: 'friedEgg'; doneness: number }

/** A layer on the assembly board, with a snapshot of how it was cooked. */
export type Layer =
  | { ingredient: 'bread'; doneness: number }
  | { ingredient: SidedId; sides: [number, number] }
  | { ingredient: 'egg'; doneness: number; shape: number[] }
  | { ingredient: 'friedEgg'; doneness: number }
  | { ingredient: 'sauce' | 'corn' | 'cheese' | 'cabbage' }

export type Held = { from: 'source'; ingredient: IngredientId } | { from: 'griddle'; uid: number }

/** playing: building the current order · packed: wrapped, waiting for 내기 · over: the shift is done. */
export type Phase = 'playing' | 'packed' | 'over'

export interface OrderResult {
  /** 0-based position in the shift. */
  index: number
  recipeId: string
  total: number
  /** One line: the biggest deduction (or why it scored 0). */
  reason: Reason
  /** Seconds from when the order came up to when it was served (or the clock ran out). */
  time: number
  timedOut: boolean
  result: Result | null
}

export interface GameState {
  /** Recipe ids of the shift's orders, in order. */
  orders: string[]
  /** Index of the order being built. */
  current: number
  /** = orders[current] (kept as a field: most of the view only needs this). */
  recipeId: string
  phase: Phase
  /** Shift clock: game seconds since the shift started (already multiplied by speed). */
  elapsed: number
  /** Shift clock reading when the current order came up. */
  orderStart: number
  speed: 1 | 2 | 4
  held: Held | null
  griddle: GriddleItem[]
  stack: Layer[]
  results: OrderResult[]
  /** The stack just handed over (for the view's hand-over animation) and a counter to key it. */
  served: { stack: Layer[]; n: number } | null
  /** Ingredients thrown away this shift (bin, 버리기, 맨 위 빼기). */
  trashed: number
  nextUid: number
  /** Last user-facing message (rejections, hints) and when it was set, for the toast UI. */
  message: { say: Message; at: number } | null
}

export type Action =
  | { type: 'tick'; dt: number }
  | { type: 'setSpeed'; speed: 1 | 2 | 4 }
  | { type: 'pickSource'; ingredient: IngredientId }
  | { type: 'pickGriddle'; uid: number }
  | { type: 'cancelHeld' }
  | { type: 'dropOnGriddle'; slot?: number }
  | { type: 'dropOnStack' }
  | { type: 'flip'; uid: number }
  /** Rub (length in metres) or, with `tap`, one tap on the egg at (x, z) from its centre. */
  | { type: 'stir'; uid: number; x: number; z: number; length: number; tap?: boolean }
  | { type: 'popStack' }
  | { type: 'trashHeld' }
  | { type: 'pack' }
  | { type: 'serve' }
  /** New shift (the fixed SHIFT_ORDERS; `orders` overrides the menus, for tests). */
  | { type: 'restart'; orders?: string[] }

export interface ShiftOptions {
  orders?: string[]
  speed?: GameState['speed']
}

/** The shift's menus: the same fixed list for every player. */
export const shiftMenus = () => SHIFT_ORDERS.map((o) => o.recipeId)

export function createInitialState({ orders, speed = 1 }: ShiftOptions = {}): GameState {
  const list = orders?.length ? orders.slice(0, SHIFT.orders) : shiftMenus()
  list.forEach(getRecipe)
  return {
    orders: list,
    current: 0,
    recipeId: list[0],
    phase: 'playing',
    elapsed: 0,
    orderStart: 0,
    speed,
    held: null,
    griddle: [],
    stack: [],
    results: [],
    served: null,
    trashed: 0,
    nextUid: 1,
    message: null,
  }
}

const say = (s: GameState, m: Message): GameState => ({ ...s, message: { say: m, at: s.elapsed } })

/**
 * Ready to come off the griddle: golden toast, both faces cooked (ham / bacon / hash brown),
 * a set egg, a fried egg with its white cooked through.
 * The view shows a "pick me" cue for these, and a tap on a ready two-sided item picks it instead of
 * flipping it. (Picking is still allowed earlier by dragging, except a runny egg.)
 */
export function isReady(item: GriddleItem): boolean {
  switch (item.kind) {
    case 'toast':
    case 'fried':
      return item.doneness >= DONENESS.perfect
    case 'sided':
      return item.sides[0] >= DONENESS.perfect && item.sides[1] >= DONENESS.perfect
    case 'egg':
      return eggPhase(item.doneness) === 'set'
  }
}

export function freeSlots(s: GameState): number[] {
  const used = new Set(s.griddle.map((g) => g.slot))
  return Array.from({ length: GRIDDLE_SLOTS }, (_, i) => i).filter((i) => !used.has(i))
}

/** The shift's score: the orders' points minus the waste penalty (never below 0). */
export function shiftScore(s: Pick<GameState, 'results' | 'trashed'>) {
  const orders = s.results.reduce((a, r) => a + r.total, 0)
  const penalty = s.trashed * SHIFT.trashPenalty
  return { orders, penalty, total: Math.max(0, orders - penalty), max: SHIFT.orders * 100 }
}

/** The order after the current one (for the ticket's preview), if any. */
export const nextOrder = (s: GameState): string | null => s.orders[s.current + 1] ?? null

function cookItem(item: GriddleItem, dt: number): GriddleItem {
  const rate = INGREDIENTS[item.ingredient].cookRate
  switch (item.kind) {
    case 'toast':
    case 'fried':
      return { ...item, doneness: Math.min(1, item.doneness + rate * dt) }
    case 'sided': {
      const sides: [number, number] = [...item.sides]
      const down = item.up === 0 ? 1 : 0
      sides[down] = Math.min(1, sides[down] + rate * dt)
      // the top side warms a little too
      sides[item.up] = Math.min(1, sides[item.up] + rate * 0.08 * dt)
      return { ...item, sides }
    }
    case 'egg':
      return { ...item, ...cookEgg(item, rate, dt), age: item.age + dt }
  }
}

function toLayer(item: GriddleItem): Layer {
  switch (item.kind) {
    case 'toast':
      return { ingredient: 'bread', doneness: item.doneness }
    case 'sided':
      return { ingredient: item.ingredient, sides: [...item.sides] }
    case 'egg':
      return { ingredient: 'egg', doneness: item.doneness, shape: item.shape.slice() }
    case 'fried':
      return { ingredient: 'friedEgg', doneness: item.doneness }
  }
}

function newGriddleItem(ingredient: IngredientId, uid: number, slot: number): GriddleItem | null {
  if (ingredient === 'bread') return { uid, slot, kind: 'toast', ingredient, doneness: 0 }
  if (ingredient === 'egg') return { uid, slot, kind: 'egg', ingredient, doneness: 0, shape: newEggShape(), age: 0, setting: null }
  if (ingredient === 'friedEgg') return { uid, slot, kind: 'fried', ingredient, doneness: 0 }
  if (isSided(ingredient)) return { uid, slot, kind: 'sided', ingredient, sides: [0, 0], up: 0, flips: 0 }
  return null
}

export function rawLayer(ingredient: IngredientId): Layer {
  if (ingredient === 'bread') return { ingredient, doneness: 0 }
  if (isSided(ingredient)) return { ingredient, sides: [0, 0] }
  if (ingredient === 'egg') return { ingredient, doneness: 0, shape: newEggShape() }
  if (ingredient === 'friedEgg') return { ingredient, doneness: 0 }
  return { ingredient }
}

/** Judge the current stack and move on to the next order (or end the shift). */
function serveCurrent(s: GameState): GameState {
  const recipe = getRecipe(s.recipeId)
  const time = s.elapsed - s.orderStart
  const result = judge(recipe, s.stack, time)
  const row: OrderResult = {
    index: s.current,
    recipeId: s.recipeId,
    total: result.total,
    reason: mainDeduction(result, recipe),
    time,
    timedOut: false,
    result,
  }
  const results = [...s.results, row]
  const served = { stack: s.stack, n: results.length }
  const next = s.current + 1
  if (next >= s.orders.length) return { ...s, results, served, stack: [], held: null, phase: 'over' }
  return { ...s, results, served, stack: [], held: null, phase: 'playing', current: next, recipeId: s.orders[next], orderStart: s.elapsed }
}

/** The shift clock ran out: the order in progress and the rest score 0. */
function timeUp(s: GameState): GameState {
  const results = [...s.results]
  for (let i = s.current; i < s.orders.length; i++) {
    results.push({
      index: i,
      recipeId: s.orders[i],
      total: 0,
      reason: { id: i === s.current ? 'notServed' : 'notReached' },
      time: i === s.current ? SHIFT.timeLimit - s.orderStart : 0,
      timedOut: true,
      result: null,
    })
  }
  return { ...s, results, phase: 'over', held: null, elapsed: SHIFT.timeLimit }
}

export function reduce(s: GameState, a: Action): GameState {
  switch (a.type) {
    case 'tick': {
      if (a.dt <= 0 || s.phase === 'over') return s
      const dt = a.dt * s.speed
      const griddle = s.griddle.map((g) => cookItem(g, dt))
      const elapsed = s.elapsed + dt
      const next = { ...s, griddle, elapsed }
      return elapsed >= SHIFT.timeLimit ? timeUp(next) : next
    }
    case 'setSpeed':
      return { ...s, speed: a.speed }
    case 'restart':
      return createInitialState({ orders: a.orders, speed: s.speed })
  }

  if (s.phase === 'over') return s

  switch (a.type) {
    case 'pickSource':
      // allowed while the current order is packed too: start the next one's cooking
      return { ...s, held: { from: 'source', ingredient: a.ingredient } }

    case 'pickGriddle': {
      const item = s.griddle.find((g) => g.uid === a.uid)
      if (!item) return s
      if (item.kind === 'egg' && eggPhase(item.doneness) !== 'set') {
        return say(s, { id: 'eggNotSet' })
      }
      if (item.kind === 'fried' && item.doneness < DONENESS.under) {
        return say(s, { id: 'whiteNotSet' })
      }
      return { ...s, held: { from: 'griddle', uid: a.uid } }
    }

    case 'cancelHeld':
      return { ...s, held: null }

    case 'dropOnGriddle': {
      const h = s.held
      if (!h) return s
      const free = freeSlots(s)
      if (h.from === 'griddle') {
        // move on the griddle
        if (a.slot === undefined || !free.includes(a.slot)) return { ...s, held: null }
        return { ...s, held: null, griddle: s.griddle.map((g) => (g.uid === h.uid ? { ...g, slot: a.slot! } : g)) }
      }
      if (!INGREDIENTS[h.ingredient].cook) {
        return say({ ...s, held: null }, { id: 'noCooking', ingredient: h.ingredient })
      }
      if (free.length === 0) return say({ ...s, held: null }, { id: 'griddleFull' })
      const slot = a.slot !== undefined && free.includes(a.slot) ? a.slot : free[0]
      const item = newGriddleItem(h.ingredient, s.nextUid, slot)!
      return { ...s, held: null, griddle: [...s.griddle, item], nextUid: s.nextUid + 1 }
    }

    case 'dropOnStack': {
      const h = s.held
      if (!h || s.phase !== 'playing') return s
      if (h.from === 'griddle') {
        const item = s.griddle.find((g) => g.uid === h.uid)
        if (!item) return { ...s, held: null }
        return {
          ...s,
          held: null,
          griddle: s.griddle.filter((g) => g.uid !== h.uid),
          stack: [...s.stack, toLayer(item)],
        }
      }
      if (!INGREDIENTS[h.ingredient].stackRaw) {
        return say({ ...s, held: null }, { id: 'griddleFirst', ingredient: h.ingredient })
      }
      return { ...s, held: null, stack: [...s.stack, rawLayer(h.ingredient)] }
    }

    case 'flip': {
      const item = s.griddle.find((g) => g.uid === a.uid)
      if (!item || item.kind !== 'sided') return s
      return {
        ...s,
        held: null,
        griddle: s.griddle.map((g) =>
          g.uid === a.uid && g.kind === 'sided' ? { ...g, up: g.up === 0 ? 1 : 0, flips: g.flips + 1 } : g,
        ),
      }
    }

    case 'stir': {
      const item = s.griddle.find((g) => g.uid === a.uid)
      if (!item || item.kind !== 'egg' || (!a.tap && a.length <= 0)) return s
      return {
        ...s,
        griddle: s.griddle.map((g) =>
          g.uid === a.uid && g.kind === 'egg' ? { ...g, shape: stirEgg(g.shape, g.doneness, a.x, a.z, a.length, a.tap) } : g,
        ),
      }
    }

    case 'popStack':
      // the top layer goes into the bin
      if (s.phase !== 'playing' || s.stack.length === 0) return s
      return say({ ...s, stack: s.stack.slice(0, -1), trashed: s.trashed + 1 }, { id: 'poppedTop', points: SHIFT.trashPenalty })

    case 'trashHeld': {
      // into the bin: from the griddle (raw or burnt alike) or straight from a source
      const h = s.held
      if (!h) return s
      const griddle = h.from === 'griddle' ? s.griddle.filter((g) => g.uid !== h.uid) : s.griddle
      return say({ ...s, held: null, griddle, trashed: s.trashed + 1 }, { id: 'trashed', points: SHIFT.trashPenalty })
    }

    case 'pack':
      if (s.phase !== 'playing' || s.stack.length === 0) return s
      // what was in hand stays in hand only if it came from a bin (it may be for the next order)
      return { ...s, phase: 'packed', held: s.held?.from === 'source' ? s.held : null }

    case 'serve':
      if (s.phase !== 'packed') return s
      return serveCurrent(s)
  }
  return s
}

export { EGG }
