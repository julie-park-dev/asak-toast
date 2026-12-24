/**
 * The bin (made in code): drop or tap-tap anything held into it. The lid pops open whenever
 * something is thrown away (the trashed count goes up: the bin, 버리기, 맨 위 빼기).
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group } from 'three'
import { game } from '../game/store'
import { COUNTER_TOP, type Layout } from './layout3d'
import { registerHit } from './pointer'
import { PALETTE } from './palette'

export const TRASH = { radius: 0.085, height: 0.19 }

export function Trash({ layout }: { layout: Layout }) {
  const hit = useMemo(() => registerHit({ zone: 'trash' }), [])
  const lid = useRef<Group>(null)
  const body = useRef<Group>(null)
  const seen = useRef(game.getState().trashed)
  const t = useRef(1)
  useFrame((_, dt) => {
    const n = game.getState().trashed
    if (n > seen.current) t.current = 0 // something went in: open the lid
    seen.current = n
    t.current = Math.min(1, t.current + dt * 1.6)
    // open fast, hold a moment, close with a little bounce
    const k = t.current
    const open = k < 0.15 ? k / 0.15 : k < 0.5 ? 1 : Math.max(0, 1 - (k - 0.5) / 0.35)
    const bounce = k > 0.85 && k < 1 ? Math.sin(((k - 0.85) / 0.15) * Math.PI) * 0.08 : 0
    if (lid.current) lid.current.rotation.x = -open * 1.05 - bounce
    if (body.current) body.current.scale.y = 1 - (k < 0.12 ? Math.sin((k / 0.12) * Math.PI) * 0.05 : 0)
  })
  const { x, z } = layout.trash
  const r = TRASH.radius
  const h = TRASH.height
  return (
    <group position={[x, COUNTER_TOP, z]} scale={layout.trash.scale ?? 1}>
      <group ref={body}>
        {/* tapered body, foot ring and pedal */}
        <mesh position-y={h / 2} castShadow receiveShadow>
          <cylinderGeometry args={[r, r * 0.86, h, 24, 1, true]} />
          <meshStandardMaterial color={PALETTE.mint} roughness={0.45} metalness={0.15} side={2} />
        </mesh>
        <mesh position-y={0.006}>
          <cylinderGeometry args={[r * 0.9, r * 0.9, 0.012, 24]} />
          <meshStandardMaterial color="#5d7d72" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.012, r * 0.95]}>
          <boxGeometry args={[0.06, 0.012, 0.04]} />
          <meshStandardMaterial color="#c9ccd0" metalness={0.8} roughness={0.35} />
        </mesh>
        {/* a band, and a dark inside so an open lid reads as "in here" */}
        <mesh position-y={h * 0.62}>
          <cylinderGeometry args={[r * 0.985, r * 0.95, 0.018, 24, 1, true]} />
          <meshStandardMaterial color={PALETTE.creamLight} roughness={0.6} side={2} />
        </mesh>
        <mesh position-y={h - 0.004} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[r * 0.97, 24]} />
          <meshStandardMaterial color="#3b2e26" roughness={0.9} />
        </mesh>
        {/* lid, hinged at the back */}
        <group position={[0, h, -r]}>
          <group ref={lid}>
            <mesh position={[0, 0.008, r]} castShadow>
              <cylinderGeometry args={[r * 1.04, r * 1.04, 0.016, 24]} />
              <meshStandardMaterial color="#c9ccd0" metalness={0.75} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.02, r * 1.75]}>
              <boxGeometry args={[0.04, 0.008, 0.018]} />
              <meshStandardMaterial color="#c9ccd0" metalness={0.75} roughness={0.3} />
            </mesh>
          </group>
        </group>
      </group>
      {/* generous hit box: the bin is small */}
      <mesh ref={hit} visible={false} position-y={0.12}>
        <boxGeometry args={[0.28, 0.26, 0.28]} />
      </mesh>
    </group>
  )
}
