import { useMemo } from 'react'
import { RoundedBox } from '@react-three/drei'
import type { ThreeElements } from '@react-three/fiber'
import { PALETTE } from './palette'
import { createSteelTextures } from './steelTextures'

/**
 * Stainless griddle built in code so its metal look can be tuned directly.
 * Reflections come only from the scene environment map (no reflection probes / SSR).
 */
export const GRIDDLE = {
  width: 1.5,
  depth: 0.9,
  bodyHeight: 0.14,
  plateThickness: 0.03,
  /** y of the cooking surface, relative to the griddle's origin (its base). */
  get surfaceY() {
    return this.bodyHeight + this.plateThickness
  },
}

// Tuned values (documented in docs/details.ko.md).
/** Cooking plate: dark oiled steel. Color/roughness come from createSteelTextures (roughness = 1 × map). */
const PLATE = { metalness: 0.9, roughness: 1, envMapIntensity: 1.35 }
/** Body and splash guards: darker brushed stainless, so the unit reads as a cooking appliance, not a tray. */
const BODY = { metalness: 1, roughness: 0.3, envMapIntensity: 0.9, color: '#9a9ea3' }

export function Griddle(props: ThreeElements['group']) {
  const { width: w, depth: d, bodyHeight: h, plateThickness: t } = GRIDDLE
  const steel = useMemo(() => createSteelTextures(), [])
  return (
    <group {...props}>
      {/* body */}
      <RoundedBox args={[w, h, d]} radius={0.025} smoothness={3} position={[0, h / 2, 0]}>
        <meshStandardMaterial {...BODY} />
      </RoundedBox>
      {/* cooking plate */}
      <mesh position={[0, h + t / 2, 0]} receiveShadow>
        <boxGeometry args={[w - 0.06, t, d - 0.08]} />
        <meshStandardMaterial {...PLATE} map={steel.color} roughnessMap={steel.roughness} />
      </mesh>
      {/* back + side splash guards */}
      <RoundedBox args={[w, 0.12, 0.025]} radius={0.01} smoothness={2} position={[0, h + 0.06, -d / 2 + 0.0125]}>
        <meshStandardMaterial {...BODY} />
      </RoundedBox>
      {[-1, 1].map((s) => (
        <RoundedBox
          key={s}
          args={[0.025, 0.12, d]}
          radius={0.01}
          smoothness={2}
          position={[s * (w / 2 - 0.0125), h + 0.06, 0]}
        >
          <meshStandardMaterial {...BODY} />
        </RoundedBox>
      ))}
      {/* grease trough at the front */}
      <mesh position={[0, h - 0.015, d / 2 + 0.03]}>
        <boxGeometry args={[w - 0.1, 0.03, 0.06]} />
        <meshStandardMaterial {...BODY} roughness={0.35} />
      </mesh>
      {/* control knobs: the mint accent */}
      {[-0.45, 0, 0.45].map((x) => (
        <group key={x} position={[x, h * 0.45, d / 2 + 0.005]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh>
            <cylinderGeometry args={[0.035, 0.04, 0.035, 20]} />
            <meshStandardMaterial color={PALETTE.mint} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.02, -0.012]}>
            <boxGeometry args={[0.008, 0.006, 0.04]} />
            <meshStandardMaterial color={PALETTE.cream} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {/* feet */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (w / 2 - 0.08), -0.015, sz * (d / 2 - 0.08)]}>
            <cylinderGeometry args={[0.025, 0.03, 0.03, 12]} />
            <meshStandardMaterial color="#3b3330" roughness={0.8} />
          </mesh>
        )),
      )}
    </group>
  )
}
