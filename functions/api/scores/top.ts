/** GET /api/scores/top — ranks 1–10: { ok: true, top: RankRow[] }. */
import { ensureSchema, fail, json, topRows, type Context } from '../../_lib/server'

export async function onRequestGet({ env }: Context): Promise<Response> {
  if (!env.DB) return fail('notReady', 503)
  await ensureSchema(env.DB)
  return json({ ok: true, top: await topRows(env.DB) })
}
