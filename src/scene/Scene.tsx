import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { Griddle, GRIDDLE } from './Griddle'
import { Kitchen } from './Models'
import { PALETTE } from './palette'
import { COUNTER_TOP, CounterDressing } from './Counter'
import { actionBarFraction, orderUiFraction, portraitAmount } from '../layout'

import { GRIDDLE_Z, layoutFor, SURFACE_Y, type Layout } from './layout3d'
import { GriddleItems } from './GriddleItems'
import { Assembly, GameClock } from './Assembly'
import { DropHints, HeldGhost, ShadowInvalidator, Sources } from './Sources'
import { Interaction } from './Interaction'
import { Trash } from './Trash'
import { pointer, registerHit } from './pointer'
import { CLEAN_SHOT } from '../shot'
import { view, VIEW_EASE, type ViewId } from './view'

// Landscape: the same angle as the look test, moved 0.15 m toward the player so the board fits.
const EYE = new Vector3(0, 2.1, 1.75)
const TARGET = new Vector3(0, COUNTER_TOP, GRIDDLE_Z - 0.25)
const H_FOV = MathUtils.degToRad(74) // horizontal field of view on landscape screens
const MAX_V_FOV = MathUtils.degToRad(62) // beyond this, portrait screens look fish-eyed
/** Portrait: half-width (m) kept in frame: the griddle + the source rows + a small margin. */
const PORTRAIT_HALF_WIDTH = 0.94
/** Portrait: centre of the griddle + two source rows (z -0.65 … 0.98). */
const PORTRAIT_TARGET = new Vector3(0, COUNTER_TOP, 0.15)
const PORTRAIT_ELEVATION = MathUtils.degToRad(66)

interface Pose {
  position: Vector3
  target: Vector3
  /** setViewOffset y shift in pixels (0: none). */
  offsetY: number
}

/**
 * The default view: fixed first-person camera looking down at the griddle.
 * Landscape: constant horizontal fov. Portrait: the work area is fitted to the screen width, the view
 * turns more top-down, and the bands for the order ticket (top) and the action bar (bottom) are kept
 * free: the projection centre is moved to the middle of the free area with setViewOffset.
 */
function topPose(aspect: number, height: number, dist: number, elevation: number, target: Vector3): Pose {
  const top = orderUiFraction(aspect)
  const bottom = actionBarFraction(aspect)
  const dir = new Vector3(0, Math.sin(elevation), Math.cos(elevation))
  return { position: target.clone().addScaledVector(dir, dist), target: target.clone(), offsetY: (-(top - bottom) * height) / 2 }
}

/** Screen bands kept free for the HTML overlay, as fractions of the height (top: ticket, bottom: buttons). */
function bands(aspect: number) {
  const p = portraitAmount(aspect)
  // landscape: the ticket covers the top ~17%; the hint + buttons sit bottom right (~13%)
  return { top: MathUtils.lerp(0.18, orderUiFraction(aspect) + 0.02, p), bottom: MathUtils.lerp(0.12, actionBarFraction(aspect) + 0.02, p) }
}

/**
 * Fit a view looking along `dir` (from the target toward the eye) so that every point lands inside
 * the screen minus the overlay bands, as large as possible: binary search on the distance, then move
 * the target so the points are centred in the free area. A few rounds converge.
 */
function fitPose(dir: Vector3, points: Vector3[], fovDeg: number, aspect: number, b: { top: number; bottom: number }): Pose {
  const cam = new PerspectiveCamera(fovDeg, aspect, 0.05, 40)
  const target = points.reduce((a, p) => a.add(p), new Vector3()).divideScalar(points.length)
  const margin = 0.04
  const yLo = -1 + 2 * b.bottom + margin
  const yHi = 1 - 2 * b.top - margin
  const v = new Vector3()
  const place = (d: number) => {
    cam.position.copy(target).addScaledVector(dir, d)
    cam.lookAt(target)
    cam.updateMatrixWorld()
  }
  const bbox = () => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of points) {
      v.copy(p).project(cam)
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y)
    }
    return { x0, x1, y0, y1 }
  }
  let d = 2
  for (let round = 0; round < 6; round++) {
    let lo = 0.4
    let hi = 12
    for (let k = 0; k < 28; k++) {
      const mid = (lo + hi) / 2
      place(mid)
      const q = bbox()
      if (q.x0 >= -1 + margin && q.x1 <= 1 - margin && q.y0 >= yLo && q.y1 <= yHi) hi = mid
      else lo = mid
    }
    d = hi
    place(d)
    const q = bbox()
    const halfH = d * Math.tan(MathUtils.degToRad(fovDeg) / 2)
    const halfW = halfH * aspect
    const right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
    const up = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
    target.addScaledVector(right, ((q.x0 + q.x1) / 2) * halfW)
    target.addScaledVector(up, ((q.y0 + q.y1) / 2 - (yLo + yHi) / 2) * halfH)
  }
  place(d)
  return { position: cam.position.clone(), target, offsetY: 0 }
}

function dirAt(elevationDeg: number) {
  const e = MathUtils.degToRad(elevationDeg)
  return new Vector3(0, Math.sin(e), Math.cos(e))
}

/** Points every "whole kitchen" view must show: the griddle, every bin, the board, the bin. */
function kitchenPoints(layout: Layout) {
  const pts: Vector3[] = []
  const hw = GRIDDLE.width / 2
  const hd = GRIDDLE.depth / 2
  for (const [x, z] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) pts.push(new Vector3(x, SURFACE_Y + 0.02, GRIDDLE_Z + z))
  // gauges float above the back row of items
  pts.push(new Vector3(-0.36, SURFACE_Y + 0.12, GRIDDLE_Z - 0.3), new Vector3(0.36, SURFACE_Y + 0.12, GRIDDLE_Z - 0.3))
  const r = 0.15
  for (const s of layout.sources) {
    const k = s.scale ?? 1
    for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) pts.push(new Vector3(s.x + dx * k, COUNTER_TOP + 0.02, s.z + dz * k))
    pts.push(new Vector3(s.x, COUNTER_TOP + 0.2 * k, s.z))
  }
  const { x, z } = layout.board
  for (const [dx, dz] of [[-0.3, -0.22], [0.3, -0.22], [-0.3, 0.22], [0.3, 0.22]]) pts.push(new Vector3(x + dx, COUNTER_TOP, z + dz))
  pts.push(new Vector3(x, COUNTER_TOP + 0.3, z))
  pts.push(new Vector3(layout.trash.x, COUNTER_TOP + 0.2, layout.trash.z))
  return pts
}

/** ?dev&clean share image: the griddle plus a margin around it. */
function shotPoints() {
  const hw = GRIDDLE.width / 2 + 0.3
  const hd = GRIDDLE.depth / 2 + 0.12
  return [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].map(([x, z]) => new Vector3(x, SURFACE_Y + 0.02, GRIDDLE_Z + z))
}

/** The board close-up: the board, a tall stack on it, and a little of what is around it. */
function boardPoints(layout: Layout) {
  const { x, z } = layout.board
  const pts: Vector3[] = []
  for (const [dx, dz] of [[-0.42, -0.34], [0.42, -0.34], [-0.42, 0.3], [0.42, 0.3]]) pts.push(new Vector3(x + dx, COUNTER_TOP, z + dz))
  pts.push(new Vector3(x - 0.25, COUNTER_TOP + 0.36, z), new Vector3(x + 0.25, COUNTER_TOP + 0.36, z))
  return pts
}

function poseFor(id: ViewId, width: number, height: number, layout: Layout): { pose: Pose; fov: number } {
  const aspect = width / height
  const p = portraitAmount(aspect)
  const vFov = Math.min(2 * Math.atan(Math.tan(H_FOV / 2) / aspect), MAX_V_FOV)
  const fov = MathUtils.radToDeg(vFov)
  if (id === 'top') {
    const target = TARGET.clone().lerp(PORTRAIT_TARGET, p)
    const offset = EYE.clone().sub(TARGET)
    const baseDist = offset.length()
    const elevation = MathUtils.lerp(Math.asin(offset.y / baseDist), PORTRAIT_ELEVATION, p)
    const halfH = Math.atan(Math.tan(vFov / 2) * aspect)
    const fitDist = PORTRAIT_HALF_WIDTH / Math.tan(halfH)
    const dist = p > 0 ? MathUtils.lerp(baseDist, fitDist, p) : baseDist
    return { pose: topPose(aspect, height, dist, elevation, target), fov }
  }
  const b = bands(aspect)
  if (id === 'counter' && CLEAN_SHOT) {
    // share image: no HUD to leave room for; the griddle in the middle, the bins just in at the sides
    return { pose: fitPose(dirAt(30), shotPoints(), fov, aspect, { top: 0.12, bottom: 0.12 }), fov }
  }
  if (id === 'counter') {
    // standing at the counter: a low, front-on look across the griddle (steeper on a narrow screen,
    // where a flat view would stack the rows on top of each other)
    return { pose: fitPose(dirAt(MathUtils.lerp(24, 47, p)), kitchenPoints(layout), fov, aspect, b), fov }
  }
  return { pose: fitPose(dirAt(MathUtils.lerp(52, 62, p)), boardPoints(layout), fov, aspect, b), fov }
}

/**
 * Camera rig: places the camera for the current view preset and screen, and eases between presets
 * in VIEW_EASE seconds (pointer input is locked meanwhile). A resize jumps straight to the new pose.
 */
function CameraRig({ layout }: { layout: Layout }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const { width, height } = useThree((s) => s.size)
  const id = useSyncExternalStore(view.subscribe, view.get)
  const from = useRef<Pose | null>(null)
  const to = useRef<Pose | null>(null)
  const t = useRef(1)
  const lookAt = useMemo(() => new Vector3(), [])

  const apply = (pose: Pose) => {
    camera.position.copy(pose.position)
    camera.lookAt(pose.target)
    if (Math.abs(pose.offsetY) > 0.5) camera.setViewOffset(width, height, 0, pose.offsetY, width, height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  // size change: jump
  useLayoutEffect(() => {
    const { pose, fov } = poseFor(view.get(), width, height, layout)
    camera.fov = fov
    to.current = pose
    from.current = pose
    t.current = 1
    apply(pose)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, width, height, layout])

  // preset change: ease from wherever the camera is now
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const cur = to.current
    const { pose } = poseFor(id, width, height, layout)
    if (cur) {
      // start from the current (possibly mid-way) pose
      from.current = { position: camera.position.clone(), target: lookAt.clone(), offsetY: currentOffset(camera) }
    }
    to.current = pose
    t.current = 0
    pointer.locked = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useFrame((_, dt) => {
    const a = from.current
    const b = to.current
    if (!a || !b) return
    if (t.current >= 1) {
      lookAt.copy(b.target)
      return
    }
    t.current = Math.min(1, t.current + dt / VIEW_EASE)
    const k = t.current < 0.5 ? 4 * t.current ** 3 : 1 - (-2 * t.current + 2) ** 3 / 2
    lookAt.lerpVectors(a.target, b.target, k)
    apply({ position: new Vector3().lerpVectors(a.position, b.position, k), target: lookAt, offsetY: MathUtils.lerp(a.offsetY, b.offsetY, k) })
    if (t.current >= 1) pointer.locked = false
  })
  return null
}

const currentOffset = (c: PerspectiveCamera) => (c.view?.enabled ? c.view.offsetY : 0)

/** The key light's shadow map is not auto-updated: rendered once here, then by ShadowInvalidator. */
function BakeShadowsOnce() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  return null
}

/**
 * Environment map built from lightformers instead of an HDRI file:
 * no download, and its colours are picked from the shop palette.
 * Rendered once (frames=1) into a 256px cube map: the griddle's reflections come from this.
 */
function ShopEnvironment() {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#7d6c5c']} />
      {/* the order window behind the griddle: warm morning sun */}
      <Lightformer form="rect" color={PALETTE.sun} intensity={3} position={[0, 2.2, -4]} scale={[4, 1.8, 1]} />
      {/* ceiling panel */}
      <Lightformer
        form="rect"
        color={PALETTE.creamLight}
        intensity={1.6}
        position={[0, 5, 0]}
        rotation-x={Math.PI / 2}
        scale={[5, 3, 1]}
      />
      {/* side bounce: butter + mint, so the stainless picks up the palette */}
      <Lightformer form="rect" color={PALETTE.butter} intensity={0.8} position={[-5, 2, 0]} rotation-y={Math.PI / 2} scale={[4, 3, 1]} />
      <Lightformer form="rect" color={PALETTE.mint} intensity={0.5} position={[5, 2, 0]} rotation-y={-Math.PI / 2} scale={[4, 3, 1]} />
    </Environment>
  )
}

export function Scene() {
  // Tall (portrait) screens can't fit the bins beside the griddle, so they move in front of it.
  const tall = useThree((s) => s.size.width / s.size.height < 0.8)
  const layout = layoutFor(tall)
  return (
    <>
      <CameraRig layout={layout} />
      <color attach="background" args={[PALETTE.creamLight]} />
      <fog attach="fog" args={[PALETTE.cream, 6, 14]} />

      <ShopEnvironment />
      {/* Key light from the window side (back-left), stronger than the fills for food relief.
          The only shadow caster: food only, a 1024px map over the griddle and the board,
          re-rendered only while something is cooking or moving (ShadowInvalidator). */}
      <hemisphereLight args={[PALETTE.creamLight, '#cdbb9f', 0.45]} />
      <directionalLight
        color={PALETTE.sun}
        intensity={2.8}
        position={[-1.6, COUNTER_TOP + 2.4, GRIDDLE_Z - 1.4]}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.01}
        shadow-radius={3}
        shadow-camera-left={-1.3}
        shadow-camera-right={1.3}
        shadow-camera-top={1.1}
        shadow-camera-bottom={-1.1}
        shadow-camera-near={0.5}
        shadow-camera-far={6}
      >
        <object3D attach="target" position={[0, COUNTER_TOP, GRIDDLE_Z + 0.3]} />
      </directionalLight>
      <directionalLight color={PALETTE.creamLight} intensity={0.35} position={[2, 3, 3]} />
      <BakeShadowsOnce />
      <ShadowInvalidator />

      {/* back wall with the order window, and two counters */}
      <Kitchen name="wall_orderwindow" position={[0, 0, -1.45]} />
      <Kitchen name="wall" position={[-4, 0, -1.25]} />
      <Kitchen name="wall" position={[4, 0, -1.25]} />
      <Kitchen name="kitchencounter_straight_A_backsplash" position={[-1, 0, 0]} />
      <Kitchen name="kitchencounter_straight_A_backsplash" position={[1, 0, 0]} />
      <CounterDressing />
      <Kitchen name="jar_A_small" position={[-1.55, COUNTER_TOP, -0.75]} scale={0.28} />

      <Griddle position={[0, COUNTER_TOP, GRIDDLE_Z]} />
      <GriddleHit />
      <GriddleItems />
      <Sources layout={layout} />
      <Assembly layout={layout} />
      <Trash layout={layout} />
      <DropHints layout={layout} />
      <HeldGhost layout={layout} />
      <Interaction />
      <GameClock />

      {/* Grounding: one baked contact-shadow pass on the counter top (static things only). */}
      <ContactShadows
        position={[0, COUNTER_TOP + 0.002, 0]}
        scale={[4, 2.1]}
        resolution={512}
        frames={1}
        far={0.6}
        blur={2.2}
        opacity={0.55}
        color="#5a3a22"
      />
    </>
  )
}

/** The cooking plate as a drop target. */
function GriddleHit() {
  const hit = useMemo(() => registerHit({ zone: 'griddle' }), [])
  return (
    <mesh ref={hit} visible={false} position={[0, SURFACE_Y + 0.02, GRIDDLE_Z]}>
      <boxGeometry args={[GRIDDLE.width, 0.04, GRIDDLE.depth]} />
    </mesh>
  )
}
