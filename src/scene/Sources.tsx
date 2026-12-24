/**
 * Ingredient sources (bins, bowls, the sauce bottle), the held-item ghost and drop-target hints.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import type { IngredientId } from '../game/ingredients'
import { freeSlots } from '../game/state'
import { game } from '../game/store'
import { useGame } from '../ui/useGame'
import { Food, Kitchen, Toast } from './Models'
import { BaconStrips, CabbagePile, CornPile, HamSlice, Hashbrown } from './food/FoodModels'
import { LayerModel, rawLayer } from './food/LayerModel'
import { COUNTER_TOP, SLOTS, SURFACE_Y, type Layout, type SourceSpot } from './layout3d'
import { pointer, registerHit } from './pointer'
import { PALETTE } from './palette'

const RAW_HAM: readonly [number, number] = [0, 0]

function SourceContent({ spot }: { spot: SourceSpot }) {
  switch (spot.ingredient) {
    case 'bread':
      return (
        <>
          <Kitchen name="crate" scale={0.14} />
          {[0, 1, 2].map((i) => (
            <Toast key={i} browning={0} cast={false} position={[0, 0.03 + i * 0.045, -0.02 + i * 0.012]} rotation={[-0.25, i * 0.08, 0]} scale={0.6} />
          ))}
        </>
      )
    case 'ham':
      return (
        <>
          <Kitchen name="crate" scale={0.14} />
          {[0, 1, 2, 3].map((i) => (
            <HamSlice key={i} cast={false} sides={() => RAW_HAM} position={[(i % 2) * 0.03 - 0.015, 0.05 + i * 0.015, (i - 1.5) * 0.025]} rotation-x={-0.18} scale={0.75} />
          ))}
        </>
      )
    case 'cheese':
      return (
        <>
          <Kitchen name="crate" scale={0.14} />
          {[0, 1, 2].map((i) => (
            <Kitchen key={i} name="food_ingredient_cheese_slice" position={[0, 0.07 + i * 0.012, (i - 1) * 0.03]} rotation={[-0.15, 0.3 * i, 0]} scale={[0.26, 0.4, 0.26]} />
          ))}
        </>
      )
    case 'egg':
      return (
        <>
          <Kitchen name="bowl" scale={0.32} />
          {/* beaten egg in the bowl */}
          <mesh position-y={0.072} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[0.125, 24]} />
            <meshStandardMaterial color="#ffd457" roughness={0.12} />
          </mesh>
          <Food name="egg" position={[0.15, 0.0, 0.1]} rotation-y={0.5} scale={0.45} />
        </>
      )
    case 'corn':
      return (
        <>
          <Kitchen name="bowl" scale={0.32} />
          <CornPile position-y={0.05} radius={0.11} count={50} mound={0.025} seed={11} />
        </>
      )
    case 'cabbage':
      return (
        <>
          <Kitchen name="bowl" scale={0.32} />
          <CabbagePile position-y={0.05} radius={0.12} count={70} mound={0.025} seed={5} />
        </>
      )
    case 'sauce':
      return <Kitchen name="mustard" scale={0.34} />
    case 'friedEgg':
      return (
        <>
          <Kitchen name="crate" scale={0.14} />
          {[
            [-0.05, -0.04, 0.2],
            [0.05, -0.03, -0.4],
            [0, 0.05, 1.1],
            [-0.06, 0.06, 2],
          ].map(([x, z, ry], i) => (
            <Food key={i} name="egg" position={[x, 0.04, z]} rotation-y={ry} scale={0.42} />
          ))}
        </>
      )
    case 'bacon':
      return (
        <>
          <Kitchen name="crate" scale={0.14} />
          {[0, 1].map((i) => (
            <BaconStrips key={i} cast={false} sides={() => RAW_HAM} position={[0, 0.05 + i * 0.014, (i - 0.5) * 0.03]} rotation={[-0.12, 0.15 * (i - 1), 0]} scale={[0.82, 1, 0.75]} />
          ))}
        </>
      )
    case 'hashbrown':
      return (
        <>
          <Kitchen name="crate" scale={0.14} />
          {[0, 1].map((i) => (
            <Hashbrown key={i} cast={false} sides={() => RAW_HAM} position={[(i - 1) * 0.015, 0.05 + i * 0.022, (i - 1) * 0.035]} rotation={[-0.25, 0.2 * i, 0]} scale={0.85} />
          ))}
        </>
      )
  }
}

function Source({ spot }: { spot: SourceSpot }) {
  const hit = useMemo(() => registerHit({ zone: 'source', ingredient: spot.ingredient }), [spot.ingredient])
  const selected = useGame((s) => s.held?.from === 'source' && s.held.ingredient === spot.ingredient)
  return (
    <group position={[spot.x, COUNTER_TOP, spot.z]} scale={spot.scale ?? 1}>
      <SourceContent spot={spot} />
      {/* generous invisible hit box: fingers are bigger than bins */}
      <mesh ref={hit} visible={false} position-y={0.1}>
        <boxGeometry args={[0.36, 0.24, 0.36]} />
      </mesh>
      {selected && <Ring radius={0.2} />}
    </group>
  )
}

/** Pulsing butter ring: "this is selected" / "you can drop here". */
function Ring({ radius, y = 0.004 }: { radius: number; y?: number }) {
  const ref = useRef<Mesh>(null)
  const geo = useMemo(() => new RingGeometry(radius - 0.016, radius, 40), [radius])
  const mat = useMemo(() => new MeshBasicMaterial({ color: PALETTE.butter, transparent: true, depthWrite: false }), [])
  useFrame(({ clock }) => {
    mat.opacity = 0.55 + 0.35 * Math.sin(clock.elapsedTime * 6)
  })
  return <mesh ref={ref} geometry={geo} material={mat} rotation-x={-Math.PI / 2} position-y={y} />
}

export function Sources({ layout }: { layout: Layout }) {
  return (
    <>
      {layout.sources.map((spot) => (
        <Source key={spot.ingredient} spot={spot} />
      ))}
    </>
  )
}

/** While something is in hand: rings on the free griddle slots (if it cooks) and on the board. */
export function DropHints({ layout }: { layout: Layout }) {
  const hint = useGame((s) => {
    if (!s.held) return null
    // cooked item in hand: the board is the only place it should go
    if (s.held.from === 'griddle') return { slots: [], board: true }
    const cooks = s.held.ingredient === 'bread' || s.held.ingredient === 'ham' || s.held.ingredient === 'egg'
    return { slots: cooks ? freeSlots(s) : [], board: s.held.ingredient !== 'egg' }
  })
  if (!hint) return null
  return (
    <>
      {hint.slots.map((i) => (
        <group key={i} position={[SLOTS[i][0], SURFACE_Y, SLOTS[i][1]]}>
          <Ring radius={0.15} y={0.003} />
        </group>
      ))}
      {hint.board && <BoardTarget layout={layout} />}
      {/* the bin always takes what is in hand */}
      <group position={[layout.trash.x, COUNTER_TOP, layout.trash.z]} scale={layout.trash.scale ?? 1}>
        <Ring radius={0.15} />
      </group>
    </>
  )
}

const BOARD_TOP_Y = 0.15 * 0.3 // cuttingboard height × its scale in Assembly

/**
 * "Put it here": a thick pulsing outline + glowing pad on the board (drawn over everything, so the
 * stack never hides it) and a bobbing arrow above it.
 */
function BoardTarget({ layout }: { layout: Layout }) {
  const pad = useRef<Mesh>(null)
  const arrow = useRef<Group>(null)
  const geo = useMemo(() => new RingGeometry(0.43, 0.5, 48), [])
  const ringMat = useMemo(
    () => new MeshBasicMaterial({ color: PALETTE.butter, transparent: true, depthTest: false, depthWrite: false }),
    [],
  )
  const padMat = useMemo(
    () => new MeshBasicMaterial({ color: '#ffe9a0', transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending }),
    [],
  )
  const stackTop = useGame((s) => s.stack.length)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ringMat.opacity = 0.75 + 0.25 * Math.sin(t * 6)
    padMat.opacity = 0.1 + 0.07 * Math.sin(t * 6)
    const sc = 1 + 0.04 * Math.sin(t * 6)
    pad.current?.scale.set(0.27 * sc, 0.21 * sc, 1)
    if (arrow.current) arrow.current.position.y = 0.13 + stackTop * 0.02 + Math.abs(Math.sin(t * 4)) * 0.04
  })
  return (
    <group position={[layout.board.x, COUNTER_TOP + BOARD_TOP_Y + 0.004, layout.board.z]}>
      <mesh geometry={geo} material={ringMat} rotation-x={-Math.PI / 2} scale={[0.56, 0.44, 1]} renderOrder={10} />
      <mesh ref={pad} material={padMat} rotation-x={-Math.PI / 2} renderOrder={9}>
        <circleGeometry args={[1, 40]} />
      </mesh>
      {/* arrow pointing down at the board */}
      <group ref={arrow}>
        <mesh position-y={0} rotation-x={Math.PI} renderOrder={11}>
          <coneGeometry args={[0.04, 0.065, 16]} />
          <meshBasicMaterial color={PALETTE.mint} depthTest={false} transparent />
        </mesh>
        <mesh position-y={0.055} renderOrder={11}>
          <cylinderGeometry args={[0.012, 0.012, 0.05, 12]} />
          <meshBasicMaterial color={PALETTE.mint} depthTest={false} transparent />
        </mesh>
      </group>
    </group>
  )
}

/** The picked-up raw ingredient follows the pointer, hovering over the counter. */
export function HeldGhost({ layout }: { layout: Layout }) {
  const held = useGame((s) => (s.held?.from === 'source' ? s.held.ingredient : null))
  const ref = useRef<Group>(null)
  const spot = layout.sources.find((s) => s.ingredient === held)
  useFrame((_, dt) => {
    const o = ref.current
    if (!o || !spot) return
    // on touch screens there is no hover: between taps the item waits above its bin
    const tx = pointer.active ? pointer.ghost.x : spot.x
    const tz = pointer.active ? pointer.ghost.z : spot.z
    const ty = pointer.active ? pointer.ghost.y : COUNTER_TOP + 0.3
    const k = Math.min(1, dt * 18)
    o.position.x += (tx - o.position.x) * k
    o.position.y += (ty - o.position.y) * k
    o.position.z += (tz - o.position.z) * k
    o.rotation.y = Math.sin(performance.now() / 400) * 0.1
  })
  if (!held || !spot) return null
  return (
    <group ref={ref} position={[spot.x, COUNTER_TOP + 0.3, spot.z]}>
      <HeldModel ingredient={held} />
    </group>
  )
}

function HeldModel({ ingredient }: { ingredient: IngredientId }) {
  if (ingredient === 'egg') {
    // a small cup of beaten egg, ready to pour
    return (
      <group scale={0.8}>
        <Kitchen name="bowl" scale={0.32} />
        <mesh position-y={0.072} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.125, 24]} />
          <meshStandardMaterial color="#ffd457" roughness={0.12} />
        </mesh>
      </group>
    )
  }
  if (ingredient === 'sauce') return <Kitchen name="mustard" scale={0.34} rotation-z={2.4} position-y={0.15} />
  return <LayerModel layer={rawLayer(ingredient)} />
}

/** Re-render shadows only when something changed (the key light's map is not auto-updated). */
export function ShadowInvalidator() {
  const last = useRef(0)
  useFrame(({ gl }) => {
    // cheap: a handful of casters in a 1024 map; skip when nothing is on the griddle or in hand
    const s = game.getState()
    const busy = s.griddle.length > 0 || s.held !== null || s.stack.length !== last.current
    last.current = s.stack.length
    if (busy) gl.shadowMap.needsUpdate = true
  })
  return null
}
