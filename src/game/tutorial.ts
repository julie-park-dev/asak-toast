/**
 * The first-order walkthrough (first shift only, skippable): a short list of steps; which one is
 * showing (`tutorial.steps` in src/i18n) follows from the game state, so it never gets out of step with what the player did.
 */
import type { GameState } from './state'

/**
 * Current step (0-based), or null when the walkthrough is over: past the first order, or the
 * step list is done. Steps already done (in any order) are skipped.
 */
export function tutorialStep(s: GameState): number | null {
  if (s.current > 0 || s.results.length > 0 || s.phase === 'over') return null
  const on = (id: string) => s.griddle.some((g) => g.ingredient === id) || s.stack.some((l) => l.ingredient === id)
  const egg = s.griddle.find((g) => g.kind === 'egg')
  const eggDone = s.stack.some((l) => l.ingredient === 'egg') || (egg?.kind === 'egg' && (egg.setting !== null || egg.doneness >= 0.5))
  const hamFlipped = s.stack.some((l) => l.ingredient === 'ham') || s.griddle.some((g) => g.kind === 'sided' && g.ingredient === 'ham' && g.flips > 0)
  const done = [on('bread'), on('egg'), eggDone, hamFlipped, s.stack.length > 0, false]
  const i = done.findIndex((d) => !d)
  return i === -1 ? null : i
}
