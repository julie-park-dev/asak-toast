import type { IngredientId } from './ingredients'

/**
 * Menu = data. A recipe is the stack order from the bottom slice to the top slice.
 * Add a menu by appending to RECIPES, and its name to `recipes` in src/i18n/ko.ts and en.ts (cook rules live in ingredients / cooking).
 */
export interface Recipe {
  id: string
  /** Bottom → top. */
  layers: IngredientId[]
  /**
   * Seconds from when the order comes up: full time score up to `parTime`, 0 at `timeLimit`.
   * The next order's things can already be cooking, so these are per order, not from a cold griddle.
   */
  parTime: number
  timeLimit: number
}

export const RECIPES: Recipe[] = [
  {
    id: 'ham-cheese-classic',
    // Toasted bread, sweet sauce, egg, corn, cheese, ham, cabbage, then the sauced top slice.
    layers: ['bread', 'sauce', 'egg', 'corn', 'cheese', 'ham', 'cabbage', 'sauce', 'bread'],
    parTime: 35,
    timeLimit: 80,
  },
  {
    id: 'fried-egg-morning',
    layers: ['bread', 'sauce', 'friedEgg', 'hashbrown', 'cabbage', 'sauce', 'bread'],
    parTime: 35,
    timeLimit: 75,
  },
  {
    id: 'bacon-double',
    // "계란+콘": the beaten egg and then the corn as two layers, the same way the classic stacks them.
    layers: ['bread', 'sauce', 'egg', 'corn', 'cheese', 'bacon', 'cabbage', 'sauce', 'bread'],
    parTime: 40,
    timeLimit: 85,
  },
]

export function getRecipe(id: string): Recipe {
  const r = RECIPES.find((x) => x.id === id)
  if (!r) throw new Error(`unknown recipe ${id}`)
  return r
}
