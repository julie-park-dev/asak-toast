/**
 * POST /api/scores — add a shift to the ranking.
 * Body: { nickname, timeMs, orders: [5 scores], trashed, version }.
 * Reply: { ok: true, rank, nickname, top: RankRow[] } or { ok: false, code, error } (`code` picks the text in
 * the game; `error` is that text in Korean).
 */
import { checkSubmission, guestName, RANKING } from '../../../src/game/ranking'
import { ensureSchema, fail, forgetOldIps, hashIp, json, topRows, type Context } from '../../_lib/server'

export async function onRequestPost({ request, env, waitUntil }: Context): Promise<Response> {
  const db = env.DB
  if (!db || !env.IP_SALT) return fail('notReady', 503)
  if (Number(request.headers.get('Content-Length') ?? 0) > 2048) return fail('badRequest', 413)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail('badRequest', 400)
  }

  await ensureSchema(db)
  const now = Date.now()
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const ipHash = await hashIp(ip, env.IP_SALT)

  // rate limit: every attempt counts, valid or not
  const recent = await db
    .prepare('SELECT COUNT(*) AS n FROM attempts WHERE ip_hash = ? AND at > ?')
    .bind(ipHash, now - RANKING.rate.windowMs)
    .first<{ n: number }>()
  if ((recent?.n ?? 0) >= RANKING.rate.limit) return fail('rateLimited', 429)
  await db.prepare('INSERT INTO attempts (ip_hash, at) VALUES (?, ?)').bind(ipHash, now).run()
  waitUntil(forgetOldIps(db, now))

  const check = checkSubmission(body)
  if (!check.ok) return fail(check.error, 422)
  const v = check.value
  const nickname = v.nickname || guestName(Math.random())

  const inserted = await db
    .prepare(
      'INSERT INTO scores (nickname, time_ms, total, orders, trashed, version, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
    )
    .bind(nickname, v.timeMs, v.total, JSON.stringify(v.orders), v.trashed, v.version, ipHash, now)
    .first<{ id: number }>()
  const id = inserted!.id

  const ahead = await db
    .prepare(
      'SELECT COUNT(*) AS n FROM scores WHERE version = ?4 AND (time_ms < ?1 OR (time_ms = ?1 AND (total > ?2 OR (total = ?2 AND id < ?3))))',
    )
    .bind(v.timeMs, v.total, id, v.version)
    .first<{ n: number }>()

  return json({ ok: true, rank: (ahead?.n ?? 0) + 1, nickname, timeMs: v.timeMs, total: v.total, top: await topRows(db, id) })
}

export const onRequest = () => fail('postOnly', 405)
