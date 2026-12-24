/**
 * Client for the ranking API (functions/api/scores). Never throws: any failure (offline, no server in
 * `npm run dev`, a timeout) comes back as { ok: false, error } and the game carries on. `error` is a code; the words
 * are in src/i18n (`errors`).
 */
import { isErrorCode, type ErrorCode } from '../game/text'
import type { RankRow, ScoreSubmission } from '../game/ranking'

export type TopReply = { ok: true; top: RankRow[] } | { ok: false; error: ErrorCode }
export type SubmitReply = { ok: true; rank: number; nickname: string; top: RankRow[] } | { ok: false; error: ErrorCode }

async function call<T>(path: string, init?: RequestInit): Promise<T | { ok: false; error: ErrorCode }> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(path, { ...init, signal: ctrl.signal, headers: { 'Content-Type': 'application/json' } })
    const body = (await res.json().catch(() => null)) as { ok?: boolean; code?: unknown } | null
    if (body && body.ok === true) return body as T
    // a reason from our server is shown; anything else (a 404 page, a proxy error) is "offline"
    return { ok: false, error: isErrorCode(body?.code) ? body.code : 'offline' }
  } catch {
    return { ok: false, error: 'offline' }
  } finally {
    clearTimeout(timer)
  }
}

export const fetchTop = () => call<TopReply>('/api/scores/top')

export const submitScore = (s: ScoreSubmission) => call<SubmitReply>('/api/scores', { method: 'POST', body: JSON.stringify(s) })
