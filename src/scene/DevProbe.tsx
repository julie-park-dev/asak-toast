import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { Raycaster, Vector2, Vector3 } from 'three'
import { hitTargets, pointer } from './pointer'
import { view } from './view'
import { layoutFor, SLOTS, SURFACE_Y } from './layout3d'
import { game } from '../game/store'
import { app } from '../ui/app'
import { soundDebug } from '../audio/settings'

/**
 * `?dev` only: lets scripts/playthrough.mjs find things on screen, so it can drive the game with
 * real touch / mouse input (the same path a player uses) instead of dispatching actions.
 */
export function DevProbe() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const three = useThree((s) => ({ scene: s.scene, gl: s.gl }))
  useLayoutEffect(() => {
    const v = new Vector3()
    const w = window as unknown as Record<string, unknown>
    w.__project = (x: number, y: number, z: number) => {
      v.set(x, y, z).project(camera)
      return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height]
    }
    const rc = new Raycaster()
    w.__hits = (sx: number, sy: number) => {
      rc.setFromCamera(new Vector2((sx / size.width) * 2 - 1, -(sy / size.height) * 2 + 1), camera)
      return rc.intersectObjects([...hitTargets], false).map((h) => ({ ...h.object.userData.zone, d: +h.distance.toFixed(3) }))
    }
    w.__game = game
    w.__app = app
    w.__sound = soundDebug
    w.__pointer = pointer
    w.__view = view
    w.__three = three
    w.__layout = { ...layoutFor(size.width / size.height < 0.8), slots: SLOTS, surfaceY: SURFACE_Y }
  }, [camera, size])
  return null
}
