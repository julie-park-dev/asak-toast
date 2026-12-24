/**
 * Shared bits of the ranking API (Cloudflare Pages Functions + D1).
 * Never puts an IP address anywhere: only a salted SHA-256 of it is stored, and only for 30 days.
 */
import { RANKING, type RankRow } from '../../src/game/ranking'
import { GAME } from '../../src/game/config'
import type { ErrorCode } from '../../src/game/text'
import { ko } from '../../src/i18n/ko'
import { SCHEMA } from './schema'

// Minimal D1 / Pages types (no @cloudflare/workers-types dependency).
export interface D1Result<T> {
  results: T[]
}
export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  run(): Promise<unknown>
}
export interface D1Database {
  prepare(sql: string): D1Statement
  batch(statements: D1Statement[]): Promise<unknown[]>
}
export interface Env {
  DB?: D1Database
  /** Secret (Pages environment variable, encrypted). Without it the API refuses to store anything. */
  IP_SALT?: string
}
export interface Context {
  request: Request
  env: Env
  waitUntil(p: Promise<unknown>): void
  /** The next handler; here always the static file. */
  next(): Promise<Response>
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })

/** A refusal: `code` for the game (it shows its own text for it), `error` in Korean for anyone else. */
export const fail = (code: ErrorCode, status: number) => json({ ok: false, code, error: ko.errors[code] }, status)

let schemaReady: Promise<unknown> | null = null
/** Create the tables once per isolate (cheap no-op when they exist). */
export function ensureSchema(db: D1Database) {
  schemaReady ??= db.batch(SCHEMA.map((s) => db.prepare(s))).catch((e) => {
    schemaReady = null
    throw e
  })
  return schemaReady
}

export async function hashIp(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${ip}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

interface Row {
  id: number
  nickname: string
  time_ms: number
  total: number
}

/** The top of this version's ranking (rank 1 = fastest). `mineId` marks the caller's own row. */
export async function topRows(db: D1Database, mineId?: number, version: string = GAME.version): Promise<RankRow[]> {
  const { results } = await db
    .prepare('SELECT id, nickname, time_ms, total FROM scores WHERE version = ? ORDER BY time_ms ASC, total DESC, id ASC LIMIT ?')
    .bind(version, RANKING.top)
    .all<Row>()
  return results.map((r, i) => ({ rank: i + 1, nickname: r.nickname, timeMs: r.time_ms, total: r.total, ...(r.id === mineId ? { mine: true } : {}) }))
}

/** Drop hashed IPs older than 30 days (attempt log rows, and the hash on old scores). */
export function forgetOldIps(db: D1Database, now: number) {
  const before = now - RANKING.keepIpHashMs
  return db.batch([
    db.prepare('DELETE FROM attempts WHERE at < ?').bind(before),
    db.prepare('UPDATE scores SET ip_hash = NULL WHERE ip_hash IS NOT NULL AND created_at < ?').bind(before),
  ])
}
