/**
 * Scoring of one order. Pure functions over the recipe and the finished stack.
 *
 *   order   40  — layers in the right place (position by position)
 *   cooking 45  — split evenly over the recipe's cooked layers (toast, egg, ham / bacon / hash brown, fried egg)
 *   time    15  — full up to the recipe's parTime, linear down to 0 at its timeLimit (counted from when the order came up)
 */
import { INGREDIENTS, type IngredientId } from './ingredients'
import { eggState, GRADE_SCORE, grade, shapeGrade, shapeScore } from './cooking'
import type { Recipe } from './recipes'
import type { Layer } from './state'
import type { CookDetail, LayerPlace, Reason } from './text'

export const WEIGHTS = { order: 40, cooking: 45, time: 15 } as const

export interface OrderRow {
  index: number
  expected: IngredientId | null
  got: IngredientId | null
  ok: boolean
}

export interface CookRow {
  ingredient: IngredientId
  /** Which occurrence in the recipe (e.g. bottom / top bread). */
  place: LayerPlace
  detail: CookDetail
  /** 0..1 */
  score: number
  missing: boolean
}

export interface Result {
  order: OrderRow[]
  orderScore: number
  cooking: CookRow[]
  cookingScore: number
  time: number
  timeScore: number
  total: number
}

const isCooked = (id: IngredientId) => INGREDIENTS[id].cook !== null

function cookRow(layer: Layer | undefined, ingredient: IngredientId, place: LayerPlace): CookRow {
  const row = (detail: CookDetail, score: number): CookRow => ({ ingredient, place, detail, score, missing: detail.kind === 'missing' })
  if (!layer || layer.ingredient !== ingredient) return row({ kind: 'missing' }, 0)
  if (layer.ingredient === 'bread' || layer.ingredient === 'friedEgg') {
    const g = grade(layer.doneness)
    return row({ kind: layer.ingredient === 'bread' ? 'toast' : 'fried', grade: g }, GRADE_SCORE[g])
  }
  if ('sides' in layer) {
    const [front, back] = [grade(layer.sides[0]), grade(layer.sides[1])]
    return row({ kind: 'sided', front, back }, (GRADE_SCORE[front] + GRADE_SCORE[back]) / 2)
  }
  if (layer.ingredient === 'egg') {
    const score = (GRADE_SCORE[grade(layer.doneness)] + shapeScore(layer.shape)) / 2
    return row({ kind: 'egg', state: eggState(layer.doneness), shape: shapeGrade(layer.shape) }, score)
  }
  return row({ kind: 'missing' }, 0)
}

export function judge(recipe: Recipe, stack: Layer[], time: number): Result {
  // --- order: compare position by position; extra or missing layers count as wrong.
  const n = Math.max(recipe.layers.length, stack.length)
  const order: OrderRow[] = []
  for (let i = 0; i < n; i++) {
    const expected = recipe.layers[i] ?? null
    const got = stack[i]?.ingredient ?? null
    order.push({ index: i, expected, got, ok: expected !== null && expected === got })
  }
  const orderScore = (WEIGHTS.order * order.filter((r) => r.ok).length) / n

  // --- cooking: for each cooked layer the recipe expects, take the matching layer the player stacked
  // (k-th bread in the recipe ↔ k-th bread in the stack), wherever it ended up.
  const cooking: CookRow[] = []
  const seen: Partial<Record<IngredientId, number>> = {}
  const cookedInRecipe = recipe.layers.filter(isCooked)
  const totalOf = (id: IngredientId) => cookedInRecipe.filter((x) => x === id).length
  for (const id of cookedInRecipe) {
    const k = seen[id] ?? 0
    seen[id] = k + 1
    const layer = stack.filter((l) => l.ingredient === id)[k]
    const place = totalOf(id) === 1 ? null : k === 0 ? 'bottom' : k === totalOf(id) - 1 ? 'top' : k + 1
    cooking.push(cookRow(layer, id, place))
  }
  const cookingScore = cooking.length ? (WEIGHTS.cooking * cooking.reduce((a, r) => a + r.score, 0)) / cooking.length : WEIGHTS.cooking

  // --- time
  const t = Math.max(0, time)
  const timeFrac = t <= recipe.parTime ? 1 : Math.max(0, 1 - (t - recipe.parTime) / (recipe.timeLimit - recipe.parTime))
  const timeScore = WEIGHTS.time * timeFrac

  const total = Math.round(orderScore + cookingScore + timeScore)

  return {
    order,
    orderScore: Math.round(orderScore),
    cooking,
    cookingScore: Math.round(cookingScore),
    time: t,
    timeScore: Math.round(timeScore),
    total,
  }
}

/**
 * The one line under an order's score: where it lost the most points.
 * Order mistakes, each cooked layer and time are compared by the points they cost.
 */
export function mainDeduction(r: Result, recipe: Recipe): Reason {
  const orderWrong = r.order.filter((o) => !o.ok).length
  const candidates: { loss: number; reason: Reason }[] = []
  if (orderWrong) {
    const missing = r.order.filter((o) => o.got === null).length
    candidates.push({
      loss: (WEIGHTS.order * orderWrong) / r.order.length,
      reason: missing === orderWrong ? { id: 'layersMissing', count: missing } : { id: 'layersWrong', count: orderWrong },
    })
  }
  const per = r.cooking.length ? WEIGHTS.cooking / r.cooking.length : 0
  for (const c of r.cooking) {
    if (c.score < 1)
      candidates.push({ loss: per * (1 - c.score), reason: { id: 'cooking', ingredient: c.ingredient, place: c.place, detail: c.detail } })
  }
  if (r.timeScore < WEIGHTS.time) {
    candidates.push({ loss: WEIGHTS.time - r.timeScore, reason: { id: 'slow', seconds: Math.round(r.time - recipe.parTime) } })
  }
  if (!candidates.length) return { id: 'none' }
  candidates.sort((a, b) => b.loss - a.loss)
  return candidates[0].reason
}
