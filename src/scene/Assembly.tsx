/**
 * The assembly board: the stack being built, then the paper wrap and the hand-over.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group } from 'three'
import type { Layer } from '../game/state'
import { game } from '../game/store'
import { app } from '../ui/app'
import { useGame } from '../ui/useGame'
import { Kitchen } from './Models'
import { LayerModel, LAYER_HEIGHT } from './food/LayerModel'
import { BlobShadow } from './food/FoodModels'
import { COUNTER_TOP, type Layout } from './layout3d'
import { registerHit } from './pointer'
import { PALETTE } from './palette'

const BOARD_SCALE = 0.3
const BOARD_TOP = 0.15 * BOARD_SCALE

export function Assembly({ layout }: { layout: Layout }) {
  const hit = useMemo(() => registerHit({ zone: 'board' }), [])
  const stack = useGame((s) => s.stack, Object.is)
  const phase = useGame((s) => s.phase, Object.is)
  const served = useGame((s) => s.served, Object.is)
  const { x, z, rotY } = layout.board

  return (
    <group position={[x, COUNTER_TOP, z]} rotation-y={rotY}>
      <Kitchen name="cuttingboard" scale={BOARD_SCALE} />
      <StackView stack={stack} wrapped={phase === 'packed'} />
      {/* the order just handed over slides off toward the window while the next one starts */}
      {served && (
        <Handover key={served.n}>
          <StackView stack={served.stack} wrapped />
        </Handover>
      )}
      <mesh ref={hit} visible={false} position-y={0.12}>
        <boxGeometry args={[0.56, 0.26, 0.42]} />
      </mesh>
    </group>
  )
}

function StackView({ stack, wrapped }: { stack: Layer[]; wrapped: boolean }) {
  const heights = useMemo(() => {
    let y = BOARD_TOP
    return stack.map((l) => {
      const at = y
      y += LAYER_HEIGHT[l.ingredient]
      return at
    })
  }, [stack])
  const top = heights.length ? heights[heights.length - 1] + LAYER_HEIGHT[stack[stack.length - 1].ingredient] : BOARD_TOP
  return (
    <>
      {stack.map((layer, i) => (
        <StackLayer key={layerKey(layer)} layer={layer} y={heights[i]} index={i} />
      ))}
      {stack.length > 0 && <BlobShadow size={[0.42, 0.36]} position-y={BOARD_TOP + 0.001} opacity={0.35} />}
      {wrapped && stack.length > 0 && <Wrap height={top} />}
    </>
  )
}

// Layers have no ids in the game state; object identity is stable, so key by it.
const keys = new WeakMap<Layer, number>()
let nextKey = 1
function layerKey(l: Layer) {
  let k = keys.get(l)
  if (!k) keys.set(l, (k = nextKey++))
  return k
}

/** Each new layer drops in from above with a little squash. */
function StackLayer({ layer, y, index }: { layer: Layer; y: number; index: number }) {
  const ref = useRef<Group>(null)
  const t = useRef(0)
  useFrame((_, dt) => {
    if (!ref.current || t.current >= 1) return
    t.current = Math.min(1, t.current + dt * 4.5)
    const e = 1 - (1 - t.current) ** 3
    ref.current.position.y = y + (1 - e) * 0.18
    const sq = Math.sin(Math.PI * t.current) * 0.15
    ref.current.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5)
  })
  // tiny per-layer twist so the stack looks hand-made
  const rot = ((index * 37) % 11) / 11 - 0.5
  return (
    <group ref={ref} position-y={y + 0.18} rotation-y={rot * 0.18}>
      <LayerModel layer={layer} />
    </group>
  )
}

/** Served: the wrapped order slides off toward the order window, then is gone. */
function Handover({ children }: { children: React.ReactNode }) {
  const ref = useRef<Group>(null)
  const t = useRef(0)
  useFrame((_, dt) => {
    if (!ref.current || t.current >= 1) return
    t.current = Math.min(1, t.current + dt * 1.4)
    const e = t.current * t.current
    ref.current.position.set(0, e * 0.25, -e * 1.2)
    ref.current.visible = t.current < 1
  })
  return <group ref={ref}>{children}</group>
}

function Wrap({ height }: { height: number }) {
  const ref = useRef<Group>(null)
  const t = useRef(0)
  useFrame((_, dt) => {
    if (!ref.current) return
    t.current = Math.min(1, t.current + dt * 3)
    const e = 1 - (1 - t.current) ** 3
    ref.current.scale.set(1, Math.max(0.001, e), 1)
  })
  // a little lower than the stack, so the top slice peeks out of the wrap
  const h = Math.max(0.06, height - BOARD_TOP - 0.03)
  // Wrap paper open at the top: four walls plus a butter band with the shop's toast stamp (no brand).
  return (
    <group ref={ref} position-y={BOARD_TOP}>
      {[
        [0, h / 2, 0.19, 0.46, 0] as const,
        [0, h / 2, -0.19, 0.46, 0] as const,
        [0.23, h / 2, 0, 0.38, Math.PI / 2] as const,
        [-0.23, h / 2, 0, 0.38, Math.PI / 2] as const,
      ].map(([px, py, pz, w, ry], i) => (
        <mesh key={i} position={[px, py, pz]} rotation-y={ry}>
          <boxGeometry args={[w, h, 0.006]} />
          <meshStandardMaterial color={PALETTE.creamLight} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, h * 0.45, 0.194]}>
        <boxGeometry args={[0.462, h * 0.3, 0.004]} />
        <meshStandardMaterial color={PALETTE.butter} roughness={0.7} />
      </mesh>
      <mesh position={[0, h * 0.45, 0.197]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.03, 0.03, 0.003, 20]} />
        <meshStandardMaterial color={PALETTE.toast} roughness={0.6} />
      </mesh>
    </group>
  )
}

/**
 * Advances the game clock (frameloop pauses when the tab is hidden, which pauses the game too).
 * `window.__clockPaused` is only set by scripts/playthrough.mjs, which then drives time itself.
 */
export function GameClock() {
  useFrame((_, dt) => {
    if ((window as { __clockPaused?: boolean }).__clockPaused) return
    if (app.get().screen !== 'game') return // loading / title screen: the shift has not started
    game.dispatch({ type: 'tick', dt: Math.min(dt, 0.1) })
  })
  return null
}
