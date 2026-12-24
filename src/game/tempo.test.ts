import { describe, expect, it } from 'vitest'
import { DONENESS, EGG } from './cooking'
import { INGREDIENTS } from './ingredients'
import { RECIPES } from './recipes'
import { SHIFT } from './state'
import { RANKING } from './ranking'
import { GAME } from './config'
import { playShift } from '../../scripts/tempo'
import { topRows, type D1Database } from '../../functions/_lib/server'

/** Seconds at 1× for `ingredient` to go from raw to the start of "perfect". */
const toGolden = (id: keyof typeof INGREDIENTS) => DONENESS.perfect / INGREDIENTS[id].cookRate

describe('cooking tempo (1×)', () => {
  it('bread: golden in 10–12 s', () => {
    expect(toGolden('bread')).toBeGreaterThanOrEqual(10)
    expect(toGolden('bread')).toBeLessThanOrEqual(12)
  })
  it('ham, bacon, hash brown: one face in 6–8 s', () => {
    for (const id of ['ham', 'bacon', 'hashbrown'] as const) {
      expect(toGolden(id)).toBeGreaterThanOrEqual(6)
      expect(toGolden(id)).toBeLessThanOrEqual(8)
    }
  })
  it('fried egg: about 10 s; egg mix: liquid → curd in about 1.5 s', () => {
    expect(toGolden('friedEgg')).toBeCloseTo(10, 0)
    expect(EGG.liquidUntil / INGREDIENTS.egg.cookRate).toBeCloseTo(1.5, 1)
  })
  it('the margin before burning keeps its share of the cooking time (same grade bands for every ingredient)', () => {
    // golden → "a bit over" takes (0.65 − 0.4) / 0.4 = 62.5 % of the time to golden, as before
    for (const id of ['bread', 'ham', 'bacon', 'hashbrown', 'friedEgg'] as const) {
      const golden = toGolden(id)
      const margin = (DONENESS.over - DONENESS.perfect) / INGREDIENTS[id].cookRate
      expect(margin / golden).toBeCloseTo(0.625, 3)
    }
  })
})

describe('a steady player (scripts/tempo.ts) fits the new limits', () => {
  const s = playShift()
  it('serves all five within the shift limit, every order within its par time', () => {
    expect(s.results).toHaveLength(SHIFT.orders)
    expect(s.results.every((r) => !r.timedOut)).toBe(true)
    expect(s.elapsed).toBeLessThan(SHIFT.timeLimit)
    for (const r of s.results) expect(r.time).toBeLessThanOrEqual(RECIPES.find((x) => x.id === r.recipeId)!.parTime)
  })
  it('scores ranking quality, and is well above the "too fast" floor', () => {
    expect(s.results.every((r) => r.total >= RANKING.minOrderScore)).toBe(true)
    expect(s.elapsed).toBeGreaterThan(RANKING.minTime * 2)
  })
})

describe('ranking is per game version', () => {
  it('the top list only asks for this version', async () => {
    const seen: { sql: string; args: unknown[] }[] = []
    const db = {
      prepare(sql: string) {
        const st = {
          args: [] as unknown[],
          bind(...a: unknown[]) {
            st.args = a
            return st
          },
          async all() {
            seen.push({ sql, args: st.args })
            return { results: [{ id: 7, nickname: '토스트왕', time_ms: 120_000, total: 450 }] }
          },
        }
        return st
      },
    } as unknown as D1Database
    const rows = await topRows(db, 7)
    expect(seen[0].sql).toMatch(/WHERE version = \?/)
    expect(seen[0].args).toEqual([GAME.version, RANKING.top])
    expect(rows).toEqual([{ rank: 1, nickname: '토스트왕', timeMs: 120_000, total: 450, mine: true }])
    expect(GAME.version).toBe('1.1.0')
  })
})
