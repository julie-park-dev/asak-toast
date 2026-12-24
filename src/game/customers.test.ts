import { describe, expect, it } from 'vitest'
import {
  band,
  bossLine,
  bossSituation,
  CHARACTERS,
  customerAt,
  MANY_TRASHED,
  orderLine,
  reaction,
  SHIFT_ORDERS,
} from './customers'
import { createInitialState, nextOrder, reduce } from './state'
import type { Reason } from './text'
import { ko } from '../i18n/ko'
import { lineText } from '../i18n/text'

/** A fixed "random" sequence. */
const seq = (...v: number[]) => {
  let i = 0
  return () => v[i++ % v.length]
}

describe('fixed shift and its customers', () => {
  it('the five orders, each with its own customer, in the fixed order', () => {
    expect(SHIFT_ORDERS.map((o) => [o.recipeId, ko.characters[o.customer]])).toEqual([
      ['ham-cheese-classic', '딸기 토끼'],
      ['fried-egg-morning', '복숭아 햄스터'],
      ['bacon-double', '블루베리 강아지'],
      ['ham-cheese-classic', '레몬 병아리'],
      ['bacon-double', '오렌지 여우'],
    ])
    expect(customerAt(0)).toBe('strawberryRabbit')
    expect(customerAt(4)).toBe('orangeFox')
    expect(customerAt(5)).toBeNull()
  })

  it('the game follows the list: current customer, and the next preview is the next entry', () => {
    let s = createInitialState()
    for (let i = 0; i < SHIFT_ORDERS.length; i++) {
      expect(s.recipeId).toBe(SHIFT_ORDERS[i].recipeId)
      expect(customerAt(s.current)).toBe(SHIFT_ORDERS[i].customer)
      expect(nextOrder(s)).toBe(SHIFT_ORDERS[i + 1]?.recipeId ?? null)
      s = [{ type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnStack' }, { type: 'pack' }, { type: 'serve' }].reduce(reduce as never, s)
    }
    expect(s.phase).toBe('over')
  })

  it('every character has its image files named', () => {
    for (const c of Object.values(CHARACTERS)) expect(c.file).toMatch(/^[a-z_]+$/)
  })
})

describe('lines', () => {
  it('the order line names the menu', () => {
    expect(lineText(ko, orderLine('ham-cheese-classic', seq(0)))).toBe('햄치즈 클래식 하나 주세요!')
    expect(lineText(ko, orderLine('bacon-double', seq(0.99)))).toContain(ko.recipes['bacon-double'])
  })

  it('score bands', () => {
    expect([95, 90, 89, 70, 69, 50, 49, 0].map(band)).toEqual(['great', 'great', 'good', 'good', 'meh', 'meh', 'bad', 'bad'])
  })

  const say = (total: number, reason: Reason, timedOut = false) => {
    const { line, mood } = reaction({ total, reason, timedOut }, seq(0))
    return { line: lineText(ko, line), mood }
  }
  const cooking = (ingredient: 'egg' | 'ham', detail: Extract<Reason, { id: 'cooking' }>['detail']): Reason => ({ id: 'cooking', ingredient, place: null, detail })

  it('reactions come from the band, with a mood: happy, ok or sad', () => {
    expect(say(100, { id: 'none' })).toEqual({ line: ko.lines.score.great[0], mood: 'happy' })
    expect(ko.lines.score.good).toContain(say(80, { id: 'none' }).line)
    expect(say(30, { id: 'none' }).mood).toBe('sad')
    expect(say(0, { id: 'notReached' }, true)).toEqual({ line: ko.lines.timeout[0], mood: 'sad' })
  })

  it('a specific mistake gets a specific line (unless the order was great)', () => {
    expect(say(78, cooking('egg', { kind: 'egg', state: 'burnt', shape: 'square' })).line).toBe('계란이 좀 탔어요…')
    expect(say(78, cooking('ham', { kind: 'sided', front: 'perfect', back: 'raw' })).line).toMatch(/덜 익/)
    expect(say(92, cooking('egg', { kind: 'egg', state: 'over', shape: 'square' })).mood).toBe('happy')
  })

  it('the boss: time up, then a lot of waste, then the egg shape, otherwise the score band', () => {
    const ok = (total: number, shape = 'square') => ({
      total,
      timedOut: false,
      result: { cooking: [{ ingredient: 'egg', missing: false, detail: { kind: 'egg', state: 'perfect', shape } }] } as never,
    })
    expect(bossSituation([ok(95), { total: 0, timedOut: true, result: null }], 0)).toBe('timeUp')
    expect(bossSituation([ok(95), ok(95)], MANY_TRASHED)).toBe('manyTrashed')
    expect(bossSituation([ok(90, 'half'), ok(90)], 0)).toBe('eggShape')
    expect(bossSituation([ok(95), ok(90)], 1)).toBe('high')
    expect(bossSituation([ok(70), ok(65)], 0)).toBe('mid')
    expect(bossSituation([ok(30), ok(40)], 0)).toBe('low')
    expect(ko.lines.boss.high).toContain(lineText(ko, bossLine([ok(95)], 0, seq(0.4))))
  })

  it('the boss has 2–3 lines per situation, plain 반말 without a catchphrase ending', () => {
    for (const lines of Object.values(ko.lines.boss)) {
      expect(lines.length).toBeGreaterThanOrEqual(2)
      expect(lines.length).toBeLessThanOrEqual(3)
      for (const l of lines) expect(l).not.toMatch(/냥|습니다|세요/)
    }
  })
})
