import { describe, expect, it } from 'vitest'
import { createInitialState, isReady, nextOrder, reduce, SHIFT, shiftScore, type Action, type GameState, type GriddleItem } from './state'
import { cookEgg, DONENESS, EGG, eggPhase, eggSetting, grade, squareness, stirEgg, newEggShape } from './cooking'
import { judge, mainDeduction } from './judge'
import { getRecipe, RECIPES } from './recipes'
import { INGREDIENTS } from './ingredients'
import { ko } from '../i18n/ko'
import { messageText, reasonText } from '../i18n/text'

const said = (s: GameState) => (s.message ? messageText(ko, s.message.say) : null)
const run = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s)
const tick = (seconds: number, step = 0.1): Action[] =>
  Array.from({ length: Math.round(seconds / step) }, () => ({ type: 'tick', dt: step }) as Action)

describe('cooking grades', () => {
  it('maps doneness to grades', () => {
    expect(grade(0.1)).toBe('raw')
    expect(grade(0.35)).toBe('under')
    expect(grade(0.5)).toBe('perfect')
    expect(grade(0.7)).toBe('over')
    expect(grade(0.9)).toBe('burnt')
  })
})

describe('griddle', () => {
  it('toast turns golden ~11 s after going on (1×) and stays golden for a while', () => {
    expect(DONENESS.perfect / INGREDIENTS.bread.cookRate).toBeGreaterThanOrEqual(10)
    expect(DONENESS.perfect / INGREDIENTS.bread.cookRate).toBeLessThanOrEqual(12)
    expect((DONENESS.over - DONENESS.perfect) / INGREDIENTS.bread.cookRate).toBeGreaterThan(6) // golden window
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle' })
    s = run(s, ...tick(13))
    const t = s.griddle[0]
    expect(t.kind).toBe('toast')
    if (t.kind === 'toast') expect(grade(t.doneness)).toBe('perfect')
  })

  it('ham cooks only the side facing down; flipping switches it', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'ham' }, { type: 'dropOnGriddle' })
    s = run(s, ...tick(9))
    let h = s.griddle[0]
    if (h.kind !== 'sided') throw new Error()
    expect(h.ingredient).toBe('ham')
    expect(grade(h.sides[1])).toBe('perfect')
    expect(grade(h.sides[0])).toBe('raw')
    s = run(s, { type: 'flip', uid: h.uid }, ...tick(9))
    h = s.griddle[0]
    if (h.kind !== 'sided') throw new Error()
    expect(grade(h.sides[0])).toBe('perfect')
    expect(h.flips).toBe(1)
  })

  it('refuses to put uncooked toppings on the griddle', () => {
    const s = run(createInitialState(), { type: 'pickSource', ingredient: 'cabbage' }, { type: 'dropOnGriddle' })
    expect(s.griddle).toHaveLength(0)
    expect(said(s)).toMatch(/굽지 않고/)
  })

  it('has 4 slots', () => {
    let s = createInitialState()
    for (let i = 0; i < 5; i++) s = run(s, { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle' })
    expect(s.griddle).toHaveLength(4)
    expect(said(s)).toMatch(/꽉/)
  })
})

describe('ready to take off', () => {
  it('toast when golden, ham when both faces are cooked, egg when set', () => {
    const it = (x: Record<string, unknown>) => ({ uid: 1, slot: 0, ...x }) as GriddleItem
    expect(isReady(it({ kind: 'toast', ingredient: 'bread', doneness: 0.39 }))).toBe(false)
    expect(isReady(it({ kind: 'toast', ingredient: 'bread', doneness: 0.4 }))).toBe(true)
    expect(isReady(it({ kind: 'sided', ingredient: 'ham', sides: [0.5, 0.2], up: 0, flips: 1 }))).toBe(false)
    expect(isReady(it({ kind: 'sided', ingredient: 'bacon', sides: [0.45, 0.42], up: 0, flips: 1 }))).toBe(true)
    expect(isReady(it({ kind: 'egg', ingredient: 'egg', doneness: 0.45, shape: [], age: 0, setting: null }))).toBe(false)
    expect(isReady(it({ kind: 'egg', ingredient: 'egg', doneness: 0.5, shape: [], age: 0, setting: null }))).toBe(true)
    expect(isReady(it({ kind: 'fried', ingredient: 'friedEgg', doneness: 0.35 }))).toBe(false)
    expect(isReady(it({ kind: 'fried', ingredient: 'friedEgg', doneness: 0.42 }))).toBe(true)
  })
})

describe('egg shaping', () => {
  const CURD = 0.3
  /** Rub in a circle of radius r around the centre for `metres` of stroke, in 0.02 m steps. */
  const rub = (shape: number[], metres: number, r = 0.11, doneness = CURD) => {
    const steps = Math.round(metres / 0.02)
    for (let i = 0; i < steps; i++) {
      const a = ((i * 0.02) / r) % (Math.PI * 2)
      shape = stirEgg(shape, doneness, Math.cos(a) * r, Math.sin(a) * r, 0.02)
    }
    return shape
  }
  const tapTimes = (shape: number[], n: number, spread: boolean, doneness = CURD) => {
    for (let i = 0; i < n; i++) {
      const a = spread ? (i / n) * Math.PI * 2 : 0.3
      shape = stirEgg(shape, doneness, Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0, true)
    }
    return shape
  }

  it('turns from liquid to curd about 1.5 s after pouring', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle' })
    s = run(s, ...tick(1.3))
    expect(s.griddle[0].kind === 'egg' && eggPhase(s.griddle[0].doneness)).toBe('liquid')
    s = run(s, ...tick(0.4))
    expect(s.griddle[0].kind === 'egg' && eggPhase(s.griddle[0].doneness)).toBe('curd')
  })

  it('~2.5 s of steady rubbing (~0.7 m/s → 1.75 m) squares it; half of that does not', () => {
    expect(squareness(rub(newEggShape(), 1.75))).toBeGreaterThanOrEqual(EGG.squareFull)
    expect(squareness(rub(newEggShape(), 0.9))).toBeLessThan(EGG.squareFull)
  })

  it('~10 taps square it, even all on one spot; 7 do not', () => {
    expect(squareness(tapTimes(newEggShape(), 10, false))).toBeGreaterThanOrEqual(EGG.squareFull)
    expect(squareness(tapTimes(newEggShape(), 10, true))).toBeGreaterThanOrEqual(EGG.squareFull)
    expect(squareness(tapTimes(newEggShape(), 7, true))).toBeLessThan(EGG.squareFull)
    expect(squareness(tapTimes(newEggShape(), 8, false))).toBeLessThan(EGG.squareFull)
  })

  it('leaves time to spare: shaping (~2.5 s) fits in the curd window, which lasts ~12 s', () => {
    const curdSeconds = (EGG.lockAt - EGG.liquidUntil) / INGREDIENTS.egg.cookRate
    expect(curdSeconds).toBeGreaterThan(10)
  })

  it('locks once set', () => {
    expect(squareness(rub(newEggShape(), 2, 0.11, 0.6))).toBe(0)
    expect(squareness(tapTimes(newEggShape(), 10, true, 0.6))).toBe(0)
  })

  it('liquid egg barely takes shape and flows back', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle' })
    const uid = s.griddle[0].uid
    s = run(s, { type: 'stir', uid, x: 0.1, z: 0, length: 0.3 })
    const before = s.griddle[0].kind === 'egg' ? squareness(s.griddle[0].shape) : 0
    expect(before).toBeLessThan(squareness(rub(newEggShape(), 0.3)))
    s = run(s, ...tick(1.5))
    const after = s.griddle[0].kind === 'egg' ? squareness(s.griddle[0].shape) : 0
    expect(after).toBeLessThan(before)
  })

  it('a tap action goes through the reducer', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle' }, ...tick(3))
    const uid = s.griddle[0].uid
    for (let i = 0; i < 10; i++) s = run(s, { type: 'stir', uid, x: 0.05, z: 0.02, length: 0, tap: true })
    expect(s.griddle[0].kind === 'egg' && squareness(s.griddle[0].shape)).toBeGreaterThanOrEqual(EGG.squareFull)
  })

  it('cannot pick up the egg before it sets, nor stack raw egg', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle' })
    s = run(s, { type: 'pickGriddle', uid: s.griddle[0].uid })
    expect(s.held).toBeNull()
    s = run(s, { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnStack' })
    expect(s.stack).toHaveLength(0)
  })
})

describe('egg sets quickly once it is square', () => {
  const pour = () => run(createInitialState(), { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle' })
  const egg = (s: GameState) => {
    const e = s.griddle[0]
    if (e.kind !== 'egg') throw new Error()
    return e
  }
  const square = (s: GameState) => {
    const uid = s.griddle[0].uid
    for (let i = 0; i < 12; i++) s = run(s, { type: 'stir', uid, x: 0.05, z: 0.02, length: 0, tap: true })
    return s
  }

  it('squared at 3 s, it is set within ~1.5 s (not at 18 s)', () => {
    let s = square(run(pour(), ...tick(3)))
    expect(squareness(egg(s).shape)).toBeGreaterThanOrEqual(EGG.squareFull)
    s = run(s, ...tick(1.0))
    expect(eggPhase(egg(s).doneness)).toBe('curd')
    expect(eggSetting(egg(s))).toBeGreaterThan(0) // steaming while it firms up
    s = run(s, ...tick(0.6))
    expect(eggPhase(egg(s).doneness)).toBe('set')
    expect(egg(s).doneness).toBeCloseTo(EGG.lockAt, 1)
    // and can be picked straight away
    s = run(s, { type: 'pickGriddle', uid: egg(s).uid })
    expect(s.held).toEqual({ from: 'griddle', uid: egg(s).uid })
  })

  it('the doneness climbs steadily while it sets (colour deepens), then the steam fades', () => {
    let e = { doneness: 0.1, shape: new Array(16).fill(0.8), setting: null as number | null }
    const seen: number[] = []
    for (let i = 0; i < 20; i++) {
      e = cookEgg(e, INGREDIENTS.egg.cookRate, 0.1)
      seen.push(e.doneness)
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
    expect(seen[16]).toBeGreaterThanOrEqual(EGG.lockAt)
    for (let i = 0; i < 10; i++) e = cookEgg(e, INGREDIENTS.egg.cookRate, 0.1)
    expect(eggSetting(e)).toBe(0)
  })

  it('burning is counted from the moment it set', () => {
    let s = square(run(pour(), ...tick(3)))
    s = run(s, ...tick(1.2)) // set at ~4.1 s
    s = run(s, ...tick(3.5)) // set + 3.5 s: still perfect
    expect(grade(egg(s).doneness)).toBe('perfect')
    s = run(s, ...tick(6)) // set + 9.5 s: burnt (would only be 'perfect' if counted from the unshaped set at ~13.6 s)
    expect(grade(egg(s).doneness)).toBe('burnt')
  })

  it('left unshaped, it still sets at ~13.6 s in whatever shape it has, and the shape costs points', () => {
    let s = run(pour(), ...tick(13.3))
    expect(eggPhase(egg(s).doneness)).toBe('curd')
    s = run(s, ...tick(0.6))
    expect(eggPhase(egg(s).doneness)).toBe('set')
    expect(egg(s).setting).toBeNull()
    const r = judge(getRecipe('ham-cheese-classic'), [{ ingredient: 'egg', doneness: 0.5, shape: egg(s).shape }], 10)
    expect(r.cooking.find((c) => c.ingredient === 'egg')!.score).toBe(0.5) // cooked, but no shape
  })

  it('half-shaped (below squareFull) does not trigger the quick set', () => {
    let s = run(pour(), ...tick(3))
    const uid = s.griddle[0].uid
    for (let i = 0; i < 5; i++) s = run(s, { type: 'stir', uid, x: 0.05, z: 0.02, length: 0, tap: true })
    s = run(s, ...tick(3))
    expect(egg(s).setting).toBeNull()
    expect(eggPhase(egg(s).doneness)).toBe('curd')
  })
})

describe('new ingredients', () => {
  it('fried egg: no flipping, the white cooks through, then burns; not pickable while see-through', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'friedEgg' }, { type: 'dropOnGriddle' })
    const f = s.griddle[0]
    expect(f.kind).toBe('fried')
    s = run(s, { type: 'pickGriddle', uid: f.uid })
    expect(s.held).toBeNull()
    expect(said(s)).toMatch(/투명/)
    s = run(s, { type: 'flip', uid: f.uid }, ...tick(13))
    const g = s.griddle[0]
    expect(g.kind === 'fried' && grade(g.doneness)).toBe('perfect')
    expect(isReady(g)).toBe(true)
    s = run(s, ...tick(12))
    expect(s.griddle[0].kind === 'fried' && grade(s.griddle[0].doneness)).toBe('burnt')
  })

  it('a fried egg must be cooked first: it cannot go raw onto the stack', () => {
    const s = run(createInitialState(), { type: 'pickSource', ingredient: 'friedEgg' }, { type: 'dropOnStack' })
    expect(s.stack).toHaveLength(0)
    expect(said(s)).toMatch(/철판에 먼저/)
  })

  it('bacon and hash brown follow the ham rules: each face separately, tap flips', () => {
    for (const ing of ['bacon', 'hashbrown'] as const) {
      let s = run(createInitialState(), { type: 'pickSource', ingredient: ing }, { type: 'dropOnGriddle' })
      const uid = s.griddle[0].uid
      s = run(s, ...tick(15), { type: 'flip', uid }, ...tick(15))
      const it = s.griddle[0]
      if (it.kind !== 'sided') throw new Error()
      expect(it.ingredient).toBe(ing)
      expect(it.flips).toBe(1)
      expect(isReady(it)).toBe(true)
      s = run(s, { type: 'pickGriddle', uid }, { type: 'dropOnStack' })
      expect(s.stack[0]).toMatchObject({ ingredient: ing })
    }
  })

  it('bacon cooks faster than ham, hash brown a bit slower', () => {
    expect(INGREDIENTS.bacon.cookRate).toBeGreaterThan(INGREDIENTS.ham.cookRate)
    expect(INGREDIENTS.hashbrown.cookRate).toBeLessThan(INGREDIENTS.ham.cookRate)
  })

  it('every recipe uses known ingredients, and the morning menu judges its fried egg and hash brown', () => {
    for (const r of RECIPES) for (const id of r.layers) expect(INGREDIENTS[id]).toBeDefined()
    const r = judge(
      getRecipe('fried-egg-morning'),
      [
        { ingredient: 'bread', doneness: 0.5 },
        { ingredient: 'sauce' },
        { ingredient: 'friedEgg', doneness: 0.5 },
        { ingredient: 'hashbrown', sides: [0.5, 0.5] },
        { ingredient: 'cabbage' },
        { ingredient: 'sauce' },
        { ingredient: 'bread', doneness: 0.5 },
      ],
      30,
    )
    expect(r.total).toBe(100)
    expect(r.cooking.map((c) => c.ingredient)).toEqual(['bread', 'friedEgg', 'hashbrown', 'bread'])
  })
})

describe('the shift: five orders in a row', () => {
  const stackRaw = (s: GameState, ids: string[]) => {
    for (const id of ids) s = run(s, { type: 'pickSource', ingredient: id as never }, { type: 'dropOnStack' })
    return s
  }

  it('every shift is the same fixed list, easiest first (for ranking)', () => {
    expect(createInitialState().orders).toEqual(['ham-cheese-classic', 'fried-egg-morning', 'bacon-double', 'ham-cheese-classic', 'bacon-double'])
    expect(SHIFT.orders).toBe(5)
    const s = run(createInitialState(), { type: 'restart' })
    expect(s.orders).toEqual(createInitialState().orders)
    expect(nextOrder(s)).toBe('fried-egg-morning')
    expect(new Set(s.orders)).toEqual(new Set(RECIPES.map((r) => r.id)))
  })

  it('serving brings up the next order at once, keeps the griddle, and records a result line', () => {
    let s = createInitialState({ orders: ['ham-cheese-classic', 'bacon-double', 'fried-egg-morning', 'ham-cheese-classic', 'bacon-double'] })
    expect(nextOrder(s)).toBe('bacon-double')
    // something for the next order is already cooking
    s = run(s, { type: 'pickSource', ingredient: 'bacon' }, { type: 'dropOnGriddle', slot: 2 }, ...tick(10))
    s = stackRaw(s, ['bread', 'sauce'])
    s = run(s, { type: 'pack' }, { type: 'serve' })
    expect(s.phase).toBe('playing')
    expect(s.current).toBe(1)
    expect(s.recipeId).toBe('bacon-double')
    expect(s.stack).toHaveLength(0)
    expect(s.griddle.map((g) => g.ingredient)).toEqual(['bacon'])
    expect(s.orderStart).toBeCloseTo(10, 5)
    expect(s.results).toHaveLength(1)
    expect(s.results[0]).toMatchObject({ index: 0, recipeId: 'ham-cheese-classic', timedOut: false })
    expect(reasonText(ko, s.results[0].reason)).toMatch(/빠졌어요/)
    expect(s.served?.stack.map((l) => l.ingredient)).toEqual(['bread', 'sauce'])
    // each order's time counts from when it came up
    s = run(s, ...tick(5))
    s = stackRaw(s, ['bread'])
    s = run(s, { type: 'pack' }, { type: 'serve' })
    expect(s.results[1].time).toBeCloseTo(5, 5)
  })

  it('after the fifth order the shift is over; restart starts a new one', () => {
    let s = createInitialState()
    for (let i = 0; i < SHIFT.orders; i++) {
      expect(s.phase).toBe('playing')
      s = stackRaw(s, ['bread'])
      s = run(s, { type: 'pack' }, { type: 'serve' })
    }
    expect(s.phase).toBe('over')
    expect(s.results.map((r) => r.index)).toEqual([0, 1, 2, 3, 4])
    expect(nextOrder(s)).toBeNull()
    // nothing but restart works now
    expect(run(s, { type: 'pickSource', ingredient: 'bread' })).toBe(s)
    const t = run(s, { type: 'restart' })
    expect(t.phase).toBe('playing')
    expect(t.results).toHaveLength(0)
    expect(t.orders).toEqual(s.orders)
  })

  it('when the shift clock runs out, the order in progress and the rest score 0', () => {
    let s = createInitialState()
    s = stackRaw(s, ['bread'])
    s = run(s, { type: 'pack' }, { type: 'serve' }) // order 1 done
    s = run(s, ...tick(SHIFT.timeLimit + 1, 1))
    expect(s.phase).toBe('over')
    expect(s.elapsed).toBe(SHIFT.timeLimit)
    expect(s.results).toHaveLength(SHIFT.orders)
    expect(s.results[0].timedOut).toBe(false)
    expect(s.results.slice(1).every((r) => r.timedOut && r.total === 0)).toBe(true)
    expect(reasonText(ko, s.results[1].reason)).toMatch(/시간 초과/)
    // the clock and the griddle stop
    expect(run(s, { type: 'tick', dt: 5 })).toBe(s)
  })

  it('the next order can be prepped while the current one is packed', () => {
    let s = stackRaw(createInitialState(), ['bread'])
    s = run(s, { type: 'pack' }, { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle' })
    expect(s.phase).toBe('packed')
    expect(s.griddle).toHaveLength(1)
  })
})

describe('the bin', () => {
  it('throwing away a griddle item (raw or burnt) frees its slot and counts as waste', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle', slot: 0 }, ...tick(40))
    expect(s.griddle[0].kind === 'toast' && grade(s.griddle[0].doneness)).toBe('burnt')
    s = run(s, { type: 'pickGriddle', uid: s.griddle[0].uid }, { type: 'trashHeld' })
    expect(s.griddle).toHaveLength(0)
    expect(s.trashed).toBe(1)
    // a raw one too, and something straight from a bin
    s = run(s, { type: 'pickSource', ingredient: 'ham' }, { type: 'dropOnGriddle' })
    s = run(s, { type: 'pickGriddle', uid: s.griddle[0].uid }, { type: 'trashHeld' })
    s = run(s, { type: 'pickSource', ingredient: 'cheese' }, { type: 'trashHeld' })
    expect(s.trashed).toBe(3)
  })

  it('맨 위 빼기 throws the top layer away; putting a bin item back (내려놓기) is free', () => {
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnStack' }, { type: 'pickSource', ingredient: 'sauce' }, { type: 'dropOnStack' })
    s = run(s, { type: 'popStack' })
    expect(s.stack.map((l) => l.ingredient)).toEqual(['bread'])
    expect(s.trashed).toBe(1)
    s = run(s, { type: 'pickSource', ingredient: 'corn' }, { type: 'cancelHeld' })
    expect(s.trashed).toBe(1)
  })

  it('each thrown-away ingredient costs SHIFT.trashPenalty (2) points off the shift total, never below 0', () => {
    expect(SHIFT.trashPenalty).toBe(2)
    const results = [{ total: 90 }, { total: 80 }] as GameState['results']
    expect(shiftScore({ results, trashed: 3 })).toMatchObject({ orders: 170, penalty: 6, total: 164 })
    expect(shiftScore({ results: [{ total: 3 }] as GameState['results'], trashed: 5 }).total).toBe(0)
    expect(createInitialState().trashed).toBe(0)
    let s = run(createInitialState(), { type: 'pickSource', ingredient: 'corn' }, { type: 'trashHeld' }, { type: 'restart' })
    expect(s.trashed).toBe(0)
    s = run(s, { type: 'pickSource', ingredient: 'corn' }, { type: 'trashHeld' })
    expect(said(s)).toMatch(/-2점/)
  })
})

describe('full play-through and judging', () => {
  it('a perfect run scores 100', () => {
    let s = createInitialState()
    s = run(
      s,
      { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle', slot: 0 },
      { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle', slot: 1 },
      { type: 'pickSource', ingredient: 'ham' }, { type: 'dropOnGriddle', slot: 2 },
      { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle', slot: 3 },
    )
    const [, , ham, egg] = s.griddle
    s = run(s, ...tick(8)) // egg is curd now
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      s = run(s, { type: 'stir', uid: egg.uid, x: Math.cos(a) * 0.15, z: Math.sin(a) * 0.15, length: 0.08 })
    }
    s = run(s, ...tick(7), { type: 'flip', uid: ham.uid }, ...tick(15)) // t = 30s total
    // toast: 30s → 0.75 (over); too long. Take the toasts off earlier in a real run;
    // here check the reducer by stacking what we have, then judge a hand-made perfect stack.
    expect(s.griddle).toHaveLength(4)

    const recipe = getRecipe('ham-cheese-classic')
    const perfect = judge(
      recipe,
      [
        { ingredient: 'bread', doneness: 0.5 },
        { ingredient: 'sauce' },
        { ingredient: 'egg', doneness: 0.5, shape: new Array(16).fill(0.9) },
        { ingredient: 'corn' },
        { ingredient: 'cheese' },
        { ingredient: 'ham', sides: [0.5, 0.5] },
        { ingredient: 'cabbage' },
        { ingredient: 'sauce' },
        { ingredient: 'bread', doneness: 0.55 },
      ],
      recipe.parTime,
    )
    expect(perfect.total).toBe(100)
    expect(perfect.order.every((r) => r.ok)).toBe(true)
  })

  it('wrong order, burnt toast and a slow time lose points', () => {
    const recipe = getRecipe('ham-cheese-classic')
    const r = judge(
      recipe,
      [
        { ingredient: 'bread', doneness: 0.95 },
        { ingredient: 'egg', doneness: 0.5, shape: new Array(16).fill(0.2) },
        { ingredient: 'sauce' },
        { ingredient: 'bread', doneness: 0.5 },
      ],
      300,
    )
    expect(r.order.filter((x) => x.ok).length).toBe(1)
    expect(r.cooking[0]).toMatchObject({ ingredient: 'bread', place: 'bottom', detail: { kind: 'toast', grade: 'burnt' } })
    expect(r.cooking.find((c) => c.ingredient === 'ham')?.missing).toBe(true)
    expect(r.timeScore).toBe(0)
    expect(r.total).toBeLessThan(40)
  })

  it('stack → pack → serve produces a result; restart resets', () => {
    let s = run(
      createInitialState(),
      { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnStack' },
      { type: 'pack' }, { type: 'serve' },
    )
    expect(s.results[0].result?.order[0].ok).toBe(true)
    s = run(s, { type: 'restart' })
    expect(s.phase).toBe('playing')
    expect(s.stack).toHaveLength(0)
  })

  it('the one-line reason names the biggest deduction', () => {
    const recipe = getRecipe('ham-cheese-classic')
    const stack = (hamBack: number) => [
      { ingredient: 'bread', doneness: 0.5 },
      { ingredient: 'sauce' },
      { ingredient: 'egg', doneness: 0.5, shape: new Array(16).fill(0.9) },
      { ingredient: 'corn' },
      { ingredient: 'cheese' },
      { ingredient: 'ham', sides: [0.5, hamBack] },
      { ingredient: 'cabbage' },
      { ingredient: 'sauce' },
      { ingredient: 'bread', doneness: 0.5 },
    ] as Parameters<typeof judge>[1]
    expect(reasonText(ko, mainDeduction(judge(recipe, stack(0.5), 20), recipe))).toBe('감점 없음')
    expect(reasonText(ko, mainDeduction(judge(recipe, stack(0.1), 20), recipe))).toBe('햄: 앞 익음 · 뒤 날것')
    expect(reasonText(ko, mainDeduction(judge(recipe, stack(0.5), recipe.parTime + 30), recipe))).toBe('기준 시간보다 30초 늦었어요')
    expect(DONENESS.perfect).toBe(0.4)
  })

  it('speed multiplies cooking and the clock', () => {
    let s = run(createInitialState(), { type: 'setSpeed', speed: 4 }, { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle' })
    s = run(s, ...tick(3))
    expect(s.elapsed).toBeCloseTo(12, 5)
    if (s.griddle[0].kind === 'toast') expect(grade(s.griddle[0].doneness)).toBe('perfect')
  })
})
