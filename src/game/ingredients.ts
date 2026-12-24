/**
 * Ingredient catalogue. Pure data: no three.js / React here. Names are in src/i18n (ko.ts, en.ts).
 * Cooking values are "doneness" in 0..1 (0 raw, ~0.5 ideal, 1 charcoal).
 */
export type IngredientId =
  | 'bread'
  | 'sauce'
  | 'egg'
  | 'friedEgg'
  | 'corn'
  | 'cheese'
  | 'ham'
  | 'bacon'
  | 'hashbrown'
  | 'cabbage'

/**
 * How an ingredient is cooked on the griddle (null: goes straight onto the stack).
 *  toast  one doneness, no flipping
 *  sided  two faces cooked separately; tap flips (ham, bacon, hash brown)
 *  egg    beaten egg: poured, shaped square by rubbing, then sets
 *  fried  a cracked egg: the white cooks through without flipping
 */
export type CookKind = 'toast' | 'sided' | 'egg' | 'fried' | null

export interface IngredientDef {
  id: IngredientId
  cook: CookKind
  /** Doneness gained per second on the griddle at 1x speed (sided: the face that faces down). */
  cookRate: number
  /** Can it go onto the assembly stack straight from its source (without the griddle)? */
  stackRaw: boolean
}

export const INGREDIENTS: Record<IngredientId, IngredientDef> = {
  bread: { id: 'bread', cook: 'toast', cookRate: 1 / 27, stackRaw: true },
  sauce: { id: 'sauce', cook: null, cookRate: 0, stackRaw: true },
  egg: { id: 'egg', cook: 'egg', cookRate: 1 / 27.3, stackRaw: false },
  friedEgg: { id: 'friedEgg', cook: 'fried', cookRate: 1 / 25, stackRaw: false },
  corn: { id: 'corn', cook: null, cookRate: 0, stackRaw: true },
  cheese: { id: 'cheese', cook: null, cookRate: 0, stackRaw: true },
  ham: { id: 'ham', cook: 'sided', cookRate: 1 / 18, stackRaw: true },
  bacon: { id: 'bacon', cook: 'sided', cookRate: 1 / 15.6, stackRaw: true },
  hashbrown: { id: 'hashbrown', cook: 'sided', cookRate: 1 / 19.2, stackRaw: true },
  cabbage: { id: 'cabbage', cook: null, cookRate: 0, stackRaw: true },
}

export const INGREDIENT_IDS = Object.keys(INGREDIENTS) as IngredientId[]

/** Ingredients cooked on two faces (tap to flip). */
export type SidedId = 'ham' | 'bacon' | 'hashbrown'
export const isSided = (id: IngredientId): id is SidedId => INGREDIENTS[id].cook === 'sided'
