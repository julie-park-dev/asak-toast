/**
 * One assembled layer (a snapshot of how it was cooked) and its height in the stack.
 * Also the "held" preview of an ingredient picked from a source.
 */
import type { ThreeElements } from '@react-three/fiber'
import type { IngredientId } from '../../game/ingredients'
import { rawLayer as stateRawLayer, type Layer } from '../../game/state'
import { BREAD, Kitchen, Toast } from '../Models'
import { BACON, BaconStrips, CabbagePile, CornPile, EGG_SIZE, EggPatty, FRIED, FriedEgg, HAM, HamSlice, HASH, Hashbrown, SauceSwirl } from './FoodModels'

type GroupProps = ThreeElements['group']

const BREAD_H = BREAD.thickness

/** Vertical space each layer takes in the stack (m). */
export const LAYER_HEIGHT: Record<IngredientId, number> = {
  bread: BREAD_H,
  sauce: 0.006,
  egg: EGG_SIZE.thickness * 0.9,
  corn: 0.016,
  cheese: 0.008,
  ham: HAM.thickness,
  bacon: BACON.thickness + 0.008,
  hashbrown: HASH.thickness,
  friedEgg: FRIED.thickness + 0.012,
  cabbage: 0.022,
}

const SNAP_SHAPE: readonly number[] = new Array(16).fill(0)

export function LayerModel({ layer, ...props }: { layer: Layer } & GroupProps) {
  switch (layer.ingredient) {
    case 'bread':
      return <Toast browning={layer.doneness} {...props} />
    case 'ham': {
      const sides = layer.sides
      return <HamSlice sides={() => sides} {...props} />
    }
    case 'bacon': {
      const sides = layer.sides
      return <BaconStrips sides={() => sides} rotation-y={0.25} scale={[1.05, 1, 1.05]} {...props} />
    }
    case 'hashbrown': {
      const sides = layer.sides
      return <Hashbrown sides={() => sides} {...props} />
    }
    case 'friedEgg': {
      const v = layer.doneness
      return <FriedEgg doneness={() => v} {...props} />
    }
    case 'egg': {
      const view = { doneness: layer.doneness, shape: layer.shape ?? SNAP_SHAPE }
      return <EggPatty view={() => view} scale={[0.95, 0.8, 0.95]} {...props} />
    }
    case 'sauce':
      return <SauceSwirl {...props} />
    case 'corn':
      return <CornPile radius={0.13} count={40} {...props} />
    case 'cabbage':
      return <CabbagePile radius={0.15} count={60} {...props} />
    case 'cheese':
      // KayKit cheese slice: 0.82 wide, flat top at +0.018 with corners drooping below (drapes over the layer under it).
      return <Kitchen {...props} name="food_ingredient_cheese_slice" shadow scale={[0.4, 0.5, 0.4]} />
  }
}

/** Raw ingredient as it looks in the hand (picked from its source). */
export function rawLayer(ingredient: IngredientId): Layer {
  const l = stateRawLayer(ingredient)
  return l.ingredient === 'egg' ? { ...l, shape: SNAP_SHAPE as number[] } : l
}
