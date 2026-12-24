/**
 * View-only interaction state shared by the 3D components (not game state):
 * where the held item hovers, which egg is being stirred, and squash pulses.
 */
import { Object3D, Vector3 } from 'three'

export const pointer = {
  /** World point the held item follows. */
  ghost: new Vector3(0, 1.4, 0.4),
  /** Is a pointer over the canvas (or a drag in progress)? */
  active: false,
  /** uid of the egg currently being stirred, and the spatula position. */
  stirring: null as number | null,
  spatula: new Vector3(),
  /** uid → 0..1 squash pulse from the latest stir, decays in the view. */
  pokes: new Map<number, number>(),
  /** Has the player picked something off the griddle yet? (hides the first-time "tap to move" callout) */
  pickedFromGriddle: false,
  /** The gesture in progress (mirrored for dev inspection: scripts read it through `window.__pointer`). */
  gesture: null as null | { mode: string; id: number },
  /** The camera is moving to another view: taps and drags are ignored meanwhile. */
  locked: false,
}

export type Zone =
  | { zone: 'source'; ingredient: import('../game/ingredients').IngredientId }
  | { zone: 'griddle' }
  | { zone: 'board' }
  | { zone: 'trash' }
  | { zone: 'item'; uid: number }

/** Hit meshes register here; the pointer controller raycasts only against these. */
export const hitTargets = new Set<Object3D>()

export function registerHit(zone: Zone) {
  let current: Object3D | null = null
  return (o: Object3D | null) => {
    if (current) hitTargets.delete(current)
    current = o
    if (o) {
      o.userData.zone = zone
      hitTargets.add(o)
    }
  }
}
