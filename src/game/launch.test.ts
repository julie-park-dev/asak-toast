import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GAME } from './config'
import {
  checkNickname,
  checkSubmission,
  compareEntries,
  guestName,
  hasBlockedWord,
  isBetter,
  isRankable,
  parseBest,
  RANKING,
  shiftTotal,
  type BestRecord,
} from './ranking'
import { createInitialState, reduce, shiftScore, type Action, type GameState } from './state'
import { tutorialStep } from './tutorial'
import { ko } from '../i18n/ko'
import { META } from '../i18n/meta'
import { MIGRATIONS, migrationSql } from '../../functions/_lib/schema'

const run = (s: GameState, ...as: Action[]) => as.reduce(reduce, s)
const ok = { nickname: '토스트왕', timeMs: 150_000, orders: [90, 85, 80, 95, 70], trashed: 1, version: GAME.version }

describe('game name', () => {
  it('README heading uses the name from config', () => {
    const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8')
    expect(readme.split(/\r?\n/)[0]).toBe(`# ${META.en.name}`)
  })
})

describe('link previews', () => {
  it('page title = name | short description; index.html uses it for the tab, og and twitter', () => {
    expect(META.ko.pageTitle).toBe(`${META.ko.name} | ${META.ko.description}`)
    expect(META.en.pageTitle).toBe(`${META.en.name} | 3D Toast Shop Game`)
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    expect(html).toContain('<title>%PAGE_TITLE%</title>')
    expect(html).toContain('property="og:title" content="%PAGE_TITLE%"')
    expect(html).toContain('name="twitter:title" content="%PAGE_TITLE%"')
    expect(html).toContain('property="og:description" content="%GAME_DESCRIPTION%"')
    // the name alone stays for the home-screen icon
    expect(html).toContain('name="apple-mobile-web-app-title" content="%GAME_NAME%"')
  })
})

describe('D1 schema', () => {
  it.each(Object.keys(MIGRATIONS))('migrations/%s is the schema the functions use', (file) => {
    const sql = readFileSync(new URL(`../../migrations/${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    expect(sql.replace(/^(--.*\n)+\n/, '')).toBe(migrationSql(file))
  })
})

describe('ranking: who qualifies', () => {
  const r = (total: number, timedOut = false) => ({ total, timedOut })
  it('all five orders served with 60 or more', () => {
    expect(isRankable([r(60), r(99), r(70), r(80), r(100)])).toBe(true)
    expect(isRankable([r(59), r(99), r(70), r(80), r(100)])).toBe(false)
    expect(isRankable([r(90), r(90), r(90), r(90)])).toBe(false)
    expect(isRankable([r(90), r(90), r(90), r(90), r(90, true)])).toBe(false)
  })

  it('total is counted like the game: orders − 2 per thrown-away ingredient', () => {
    expect(shiftTotal([90, 85, 80, 95, 70], 3)).toBe(414)
    const results = [90, 85, 80, 95, 70].map((total, index) => ({ index, recipeId: 'x', total, reason: { id: 'none' as const }, time: 30, timedOut: false, result: null }))
    expect(shiftScore({ results, trashed: 3 }).total).toBe(shiftTotal([90, 85, 80, 95, 70], 3))
    expect(shiftTotal([0, 0, 0, 0, 0], 5)).toBe(0)
  })

  it('order: shorter time, then higher total, then the earlier entry', () => {
    const rows = [
      { id: 1, timeMs: 150_000, total: 400 },
      { id: 2, timeMs: 140_000, total: 380 },
      { id: 3, timeMs: 150_000, total: 450 },
      { id: 4, timeMs: 150_000, total: 450 },
    ]
    expect(rows.sort(compareEntries).map((r) => r.id)).toEqual([2, 3, 4, 1])
  })
})

describe('ranking: server-side check of an entry', () => {
  it('accepts a valid entry and computes the total itself', () => {
    const c = checkSubmission(ok)
    expect(c.ok && c.value.total).toBe(418)
  })

  it('refuses values out of range', () => {
    const bad = (patch: Record<string, unknown>) => checkSubmission({ ...ok, ...patch })
    expect(bad({ orders: [90, 85, 80, 95] }).ok).toBe(false)
    expect(bad({ orders: [90, 85, 80, 95, 101] }).ok).toBe(false)
    expect(bad({ orders: [90, 85, 80, 95, 59] })).toEqual({ ok: false, error: 'lowOrder' })
    expect(bad({ orders: [90, 85, 80, 95, 70.5] }).ok).toBe(false)
    expect(bad({ orders: '90,85' }).ok).toBe(false)
    expect(bad({ timeMs: RANKING.minTime * 1000 - 1 })).toEqual({ ok: false, error: 'tooFast' })
    expect(bad({ timeMs: RANKING.maxTime * 1000 + 1 }).ok).toBe(false)
    expect(bad({ timeMs: '150000' }).ok).toBe(false)
    expect(bad({ trashed: -1 }).ok).toBe(false)
    expect(bad({ version: '<script>' }).ok).toBe(false)
    // an older build (other cooking tempo) cannot add to this version's ranking
    expect(bad({ version: '1.0.0' })).toEqual({ ok: false, error: 'oldVersion' })
    expect(bad({ nickname: 'a' }).ok).toBe(false)
    expect(checkSubmission(null).ok).toBe(false)
    expect(checkSubmission('x').ok).toBe(false)
  })

  it('an empty nickname is accepted (the server names the player)', () => {
    const c = checkSubmission({ ...ok, nickname: '  ' })
    expect(c.ok && c.value.nickname).toBe('')
  })
})

describe('nicknames', () => {
  it('2–10 characters: Hangul, Latin letters, digits', () => {
    expect(checkNickname('토스트왕')).toEqual({ ok: true, value: '토스트왕' })
    expect(checkNickname(' Cherry99 ')).toEqual({ ok: true, value: 'Cherry99' })
    expect(checkNickname('가').ok).toBe(false)
    expect(checkNickname('가나다라마바사아자차카').ok).toBe(false) // 11
    expect(checkNickname('가나다라마바사아자차').ok).toBe(true) // 10
    expect(checkNickname('토스트 왕').ok).toBe(false)
    expect(checkNickname('ㅋㅋㅋ').ok).toBe(false)
    expect(checkNickname('toast!').ok).toBe(false)
    expect(checkNickname('<b>hi</b>').ok).toBe(false)
  })

  it('swear words are refused, also with digits or capitals in between', () => {
    for (const n of ['시발맛집', '씨1발', 'FuckToast', 'f0uck', '병신', 'ADMIN']) expect(checkNickname(n).ok, n).toBe(false)
    expect(hasBlockedWord('ShiT')).toBe(true)
    for (const n of ['Asshole1', 'BASTARD', 'reTard', 'Twat99', 'Nigga', 'faggot', 'Chink', 'Ki1ke', 'Nazi', 'ass', 'Cock7', 'spic', 'Rape'])
      expect(checkNickname(n), n).toEqual({ ok: false, error: 'nicknameBlocked' })
    // short words that also sit inside ordinary ones only count on their own
    for (const n of ['Spicy', 'Grape', 'Cucumber', 'Peacock', 'Classic', 'Raccoon', 'Japan', 'Title', 'Button', 'Fukuoka', 'Nazir', 'Swank']) expect(checkNickname(n).ok, n).toBe(true)
    for (const n of ['토스트왕', '아삭아삭', 'Cherry', '계란장인', '시바견']) expect(checkNickname(n).ok, n).toBe(true)
  })

  it('guest names', () => {
    expect(guestName(0)).toBe('손님#1000')
    expect(guestName(0.99999)).toBe('손님#9999')
    expect(checkNickname(guestName(0.5)).ok).toBe(true)
  })
})

describe('my best record', () => {
  const rec = (timeMs: number, total: number, rankable: boolean): BestRecord => ({ timeMs, total, rankable, at: 0 })
  it('a ranking-quality shift beats any other; then the ranking order', () => {
    expect(isBetter(rec(200_000, 300, false), null)).toBe(true)
    expect(isBetter(rec(230_000, 310, true), rec(100_000, 480, false))).toBe(true)
    expect(isBetter(rec(100_000, 480, false), rec(230_000, 310, true))).toBe(false)
    expect(isBetter(rec(150_000, 400, true), rec(160_000, 450, true))).toBe(true)
    expect(isBetter(rec(150_000, 400, true), rec(150_000, 401, true))).toBe(false)
    expect(isBetter(rec(150_000, 410, false), rec(100_000, 400, false))).toBe(true)
  })
  it('reads only well-formed saved values', () => {
    expect(parseBest(JSON.stringify(rec(1, 2, true)))).toEqual(rec(1, 2, true))
    expect(parseBest('{')).toBeNull()
    expect(parseBest('{"timeMs":"1"}')).toBeNull()
    expect(parseBest(null)).toBeNull()
  })
})

describe('first-order walkthrough', () => {
  it('follows what the player did, and ends after the first order', () => {
    let s = createInitialState()
    expect(tutorialStep(s)).toBe(0)
    s = run(s, { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle', slot: 0 })
    expect(tutorialStep(s)).toBe(1)
    s = run(s, { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle', slot: 3 })
    expect(tutorialStep(s)).toBe(2)
    s = run(s, { type: 'tick', dt: 19 }) // unshaped: sets on its own
    expect(tutorialStep(s)).toBe(3)
    s = run(s, { type: 'pickSource', ingredient: 'ham' }, { type: 'dropOnGriddle', slot: 2 })
    expect(tutorialStep(s)).toBe(3)
    const ham = s.griddle.find((g) => g.ingredient === 'ham')!
    s = run(s, { type: 'flip', uid: ham.uid })
    expect(tutorialStep(s)).toBe(4)
    s = run(s, { type: 'pickGriddle', uid: s.griddle.find((g) => g.ingredient === 'bread')!.uid }, { type: 'dropOnStack' })
    expect(tutorialStep(s)).toBe(5)
    expect(ko.tutorial.steps[5]).toContain('포장하기')
    s = run(s, { type: 'pack' }, { type: 'serve' })
    expect(tutorialStep(s)).toBeNull()
  })

  it('steps done out of order are skipped', () => {
    let s = createInitialState()
    s = run(s, { type: 'pickSource', ingredient: 'egg' }, { type: 'dropOnGriddle', slot: 3 })
    expect(tutorialStep(s)).toBe(0) // bread first
    s = run(s, { type: 'pickSource', ingredient: 'bread' }, { type: 'dropOnGriddle', slot: 0 })
    expect(tutorialStep(s)).toBe(2) // egg already poured
  })
})
