/**
 * Global ranking rules, shared by the game (what to show, what to send) and the server
 * (functions/api/scores: what to accept). Pure TypeScript, no browser or Workers APIs.
 *
 * A shift makes the ranking when all five orders were served with 60 points or more.
 * Order: shorter shift time first, then higher total, then who got there first.
 */
import { SHIFT } from './state'
import { GAME } from './config'
import type { ErrorCode } from './text'

export const RANKING = {
  /** Every order needs at least this to make the ranking. */
  minOrderScore: 60,
  /** Faster than this is not a real shift (5 orders × cooking times): refused. Seconds. */
  minTime: 45,
  /** Slower than the shift limit is impossible. Seconds. */
  maxTime: SHIFT.timeLimit,
  maxTrashed: 99,
  top: 10,
  nickname: { min: 2, max: 10 },
  /** Per hashed IP: at most `limit` submissions in `windowMs`. */
  rate: { limit: 5, windowMs: 10 * 60_000 },
  /** Hashed IPs are deleted after this. */
  keepIpHashMs: 30 * 24 * 3600_000,
} as const

/** The shift's total the same way the game counts it (orders − 2 per thrown-away ingredient, ≥ 0). */
export const shiftTotal = (orders: readonly number[], trashed: number) =>
  Math.max(0, orders.reduce((a, b) => a + b, 0) - trashed * SHIFT.trashPenalty)

/** Does a finished shift qualify? (All orders served, each ≥ 60.) */
export function isRankable(results: readonly { total: number; timedOut: boolean }[]): boolean {
  return results.length === SHIFT.orders && results.every((r) => !r.timedOut && r.total >= RANKING.minOrderScore)
}

// ------------------------------------------------------------------ nicknames

/**
 * Words a nickname may not contain (checked after lower-casing and removing digits and spaces, so
 * "시1발" or "F U C K" are caught too). Short on purpose: common Korean and English swear words and slurs.
 */
const BLOCKED = [
  '시발', '씨발', '씨빨', '시빨', '씨바', '시바새', '쌍년', '썅', '병신', '븅신', '빙신', '좆', '존나', '졸라', '개새', '새끼', '쌔끼', '색히',
  '지랄', '염병', '닥쳐', '꺼져', '미친놈', '미친년', '애미', '애비', '느금', '니미', '엠창', '창녀', '걸레', '보지', '자지', '섹스', '년놈',
  '장애인', '한남', '김치녀', '틀딱', '일베', '운영자', '관리자',
  'fuck', 'fck', 'shit', 'bitch', 'biatch', 'cunt', 'dick', 'pussy', 'nigg', 'fag', 'slut', 'whore', 'sex', 'porn', 'admin',
  'asshole', 'arsehole', 'dumbass', 'jackass', 'bastard', 'bollock', 'twat', 'wanker', 'jizz', 'dildo', 'penis', 'vagina', 'blowjob', 'rapist',
  'retard', 'tranny', 'chink', 'wetback', 'beaner', 'raghead', 'towelhead', 'hitler',
] as const

/** Refused only as the whole name: these also sit inside ordinary words (Grape, Spicy, Cucumber, Nazir). */
const BLOCKED_ALONE = ['ass', 'arse', 'cock', 'cum', 'tit', 'tits', 'boob', 'boobs', 'rape', 'spic', 'coon', 'negro', 'paki', 'jap', 'homo', 'hoe', 'fuk', 'wank', 'dyke', 'gook', 'kike', 'nazi'] as const

const ALLOWED = /^[가-힣A-Za-z0-9]+$/
const GUEST = /^손님#\d{4}$/

export type NicknameCheck = { ok: true; value: string } | { ok: false; error: ErrorCode }

/** Validate a nickname typed by the player. Empty is fine: the server then picks "손님#1234". */
export function checkNickname(raw: string): NicknameCheck {
  const value = raw.normalize('NFC').trim()
  if (value === '') return { ok: true, value: '' }
  if (GUEST.test(value)) return { ok: true, value }
  const { min, max } = RANKING.nickname
  if ([...value].length < min || [...value].length > max) return { ok: false, error: 'nicknameLength' }
  if (!ALLOWED.test(value)) return { ok: false, error: 'nicknameChars' }
  if (hasBlockedWord(value)) return { ok: false, error: 'nicknameBlocked' }
  return { ok: true, value }
}

export function hasBlockedWord(s: string): boolean {
  const flat = s.toLowerCase().replace(/[\s\d_.\-]/g, '')
  return BLOCKED.some((w) => flat.includes(w)) || BLOCKED_ALONE.some((w) => flat === w)
}

/** "손님#1234" for an empty nickname (`rnd` is 0..1). */
export const guestName = (rnd: number) => `손님#${1000 + Math.min(8999, Math.floor(rnd * 9000))}`

// ------------------------------------------------------------------ submissions

export interface ScoreSubmission {
  nickname: string
  /** Shift time in milliseconds. */
  timeMs: number
  /** The five order scores, in order. */
  orders: number[]
  trashed: number
  version: string
}

export type SubmissionCheck = { ok: true; value: ScoreSubmission & { total: number } } | { ok: false; error: ErrorCode }

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** Server-side check of a ranking entry (the body is untrusted JSON). */
export function checkSubmission(body: unknown): SubmissionCheck {
  if (!body || typeof body !== 'object') return { ok: false, error: 'badRequest' }
  const b = body as Record<string, unknown>
  const nick = typeof b.nickname === 'string' ? checkNickname(b.nickname) : ({ ok: false, error: 'nicknameMissing' } as const)
  if (!nick.ok) return nick
  if (!Array.isArray(b.orders) || b.orders.length !== SHIFT.orders || !b.orders.every((v) => isInt(v) && v >= 0 && v <= 100))
    return { ok: false, error: 'badOrders' }
  const orders = b.orders as number[]
  if (orders.some((v) => v < RANKING.minOrderScore)) return { ok: false, error: 'lowOrder' }
  if (!isInt(b.timeMs) || b.timeMs > RANKING.maxTime * 1000) return { ok: false, error: 'badTime' }
  if (b.timeMs < RANKING.minTime * 1000) return { ok: false, error: 'tooFast' }
  if (!isInt(b.trashed) || b.trashed < 0 || b.trashed > RANKING.maxTrashed) return { ok: false, error: 'badTrashed' }
  if (typeof b.version !== 'string' || !/^[0-9A-Za-z.\-]{1,20}$/.test(b.version)) return { ok: false, error: 'badVersion' }
  // the ranking is per version (a new cooking tempo makes old times incomparable)
  if (b.version !== GAME.version) return { ok: false, error: 'oldVersion' }
  const value = { nickname: nick.value, timeMs: b.timeMs, orders, trashed: b.trashed, version: b.version }
  return { ok: true, value: { ...value, total: shiftTotal(orders, value.trashed) } }
}

export interface RankRow {
  rank: number
  nickname: string
  timeMs: number
  total: number
  /** Only in the reply to the player who sent it: marks their own row. */
  mine?: boolean
}

/** Ranking order: shorter time, then higher total, then earlier entry (lower id). */
export function compareEntries(a: { timeMs: number; total: number; id: number }, b: { timeMs: number; total: number; id: number }) {
  return a.timeMs - b.timeMs || b.total - a.total || a.id - b.id
}

// ------------------------------------------------------------------ the player's own best (localStorage)

export interface BestRecord {
  timeMs: number
  total: number
  /** Made the ranking rules (all orders ≥ 60). */
  rankable: boolean
  at: number
}

/**
 * Is `b` better than `a`? A ranking-quality shift beats any other; between two of those the ranking
 * order decides; otherwise the higher total wins.
 */
export function isBetter(b: BestRecord, a: BestRecord | null): boolean {
  if (!a) return true
  if (b.rankable !== a.rankable) return b.rankable
  if (b.rankable) return b.timeMs < a.timeMs || (b.timeMs === a.timeMs && b.total > a.total)
  return b.total > a.total
}

export function parseBest(raw: string | null): BestRecord | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as BestRecord
    return isInt(v.timeMs) && isInt(v.total) && typeof v.rankable === 'boolean' ? v : null
  } catch {
    return null
  }
}
