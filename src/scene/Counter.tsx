import { useMemo } from 'react'
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { PALETTE } from './palette'

/** Top of the KayKit counter (kitchencounter_straight_A_backsplash), measured from its vertices. */
export const CABINET_TOP = 1.0
/** The KayKit backsplash ledge: z from -1 to -0.8, top at y 1.2. */
const LEDGE = { front: -0.8, top: 1.2 }
const SLAB = 0.04
/** Cooking surface height: the cream slab laid on top of the KayKit cabinets. */
export const COUNTER_TOP = CABINET_TOP + SLAB

/** Small procedural tile texture (no image download): mint tiles, cream grout. */
function useTileTexture() {
  return useMemo(() => {
    const size = 64
    const c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d')!
    g.fillStyle = '#efe6d2'
    g.fillRect(0, 0, size, size)
    g.fillStyle = PALETTE.mint
    g.fillRect(2, 2, size - 4, size - 4)
    // soft highlight so each tile reads as glazed
    const grad = g.createLinearGradient(0, 0, 0, size)
    grad.addColorStop(0, 'rgba(255,255,255,0.22)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(2, 2, size - 4, size - 4)
    const tex = new CanvasTexture(c)
    tex.colorSpace = SRGBColorSpace
    tex.wrapS = tex.wrapT = RepeatWrapping
    tex.anisotropy = 4
    return tex
  }, [])
}

/**
 * The KayKit counter's orange top would dominate the frame, so a cream slab and a mint tile
 * backsplash are laid over it in code to keep the shop palette.
 */
export function CounterDressing({ width = 4, depth = 2.04, backZ = -1 }) {
  const tiles = useTileTexture()
  const splashH = 0.85
  const tileSize = 0.16
  const tex = useMemo(() => {
    const t = tiles.clone()
    t.repeat.set(width / tileSize, splashH / tileSize)
    t.needsUpdate = true
    return t
  }, [tiles, width])

  return (
    <group>
      <mesh position={[0, CABINET_TOP + SLAB / 2, backZ + depth / 2]}>
        <boxGeometry args={[width + 0.02, SLAB, depth]} />
        <meshStandardMaterial color={PALETTE.counter} roughness={0.55} envMapIntensity={0.6} />
      </mesh>
      {/* butter-yellow edge banding on the front lip */}
      <mesh position={[0, CABINET_TOP + SLAB / 2, backZ + depth + 0.006]}>
        <boxGeometry args={[width + 0.02, SLAB + 0.004, 0.012]} />
        <meshStandardMaterial color={PALETTE.butter} roughness={0.5} />
      </mesh>
      {/* cream cap over the KayKit backsplash ledge */}
      <mesh position={[0, (CABINET_TOP + LEDGE.top + 0.02) / 2, (backZ + LEDGE.front + 0.02) / 2]}>
        <boxGeometry args={[width + 0.02, LEDGE.top + 0.02 - CABINET_TOP, LEDGE.front + 0.02 - backZ]} />
        <meshStandardMaterial color={PALETTE.counter} roughness={0.55} envMapIntensity={0.6} />
      </mesh>
      <mesh position={[0, LEDGE.top + 0.02 + splashH / 2, backZ + 0.015]}>
        <boxGeometry args={[width + 0.02, splashH, 0.02]} />
        <meshStandardMaterial map={tex} roughness={0.3} envMapIntensity={0.8} />
      </mesh>
    </group>
  )
}

