import { describe, expect, it } from 'vitest'
import { createInitialState, reduce, SHIFT, type Action, type GameState } from '../game/state'
import { DONENESS } from '../game/cooking'
import { INGREDIENTS } from '../game/ingredients'
import { BURN_AT, CueLimiter, CUE_TIMING, cuesFor, finishCue, MAX_VOICES, sizzleLevel, heat } from './cues'

/** Apply actions one by one, collecting the cues of each step. */
function run(s: GameState, ...actions: Action[]) {
  const cues: string[][] = []
  for (const a of actions) {
    const n = reduce(s, a)
    cues.push(cuesFor(s, n))
    s = n
  }
  return { s, cues }
}

const fresh = () => createInitialState()

describe('cues: hands', () => {
  it('pick from a bin, put on the griddle', () => {
    const { cues } = run(fresh(), { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle', slot: 0 })
    expect(cues).toEqual([['pick'], ['drop']])
  })
  it('egg mix on the griddle is a pour, not a drop', () => {
    const { cues } = run(fresh(), { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle', slot: 1 })
    expect(cues[1]).toEqual(['pour'])
  })
  it('stacking is a drop; throwing away is trash (no drop with it)', () => {
    let { s, cues } = run(fresh(), { type: 'pickSource', ingredient: 'cheese' }, { type: 'dropOnStack' })
    expect(cues[1]).toEqual(['drop'])
    ;({ s, cues } = run(s, { type: 'pickSource', ingredient: 'cheese' }, { type: 'trashHeld' }))
    expect(cues[1]).toEqual(['trash'])
    ;({ cues } = run(s, { type: 'popStack' }))
    expect(cues[0]).toEqual(['trash'])
  })
  it('nothing for a state change with no sound (speed)', () => {
    expect(run(fresh(), { type: 'setSpeed', speed: 2 }).cues).toEqual([[]])
  })
})

describe('cues: griddle', () => {
  const withHam = () => run(fresh(), { type: 'pickSource', ingredient: 'ham' }, { type: 'dropOnGriddle', slot: 0 }).s

  it('flip', () => {
    const s = withHam()
    const uid = s.griddle[0].uid
    expect(run(s, { type: 'flip', uid }).cues).toEqual([['flip']])
  })

  it('ready once when it can come off, burn once when it starts to burn', () => {
    let s = run(fresh(), { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle', slot: 0 }).s
    const all: string[] = []
    for (let i = 0; i < 600; i++) {
      const n = reduce(s, { type: 'tick', dt: 0.1 })
      all.push(...cuesFor(s, n))
      s = n
      if (heat(s.griddle[0]) >= BURN_AT + 0.05) break
    }
    expect(all.filter((c) => c === 'ready')).toHaveLength(1)
    expect(all.filter((c) => c === 'burn')).toHaveLength(1)
    expect(all.indexOf('ready')).toBeLessThan(all.indexOf('burn'))
  })

  it('rubbing the egg scrapes; the clock relaxing it does not', () => {
    let s = run(fresh(), { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle', slot: 0 }).s
    s = reduce(s, { type: 'tick', dt: 2.5 }) // curd
    const uid = s.griddle[0].uid
    const r = run(s, { type: 'stir', uid, x: 0.12, z: 0, length: 0.06 })
    expect(r.cues[0]).toContain('scrape')
    const t = run(r.s, { type: 'tick', dt: 0.1 })
    expect(t.cues[0]).not.toContain('scrape')
  })
})

describe('cues: order flow and clock', () => {
  it('pack, then serve + next customer', () => {
    let s = run(fresh(), { type: 'pickSource', ingredient: 'cheese' }, { type: 'dropOnStack' }).s
    const r = run(s, { type: 'pack' }, { type: 'serve' })
    expect(r.cues[0]).toEqual(['pack'])
    expect(r.cues[1]).toEqual(['serve', 'customer'])
    s = r.s
  })

  it('a new shift brings the first customer', () => {
    const s = reduce(fresh(), { type: 'tick', dt: 5 })
    expect(cuesFor(s, reduce(s, { type: 'restart' }))).toEqual(['customer'])
  })

  it('ticks every second of the last 30, urgent in the last 10, none before', () => {
    let s = reduce(fresh(), { type: 'tick', dt: SHIFT.timeLimit - 40 })
    const all: string[] = []
    for (let i = 0; i < 500 && s.phase !== 'over'; i++) {
      const n = reduce(s, { type: 'tick', dt: 0.1 })
      all.push(...cuesFor(s, n))
      s = n
    }
    expect(all.filter((c) => c === 'tick')).toHaveLength(20) // 30..11
    expect(all.filter((c) => c === 'tickUrgent')).toHaveLength(10) // 10..1
    expect(all.at(-1)).toBe('finishSad') // time ran out with nothing served
  })

  it('finish jingle by score band', () => {
    const r = (t: number) => ({ index: 0, recipeId: 'x', total: t, reason: { id: 'none' as const }, time: 1, timedOut: false, result: null })
    expect(finishCue({ results: [r(95), r(90), r(85), r(90), r(88)], trashed: 0 })).toBe('finishGreat')
    expect(finishCue({ results: [r(70), r(60), r(65), r(70), r(60)], trashed: 0 })).toBe('finishGood')
    expect(finishCue({ results: [r(30), r(0), r(0), r(0), r(0)], trashed: 0 })).toBe('finishSad')
  })
})

describe('cue limiter', () => {
  it('the same cue never twice inside its gap (one frame cannot stack it)', () => {
    const l = new CueLimiter()
    expect(l.allow('pick', 0)).toBe(true)
    expect(l.allow('pick', 0)).toBe(false)
    expect(l.allow('pick', CUE_TIMING.pick.gap - 1)).toBe(false)
    expect(l.allow('pick', CUE_TIMING.pick.gap)).toBe(true)
  })
  it('different cues are independent', () => {
    const l = new CueLimiter()
    expect(l.allow('pick', 0)).toBe(true)
    expect(l.allow('flip', 0)).toBe(true)
  })
  it(`no more than ${MAX_VOICES} at once; a voice frees up when its sound ends`, () => {
    const l = new CueLimiter()
    const cues = ['pick', 'drop', 'pour', 'flip', 'ready', 'trash', 'pack', 'customer'] as const
    const ok = cues.map((c) => l.allow(c, 0))
    expect(ok.filter(Boolean)).toHaveLength(MAX_VOICES)
    expect(l.allow('serve', 1000)).toBe(true) // the short ones have ended by then
  })
  it('the end-of-shift jingle and the serve chime are never dropped by the voice cap', () => {
    const l = new CueLimiter()
    for (const c of ['pick', 'drop', 'pour', 'flip', 'ready', 'trash'] as const) l.allow(c, 0)
    expect(l.allow('pack', 1)).toBe(false) // cap full
    expect(l.allow('serve', 1)).toBe(true)
    expect(l.allow('finishGreat', 1)).toBe(true)
    expect(l.allow('finishGreat', 2)).toBe(false) // but still not twice in a row
  })
  it('sizzle grows with the items on the griddle and is silent with none', () => {
    expect(sizzleLevel(0)).toBe(0)
    expect(sizzleLevel(1)).toBeGreaterThan(0)
    expect(sizzleLevel(2)).toBeGreaterThan(sizzleLevel(1))
    expect(sizzleLevel(4)).toBeLessThanOrEqual(1)
  })
})

describe('cue timing follows the cooking tempo and the shift limit', () => {
  /** Seconds after going on the griddle when `cue` first sounds (one item, nothing else on). */
  const firstCue = (ingredient: 'bread' | 'friedEgg', cue: string) => {
    let s = run(fresh(), { type: 'pickSource', ingredient }, { type: 'dropOnGriddle', slot: 0 }).s
    for (let t = 0; t < 60; t += 0.05) {
      const n = reduce(s, { type: 'tick', dt: 0.05 })
      if (cuesFor(s, n).includes(cue as never)) return n.elapsed
      s = n
    }
    return Infinity
  }
  it.each(['bread', 'friedEgg'] as const)('%s: "ready" exactly when it turns golden, "burn" when it starts to burn', (id) => {
    const rate = INGREDIENTS[id].cookRate
    expect(firstCue(id, 'ready')).toBeCloseTo(DONENESS.perfect / rate, 0)
    expect(firstCue(id, 'burn')).toBeCloseTo(DONENESS.over / rate, 0)
  })
  it('the clock ticks from 30 s before the shift limit', () => {
    let s = fresh()
    const at: number[] = []
    while (s.phase !== 'over') {
      const n = reduce(s, { type: 'tick', dt: 0.1 })
      if (cuesFor(s, n).some((c) => c.startsWith('tick'))) at.push(n.elapsed)
      s = n
    }
    expect(at[0]).toBeGreaterThan(SHIFT.timeLimit - 30)
    expect(at[0]).toBeLessThanOrEqual(SHIFT.timeLimit - 29)
    expect(at).toHaveLength(30)
  })
})
