/**
 * The shift's fixed order list and its customers (data), and the pure functions that decide what kind
 * of line a character says in a situation. The lines themselves are in src/i18n (`lines` in ko.ts and
 * en.ts). Randomness comes in as `rnd` (Math.random in the app, a fixed sequence in tests).
 *
 * Characters: an original set made by the project owner. Shown in the HTML UI only.
 */
import type { OrderResult } from './state'
import type { Reason } from './text'

export type CustomerId = 'strawberryRabbit' | 'peachHamster' | 'blueberryPuppy' | 'lemonChick' | 'orangeFox'
export type CharacterId = CustomerId | 'cheeseCat'

export interface Character {
  id: CharacterId
  /** Base of the image files in public/characters/: `${file}_idle.webp`, `${file}_blink.webp`. */
  file: string
}

export const CHARACTERS: Record<CharacterId, Character> = {
  cheeseCat: { id: 'cheeseCat', file: 'cheese_cat' },
  strawberryRabbit: { id: 'strawberryRabbit', file: 'strawberry_rabbit' },
  peachHamster: { id: 'peachHamster', file: 'peach_hamster' },
  blueberryPuppy: { id: 'blueberryPuppy', file: 'blueberry_puppy' },
  lemonChick: { id: 'lemonChick', file: 'lemon_chick' },
  orangeFox: { id: 'orangeFox', file: 'orange_fox' },
}

/**
 * One shift, the same for every player (so scores can be ranked): easiest first.
 * Change the shift by editing this list.
 */
export const SHIFT_ORDERS: { recipeId: string; customer: CustomerId }[] = [
  { recipeId: 'ham-cheese-classic', customer: 'strawberryRabbit' },
  { recipeId: 'fried-egg-morning', customer: 'peachHamster' },
  { recipeId: 'bacon-double', customer: 'blueberryPuppy' },
  { recipeId: 'ham-cheese-classic', customer: 'lemonChick' },
  { recipeId: 'bacon-double', customer: 'orangeFox' },
]

/** The customer of the order at `index` in the fixed shift (null past the end). */
export const customerAt = (index: number): CustomerId | null => SHIFT_ORDERS[index]?.customer ?? null

/**
 * A line somebody says, without the words: which list, and `r` (0..1) for the place in it. The view
 * keeps this and looks the words up (lineText in src/i18n/text.ts), so a line that is on screen
 * changes with the language too.
 */
export type Line = { r: number } & (
  | { group: 'order'; recipeId: string }
  | { group: 'score'; key: Band }
  | { group: 'mistake'; key: Mistake }
  | { group: 'timeout' }
  | { group: 'boss'; key: BossSituation }
)

// ------------------------------------------------------------------ customers

export const orderLine = (recipeId: string, rnd: () => number): Line => ({ group: 'order', recipeId, r: rnd() })

export type Band = 'great' | 'good' | 'meh' | 'bad'
export const band = (score: number): Band => (score >= 90 ? 'great' : score >= 70 ? 'good' : score >= 50 ? 'meh' : 'bad')

/** How the customer takes it: happy jumps, ok nods, sad bows its head. */
export type Mood = 'happy' | 'ok' | 'sad'
const MOOD: Record<Band, Mood> = { great: 'happy', good: 'ok', meh: 'sad', bad: 'sad' }

/** The specific things a customer comments on. */
export type Mistake = 'eggBurnt' | 'eggShape' | 'burnt' | 'raw' | 'layers' | 'slow'

/** What the biggest deduction was about, if a customer has something to say about it. */
export function mistakeOf(reason: Reason): Mistake | null {
  switch (reason.id) {
    case 'layersMissing':
    case 'layersWrong':
      return 'layers'
    case 'slow':
      return 'slow'
    case 'cooking': {
      const d = reason.detail
      if (d.kind === 'missing') return null
      if (d.kind === 'egg') return d.state === 'over' || d.state === 'burnt' ? 'eggBurnt' : d.shape !== 'square' ? 'eggShape' : null
      const grades = d.kind === 'sided' ? [d.front, d.back] : [d.grade]
      if (grades.some((g) => g === 'over' || g === 'burnt')) return 'burnt'
      return grades.some((g) => g === 'raw' || g === 'under') ? 'raw' : null
    }
    default:
      return null
  }
}

export function reaction(r: Pick<OrderResult, 'total' | 'reason' | 'timedOut'>, rnd: () => number): { line: Line; mood: Mood } {
  if (r.timedOut) return { line: { group: 'timeout', r: rnd() }, mood: 'sad' }
  const b = band(r.total)
  // a specific mistake gets a specific line, unless the order was great
  const mistake = b === 'great' ? null : mistakeOf(r.reason)
  const line: Line = mistake ? { group: 'mistake', key: mistake, r: rnd() } : { group: 'score', key: b, r: rnd() }
  return { line, mood: MOOD[b] }
}

// ------------------------------------------------------------------ the boss (end of shift)

export type BossSituation = 'high' | 'mid' | 'low' | 'manyTrashed' | 'eggShape' | 'timeUp'

/** How many thrown-away ingredients count as "a lot" for the boss. */
export const MANY_TRASHED = 4

/**
 * The boss's situation for the end card: what stood out most.
 * Time running out first, then a lot of waste, then the egg's shape; otherwise the score band
 * (average per order ≥ 85 high, ≥ 60 mid, else low).
 */
export function bossSituation(results: readonly Pick<OrderResult, 'total' | 'timedOut' | 'result'>[], trashed: number): BossSituation {
  if (results.some((r) => r.timedOut)) return 'timeUp'
  if (trashed >= MANY_TRASHED) return 'manyTrashed'
  const eggShapeLost = results.some((r) => r.result?.cooking.some((c) => c.detail.kind === 'egg' && c.detail.shape !== 'square'))
  const avg = results.length ? results.reduce((a, r) => a + r.total, 0) / results.length : 0
  if (eggShapeLost && avg >= 60) return 'eggShape'
  return avg >= 85 ? 'high' : avg >= 60 ? 'mid' : 'low'
}

export const bossLine = (results: Parameters<typeof bossSituation>[0], trashed: number, rnd: () => number): Line => ({
  group: 'boss',
  key: bossSituation(results, trashed),
  r: rnd(),
})
