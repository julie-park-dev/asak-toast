import { useLayoutEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { ExtrudeGeometry, Mesh, MeshStandardMaterial, Object3D, Shape, ShapeGeometry } from 'three'
import { browningRoughness, crumbColor, crustColor } from './browning'

// meshopt-compressed GLBs built by `npm run assets` (drei's useGLTF decodes meshopt by default).
const KITCHEN_URL = '/models/kitchen.glb'
const FOOD_URL = '/models/food.glb'

export type KitchenModel =
  | 'kitchencounter_straight_A_backsplash'
  | 'wall'
  | 'wall_orderwindow'
  | 'crate'
  | 'bowl'
  | 'food_ingredient_cheese_slice'
  | 'mustard'
  | 'jar_A_small'
  | 'cuttingboard'
export type FoodModel = 'egg'

type PropsOf = Omit<ThreeElements['primitive'], 'object'>

function useModel(url: string, name: string, castShadow = false): Object3D {
  const { scene } = useGLTF(url, false) // meshopt only: skip the Draco decoder
  return useMemo(() => {
    const src = scene.getObjectByName(name)
    if (!src) throw new Error(`model "${name}" not found in ${url}`)
    const copy = src.clone(true)
    copy.position.set(0, 0, 0)
    copy.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = castShadow
    })
    return copy
  }, [scene, name, url, castShadow])
}

export function Kitchen({ name, shadow = false, ...props }: { name: KitchenModel; shadow?: boolean } & PropsOf) {
  const object = useModel(KITCHEN_URL, name, shadow)
  return <primitive object={object} {...props} />
}

/** `shadow`: the item casts into the griddle's one-off baked shadow map (see Scene). */
export function Food({ name, shadow = false, ...props }: { name: FoodModel; shadow?: boolean } & PropsOf) {
  const object = useModel(FOOD_URL, name, shadow)
  return <primitive object={object} {...props} />
}

/** Square sandwich bread slice (m): side incl. crust, thickness, corner radius, crust band width on the faces. */
export const BREAD = { side: 0.36, thickness: 0.066, corner: 0.04, crust: 0.012 }

function roundedRect(size: number, r: number) {
  const h = size / 2
  const s = new Shape()
  s.moveTo(-h + r, -h)
  s.lineTo(h - r, -h)
  s.quadraticCurveTo(h, -h, h, -h + r)
  s.lineTo(h, h - r)
  s.quadraticCurveTo(h, h, h - r, h)
  s.lineTo(-h + r, h)
  s.quadraticCurveTo(-h, h, -h, h - r)
  s.lineTo(-h, -h + r)
  s.quadraticCurveTo(-h, -h, -h + r, -h)
  return s
}

/** Built once, shared by every slice: the crust body (rounded box) and the crumb faces (top, bottom). */
let breadGeo: { body: ExtrudeGeometry; top: ShapeGeometry; bottom: ShapeGeometry } | null = null
function breadGeometry() {
  if (breadGeo) return breadGeo
  const { side, thickness, corner, crust } = BREAD
  const bevel = 0.006
  const body = new ExtrudeGeometry(roundedRect(side - 2 * bevel, corner - bevel), {
    depth: thickness - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  })
  body.rotateX(-Math.PI / 2) // extrude along +y
  body.translate(0, bevel, 0) // bottom face at y = 0
  const face = () => new ShapeGeometry(roundedRect(side - 2 * crust, corner - crust * 0.8), 5)
  const top = face()
  top.rotateX(-Math.PI / 2)
  top.translate(0, thickness + 0.0006, 0)
  const bottom = face()
  bottom.rotateX(Math.PI / 2)
  bottom.translate(0, -0.0006, 0)
  breadGeo = { body, top, bottom }
  return breadGeo
}

/**
 * Square sandwich bread slice made in code: a rounded crust box with crumb faces on top and below
 * (a thin crust band shows around them). Crumb and crust each follow their own browning ramp,
 * raw → golden → burnt. Origin: centre of the bottom face.
 * `browning` is a number, or a getter read every frame (live cooking without React re-renders).
 */
export function Toast({ browning, cast = true, ...props }: { browning: number | (() => number); cast?: boolean } & ThreeElements['group']) {
  const geo = breadGeometry()
  const crumb = useMemo(() => new MeshStandardMaterial({ roughness: 0.8 }), [])
  const crust = useMemo(() => new MeshStandardMaterial({ roughness: 0.75 }), [])
  useLayoutEffect(
    () => () => {
      crumb.dispose()
      crust.dispose()
    },
    [crumb, crust],
  )
  const apply = (v: number) => {
    crumbColor(v, crumb.color)
    crustColor(v, crust.color)
    crumb.roughness = browningRoughness(v) + 0.05
    crust.roughness = browningRoughness(v)
  }
  useLayoutEffect(() => {
    if (typeof browning === 'number') apply(browning)
  })
  useFrame(() => {
    if (typeof browning === 'function') apply(browning())
  })
  return (
    <group {...props}>
      <mesh geometry={geo.body} material={crust} castShadow={cast} />
      <mesh geometry={geo.top} material={crumb} />
      <mesh geometry={geo.bottom} material={crumb} />
    </group>
  )
}

useGLTF.preload(KITCHEN_URL, false)
useGLTF.preload(FOOD_URL, false)
