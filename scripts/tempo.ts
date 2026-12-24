// One shift played by a steady human-like player on the real reducer, at 1× speed, to time the
// cooking tempo. Prints each order's time and score and the whole shift's time.
//   npx tsx scripts/tempo.ts
// The player: puts the order's griddle items on first (longest-cooking first), then builds the stack
// bottom-up, waiting for each cooked layer to be ready; flips meat when the down side is golden, rubs
// the egg square once it curdles. It does not prep the next order ahead. Each action costs time:
import { INGREDIENTS } from '../src/game/ingredients'
import { DONENESS, eggPhase, squareness, EGG } from '../src/game/cooking'
import { createInitialState, isReady, reduce, type Action, type GameState, type GriddleItem } from '../src/game/state'
import { getRecipe } from '../src/game/recipes'
import { RANKING } from '../src/game/ranking'
import { SHIFT } from '../src/game/state'
import { ko } from '../src/i18n/ko'
import { reasonText } from '../src/i18n/text'

export const COST = {
  /** take from a bin / the griddle and put it somewhere: two taps and aiming */
  move: 1.0,
  flip: 0.5,
  /** seeing that something is ready */
  react: 0.5,
  /** rub the egg square */
  rub: 2.5,
  packServe: 1.5,
}
const DT = 0.05

export function playShift() {
  let s: GameState = createInitialState()
  const go = (a: Action) => (s = reduce(s, a))
  const spend = (sec: number, during?: (frac: number) => void) => {
    for (let t = 0; t < sec - 1e-9; t += DT) {
      during?.(t / sec)
      go({ type: 'tick', dt: DT })
    }
  }
  const chores = () => {
    for (const it of s.griddle) {
      if (it.kind === 'egg' && eggPhase(it.doneness) === 'curd' && squareness(it.shape) < EGG.squareFull && it.setting === null) {
        let k = 0
        spend(COST.rub, () => {
          const e = s.griddle.find((x) => x.uid === it.uid)
          if (!e) return
          const a = (k++ / 6) * Math.PI * 2
          go({ type: 'stir', uid: it.uid, x: Math.cos(a) * 0.12, z: Math.sin(a) * 0.12, length: (0.7 * DT) })
        })
        return true
      }
      if (it.kind === 'sided' && it.flips === 0 && it.sides[1 - it.up] >= DONENESS.perfect + 0.05) {
        spend(COST.flip)
        go({ type: 'flip', uid: it.uid })
        return true
      }
    }
    return false
  }
  while (s.phase !== 'over') {
    const recipe = getRecipe(s.recipeId)
    const cooked = recipe.layers.filter((l) => INGREDIENTS[l].cook)
    cooked.sort((a, b) => INGREDIENTS[a].cookRate - INGREDIENTS[b].cookRate) // slowest first
    for (const ing of cooked) {
      spend(COST.move)
      go({ type: 'pickSource', ingredient: ing })
      go({ type: 'dropOnGriddle' })
    }
    for (let i = 0; i < recipe.layers.length; i++) {
      const ing = recipe.layers[i]
      if (!INGREDIENTS[ing].cook) {
        while (chores());
        spend(COST.move)
        go({ type: 'pickSource', ingredient: ing })
        go({ type: 'dropOnStack' })
        continue
      }
      let it: GriddleItem | undefined
      for (let guard = 0; guard < 4000; guard++) {
        while (chores());
        it = s.griddle.find((x) => x.ingredient === ing && isReady(x))
        if (it) break
        spend(DT * 2)
      }
      spend(COST.react + COST.move)
      go({ type: 'pickGriddle', uid: it!.uid })
      go({ type: 'dropOnStack' })
    }
    spend(COST.packServe)
    go({ type: 'pack' })
    go({ type: 'serve' })
  }
  return s
}

if (process.argv[1]?.endsWith('tempo.ts')) {
  const s = playShift()
  const t = (x: number) => x.toFixed(1)
  console.log('rates (doneness/s):', Object.fromEntries(Object.values(INGREDIENTS).filter((i) => i.cook).map((i) => [i.id, +i.cookRate.toFixed(4)])))
  console.log('time to golden / perfect (s): bread', t(DONENESS.perfect / INGREDIENTS.bread.cookRate),
    '· ham face', t(DONENESS.perfect / INGREDIENTS.ham.cookRate), '· bacon face', t(DONENESS.perfect / INGREDIENTS.bacon.cookRate),
    '· hash brown face', t(DONENESS.perfect / INGREDIENTS.hashbrown.cookRate), '· fried egg', t(DONENESS.perfect / INGREDIENTS.friedEgg.cookRate),
    '· egg liquid→curd', t(EGG.liquidUntil / INGREDIENTS.egg.cookRate))
  for (const r of s.results) {
    const rec = getRecipe(r.recipeId)
    console.log(`order ${r.index + 1} ${ko.recipes[rec.id]}: ${t(r.time)} s (par ${rec.parTime}, zero ${rec.timeLimit}) score ${r.total} — ${reasonText(ko, r.reason)}`)
  }
  console.log(`shift: ${t(s.elapsed)} s (limit ${SHIFT.timeLimit}, ranking minTime ${RANKING.minTime}) total ${s.results.reduce((a, r) => a + r.total, 0)}`)
}
