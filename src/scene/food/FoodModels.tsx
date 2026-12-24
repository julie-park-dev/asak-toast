/**
 * Ingredients made in code (no asset files): ham slice, bacon strips, hash brown, fried egg, sweet sauce,
 * corn, cabbage shreds, egg patty, steam puffs.
 * Toy low-poly look to sit next to the KayKit / Kenney models.
 * Each "live" model takes a getter read in useFrame, so cooking updates without React re-renders.
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  MeshBasicMaterial,
  SphereGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from 'three'
import { EGG } from '../../game/cooking'

type GroupProps = ThreeElements['group']

// ------------------------------------------------------------------ colour ramps

const tmp = new Color()
const memoRamp = (stops: readonly (readonly [number, string])[]) => {
  const parsed = stops.map(([p, hex]) => [p, new Color(hex)] as const)
  return (t: number, out: Color) => {
    if (t <= parsed[0][0]) return out.copy(parsed[0][1])
    for (let i = 1; i < parsed.length; i++) {
      if (t <= parsed[i][0]) return out.copy(parsed[i - 1][1]).lerp(parsed[i][1], (t - parsed[i - 1][0]) / (parsed[i][0] - parsed[i - 1][0]))
    }
    return out.copy(parsed[parsed.length - 1][1])
  }
}

/** Ham: raw pink → seared rose-brown → burnt. Doneness 0..1 (perfect ≈ 0.4–0.65). */
export const hamColor = memoRamp([
  [0, '#f2a9a6'],
  [0.4, '#dc8a73'],
  [0.65, '#b8644a'],
  [0.85, '#5a3326'],
  [1, '#2c1a14'],
])
/** Egg: wet yellow → set yellow → golden → brown. */
export const eggColor = memoRamp([
  [0, '#ffd75e'],
  [0.15, '#ffd34f'],
  [0.4, '#f8cb48'],
  [0.65, '#d9a03a'],
  [0.85, '#7a4b22'],
  [1, '#3a2414'],
])

// ------------------------------------------------------------------ ham slice

export const HAM = { radius: 0.15, thickness: 0.014 }

/**
 * A round ham slice. The two caps are separate materials so each face shows its own doneness.
 * `sides()` returns [side0, side1]; side0 is the +y cap in the model's own frame.
 */
export function HamSlice({ sides, cast = true, ...props }: { sides: () => readonly [number, number]; cast?: boolean } & GroupProps) {
  const geo = useMemo(() => new CylinderGeometry(HAM.radius, HAM.radius, HAM.thickness, 28), [])
  const mats = useMemo(
    () => [
      new MeshStandardMaterial({ color: '#f6c2bc', roughness: 0.55 }), // rim (fat edge)
      new MeshStandardMaterial({ roughness: 0.5 }), // +y cap: side 0
      new MeshStandardMaterial({ roughness: 0.5 }), // -y cap: side 1
    ],
    [],
  )
  useLayoutEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  const apply = () => {
    const [a, b] = sides()
    hamColor(a, mats[1].color)
    hamColor(b, mats[2].color)
    mats[1].roughness = 0.45 + a * 0.4
    mats[2].roughness = 0.45 + b * 0.4
    tmp.set('#f6c2bc').lerp(mats[1].color, 0.35)
    mats[0].color.copy(tmp)
  }
  useLayoutEffect(apply)
  useFrame(apply)
  return (
    <group {...props}>
      <mesh geometry={geo} material={mats} position-y={HAM.thickness / 2} castShadow={cast} receiveShadow />
    </group>
  )
}

// ------------------------------------------------------------------ two-sided colour ramps

/** Hash brown: pale potato → golden → deep brown → burnt. */
export const hashColor = memoRamp([
  [0, '#efd9a0'],
  [0.4, '#dca44a'],
  [0.65, '#b06b22'],
  [0.85, '#4d2c14'],
  [1, '#22140b'],
])
/** Bacon tint (multiplies the fat / meat stripes): white raw → crisp gold-brown → burnt. */
export const baconTint = memoRamp([
  [0, '#ffffff'],
  [0.4, '#e9b48a'],
  [0.65, '#b97a4c'],
  [0.85, '#4a3024'],
  [1, '#241612'],
])

// ------------------------------------------------------------------ hash brown

export const HASH = { width: 0.27, depth: 0.19, thickness: 0.026 }

/** An oval potato patty; each cap shows its own face's doneness (side0 = +y). */
export function Hashbrown({ sides, cast = true, ...props }: { sides: () => readonly [number, number]; cast?: boolean } & GroupProps) {
  const geo = useMemo(() => {
    const g = new CylinderGeometry(0.5, 0.5, HASH.thickness, 22, 1)
    // lumpy grated edge
    const p = g.attributes.position as BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const a = Math.atan2(z, x)
      const k = 1 + 0.04 * Math.sin(a * 7) + 0.03 * Math.sin(a * 13 + 1)
      p.setXYZ(i, x * k * HASH.width, p.getY(i), z * k * HASH.depth)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const mats = useMemo(
    () => [
      new MeshStandardMaterial({ roughness: 0.85 }), // rim
      new MeshStandardMaterial({ roughness: 0.8 }), // +y: side 0
      new MeshStandardMaterial({ roughness: 0.8 }), // -y: side 1
    ],
    [],
  )
  useLayoutEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  const apply = () => {
    const [a, b] = sides()
    hashColor(a, mats[1].color)
    hashColor(b, mats[2].color)
    hashColor((a + b) / 2, mats[0].color)
  }
  useLayoutEffect(apply)
  useFrame(apply)
  return (
    <group {...props}>
      <mesh geometry={geo} material={mats} position-y={HASH.thickness / 2} castShadow={cast} receiveShadow />
    </group>
  )
}

// ------------------------------------------------------------------ bacon

export const BACON = { length: 0.3, width: 0.07, thickness: 0.008, gap: 0.085 }

/**
 * Two long wavy bacon strips with fat / meat stripes along their length (vertex colours),
 * tinted per face by doneness (side0 = +y).
 */
export function BaconStrips({ sides, cast = true, ...props }: { sides: () => readonly [number, number]; cast?: boolean } & GroupProps) {
  const geo = useMemo(() => {
    const g = new BoxGeometry(BACON.length, BACON.thickness, BACON.width, 24, 1, 6)
    const p = g.attributes.position as BufferAttribute
    const colors = new Float32Array(p.count * 3)
    const fat = new Color('#fbe7d6')
    const meat = new Color('#d9665f')
    const c = new Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      // ripples along the strip
      p.setY(i, p.getY(i) + Math.sin((x / BACON.length) * Math.PI * 5) * 0.006)
      // stripes across the width, slightly wobbly along the length
      const band = (z / BACON.width + 0.5) * 5 + Math.sin(x * 30) * 0.35
      const f = Math.floor(band) % 2 === 0
      c.copy(f ? meat : fat)
      colors.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new BufferAttribute(colors, 3))
    g.computeVertexNormals()
    // BoxGeometry has 6 groups (+x, -x, +y, -y, +z, -z): regroup to 3 (top, bottom, the 4 rims) so a
    // strip is 3 draw calls, not 6
    const idx = g.index!.array
    const pick = (gs: number[]) => gs.flatMap((k) => Array.from(idx.slice(g.groups[k].start, g.groups[k].start + g.groups[k].count)))
    const parts = [pick([2]), pick([3]), pick([0, 1, 4, 5])]
    g.setIndex(parts.flat())
    g.clearGroups()
    let start = 0
    parts.forEach((part, m) => {
      g.addGroup(start, part.length, m)
      start += part.length
    })
    return g
  }, [])
  const mats = useMemo(() => {
    const top = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
    const bottom = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
    const rim = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
    return [top, bottom, rim]
  }, [])
  useLayoutEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  const apply = () => {
    const [a, b] = sides()
    baconTint(a, mats[0].color)
    baconTint(b, mats[1].color)
    baconTint((a + b) / 2, mats[2].color)
    mats[0].roughness = 0.55 - a * 0.25 // gets glossy as the fat renders
    mats[1].roughness = 0.55 - b * 0.25
  }
  useLayoutEffect(apply)
  useFrame(apply)
  return (
    <group {...props}>
      {[-1, 1].map((k) => (
        <mesh key={k} geometry={geo} material={mats} position={[k * 0.006, BACON.thickness / 2 + 0.003, (k * BACON.gap) / 2]} rotation-y={k * 0.05} castShadow={cast} receiveShadow />
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ fried egg

export const FRIED = { radius: 0.13, thickness: 0.008, yolk: 0.042 }

/** The white: see-through and grey when raw → opaque white → golden lacy edge → burnt. */
const friedWhite = memoRamp([
  [0, '#e3ddcc'],
  [0.3, '#f4f0e6'],
  [0.4, '#fdfaf2'],
  [0.65, '#f3ddb4'],
  [0.85, '#8b5a2f'],
  [1, '#3b2516'],
])
const friedYolk = memoRamp([
  [0, '#ffb62e'],
  [0.5, '#ffa925'],
  [0.75, '#e3902a'],
  [1, '#5a3517'],
])

/** A cracked egg: an irregular round white with a domed yolk. No flipping. */
export function FriedEgg({ doneness, ...props }: { doneness: () => number } & GroupProps) {
  const white = useMemo(() => {
    const g = new CylinderGeometry(FRIED.radius, FRIED.radius, FRIED.thickness, 32, 1)
    const p = g.attributes.position as BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const a = Math.atan2(z, x)
      const k = 1 + 0.09 * Math.sin(a * 3 + 0.4) + 0.05 * Math.sin(a * 7 + 2)
      // thicker around the yolk, thin at the edge
      const rr = Math.hypot(x, z) / FRIED.radius
      p.setXYZ(i, x * k, p.getY(i) * (1.3 - 0.6 * rr), z * k)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const yolkGeo = useMemo(() => new SphereGeometry(FRIED.yolk, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), [])
  const whiteMat = useMemo(() => new MeshStandardMaterial({ roughness: 0.25, transparent: true }), [])
  const yolkMat = useMemo(() => new MeshStandardMaterial({ roughness: 0.15 }), [])
  useLayoutEffect(
    () => () => {
      whiteMat.dispose()
      yolkMat.dispose()
    },
    [whiteMat, yolkMat],
  )
  const apply = () => {
    const v = doneness()
    friedWhite(v, whiteMat.color)
    whiteMat.opacity = 0.62 + 0.38 * Math.min(1, v / 0.3)
    whiteMat.roughness = 0.2 + 0.5 * Math.min(1, v / 0.5)
    friedYolk(v, yolkMat.color)
  }
  useLayoutEffect(apply)
  useFrame(apply)
  return (
    <group {...props}>
      <mesh geometry={white} material={whiteMat} position-y={FRIED.thickness / 2} receiveShadow />
      <mesh geometry={yolkGeo} material={yolkMat} position={[0.018, FRIED.thickness * 0.9, -0.01]} scale={[1, 0.62, 1]} castShadow />
    </group>
  )
}

// ------------------------------------------------------------------ steam

const PUFFS = 7
/** Soft steam puffs rising while `amount()` > 0 (the egg firming up). */
export function Steam({ amount, ...props }: { amount: () => number } & GroupProps) {
  const ref = useRef<Group>(null)
  const geo = useMemo(() => new SphereGeometry(1, 8, 6), [])
  const mats = useMemo(
    () => Array.from({ length: PUFFS }, () => new MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: AdditiveBlending })),
    [],
  )
  useLayoutEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const a = amount()
    g.visible = a > 0.01
    if (!g.visible) return
    const t = clock.elapsedTime
    g.children.forEach((o, i) => {
      const life = (t * 0.9 + i / PUFFS) % 1
      const ang = i * 2.4
      o.position.set(Math.cos(ang) * 0.07 + Math.sin(t + i) * 0.01, 0.02 + life * 0.18, Math.sin(ang) * 0.07)
      const sc = 0.012 + life * 0.026
      o.scale.set(sc, sc * 1.2, sc)
      mats[i].opacity = a * 0.16 * Math.sin(Math.PI * life)
    })
  })
  return (
    <group ref={ref} {...props} visible={false}>
      {mats.map((m, i) => (
        <mesh key={i} geometry={geo} material={m} />
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ sweet sauce

/** A glossy amber swirl of sweet sauce (flat, sits on the bread). */
export function SauceSwirl(props: GroupProps) {
  const geo = useMemo(() => {
    // a fat spiral ribbon made from a chain of flattened discs, merged into one geometry
    const parts: BufferGeometry[] = []
    const base = new CylinderGeometry(0.022, 0.022, 0.008, 10)
    const m = new Matrix4()
    for (let i = 0; i < 26; i++) {
      const t = i / 25
      const ang = t * Math.PI * 4.2
      const r = 0.03 + t * 0.12
      const g = base.clone()
      m.compose(new Vector3(Math.cos(ang) * r, 0.004, Math.sin(ang) * r * 0.85), new Quaternion(), new Vector3(1, 1, 1))
      g.applyMatrix4(m)
      parts.push(g)
    }
    return mergeSimple(parts)
  }, [])
  return (
    <group {...props}>
      <mesh geometry={geo}>
        <meshStandardMaterial color="#d8892f" roughness={0.18} metalness={0} envMapIntensity={1.2} />
      </mesh>
    </group>
  )
}

/** Tiny merge for non-indexed + indexed CylinderGeometries (positions/normals only). */
function mergeSimple(parts: BufferGeometry[]): BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p
    pos.push(...(g.attributes.position.array as Float32Array))
    nor.push(...(g.attributes.normal.array as Float32Array))
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  out.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  return out
}

// ------------------------------------------------------------------ corn / cabbage (instanced)

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A loose layer of corn kernels within a disc of `radius`. One instanced draw call. */
export function CornPile({ radius = 0.15, count = 46, seed = 7, mound = 0, ...props }: { radius?: number; count?: number; seed?: number; mound?: number } & GroupProps) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const rand = seeded(seed)
    const o = new Object3D()
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rand()) * radius
      const a = rand() * Math.PI * 2
      o.position.set(Math.cos(a) * r, 0.01 + rand() * 0.008 + mound * (1 - r / radius), Math.sin(a) * r)
      o.rotation.set(rand() * 3, rand() * 3, rand() * 3)
      o.scale.set(1, 0.8, 1.15)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    }
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [count, radius, seed, mound])
  return (
    <group {...props}>
      <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow>
        <icosahedronGeometry args={[0.012, 0]} />
        <meshStandardMaterial color="#f4c534" roughness={0.4} flatShading />
      </instancedMesh>
    </group>
  )
}

/** Shredded cabbage: thin pale-green strips. One instanced draw call. */
export function CabbagePile({ radius = 0.16, count = 70, seed = 3, mound = 0, ...props }: { radius?: number; count?: number; seed?: number; mound?: number } & GroupProps) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const rand = seeded(seed)
    const o = new Object3D()
    const c = new Color()
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rand()) * radius
      const a = rand() * Math.PI * 2
      o.position.set(Math.cos(a) * r, 0.006 + rand() * 0.016 + mound * (1 - r / radius), Math.sin(a) * r)
      o.rotation.set((rand() - 0.5) * 0.6, rand() * Math.PI, (rand() - 0.5) * 0.6)
      o.scale.set(0.6 + rand() * 0.6, 1, 1)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
      ref.current!.setColorAt(i, c.set(rand() < 0.7 ? '#cfe9a3' : '#eef6d2'))
    }
    ref.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [count, radius, seed, mound])
  return (
    <group {...props}>
      <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow>
        <boxGeometry args={[0.09, 0.005, 0.009]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
    </group>
  )
}

// ------------------------------------------------------------------ egg patty

export const EGG_SIZE = {
  /** Half-side of the finished square patty: a little inside the bread's crumb face (BREAD.side 0.36). */
  half: 0.15,
  /** Radius of the freshly poured puddle (it spreads wider than the final patty). */
  puddle: 0.19,
  thickness: 0.03,
}

const RINGS = 5
const SEGS = 48

export interface EggView {
  doneness: number
  shape: readonly number[]
  /** 0..1 squash pulse from the last stir, decays in the view. */
  poke?: number
}

/** Radius of a rounded square of half-side h at angle a (superellipse, n=6). */
function squareRadius(a: number, h: number) {
  const n = 6
  const c = Math.abs(Math.cos(a))
  const s = Math.abs(Math.sin(a))
  return h / Math.pow(Math.pow(c, n) + Math.pow(s, n), 1 / n)
}

/** Sample the angular shape bins with wrap-around linear interpolation. */
function sampleBins(bins: readonly number[], a: number) {
  const n = bins.length
  const f = ((a / (Math.PI * 2)) * n + n) % n
  const i = Math.floor(f)
  const k = f - i
  return bins[i] * (1 - k) + bins[(i + 1) % n] * k
}

/**
 * The beaten egg on the griddle. A radial mesh (rings × segments) rebuilt in place every frame:
 *  - liquid: a wide, thin, glossy puddle with a slow wobble
 *  - curd:   it shrinks and puffs, with lumpy 몽글몽글 bumps
 *  - shaped: wherever the player has pushed, the edge moves from the round blob to a rounded square
 *  - then it sets (matte) and browns.
 */
export function EggPatty({ view, ...props }: { view: () => EggView } & GroupProps) {
  const mesh = useRef<Mesh>(null)
  const { geo, material } = useMemo(() => {
    const g = new BufferGeometry()
    const vCount = 1 + RINGS * SEGS
    g.setAttribute('position', new BufferAttribute(new Float32Array(vCount * 3), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(vCount * 3), 3))
    const idx: number[] = []
    for (let s = 0; s < SEGS; s++) idx.push(0, 1 + ((s + 1) % SEGS), 1 + s)
    for (let r = 0; r < RINGS - 1; r++) {
      for (let s = 0; s < SEGS; s++) {
        const a = 1 + r * SEGS + s
        const b = 1 + r * SEGS + ((s + 1) % SEGS)
        const c = 1 + (r + 1) * SEGS + s
        const d = 1 + (r + 1) * SEGS + ((s + 1) % SEGS)
        idx.push(a, b, c, b, d, c)
      }
    }
    g.setIndex(idx)
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.2, side: DoubleSide })
    return { geo: g, material: m }
  }, [])
  useLayoutEffect(
    () => () => {
      geo.dispose()
      material.dispose()
    },
    [geo, material],
  )

  const base = useMemo(() => new Color(), [])
  const white = useMemo(() => new Color('#fff3c4'), [])
  const c = useMemo(() => new Color(), [])

  // skip the rebuild when nothing visible changed (a still, setting egg changes only very slowly)
  const last = useRef<{ v: number; shape: readonly number[] | null; poke: number }>({ v: -1, shape: null, poke: -1 })
  useFrame(({ clock }) => {
    const { doneness: v, shape, poke = 0 } = view()
    const t = clock.elapsedTime
    const L = last.current
    const flowing = v < EGG.liquidUntil // the puddle wobbles with time
    if (!flowing && shape === L.shape && Math.abs(poke - L.poke) < 0.01 && Math.abs(v - L.v) < 0.004) return
    L.v = v
    L.shape = shape
    L.poke = poke
    const pos = geo.attributes.position as BufferAttribute
    const col = geo.attributes.color as BufferAttribute
    // how cooked: 0 liquid → 1 set
    const setAmt = Math.min(1, Math.max(0, (v - 0.02) / (EGG.lockAt - 0.02)))
    const liquid = Math.max(0, 1 - v / EGG.liquidUntil)
    const curdy = Math.max(0, Math.min(1, (v - EGG.liquidUntil * 0.6) / 0.15)) * (1 - Math.max(0, (v - 0.55) / 0.3))
    const h = EGG_SIZE.half * (1 - 0.18 * poke)
    const thick = EGG_SIZE.thickness * (0.35 + 0.65 * setAmt) * (1 + 0.25 * poke)
    eggColor(v, base)

    pos.setXYZ(0, 0, thick, 0)
    col.setXYZ(0, base.r, base.g, base.b)
    for (let s = 0; s < SEGS; s++) {
      const a = (s / SEGS) * Math.PI * 2
      const sq = Math.min(1, sampleBins(shape, a))
      const wob = 1 + 0.07 * Math.sin(a * 3 + 1.3) + 0.05 * Math.sin(a * 5 + t * (liquid > 0 ? 1.6 : 0) + 0.4)
      const blobR = EGG_SIZE.puddle * (1 - 0.22 * setAmt) * wob
      const edgeR = blobR + (squareRadius(a, h) - blobR) * sq
      for (let r = 0; r < RINGS; r++) {
        const k = (r + 1) / RINGS
        const rr = edgeR * k
        const i = 1 + r * SEGS + s
        // dome profile, lumpy while curdling
        const dome = Math.sqrt(Math.max(0, 1 - Math.pow(k, 5)))
        const lump = curdy * 0.45 * (0.5 + 0.5 * Math.sin(a * 7 + r * 2.1) * Math.sin(a * 4 - r * 1.3 + 0.7))
        const y = thick * dome * (1 + lump) + (r === RINGS - 1 ? -thick * 0.6 * (1 - sq * 0.6) : 0)
        pos.setXYZ(i, Math.cos(a) * rr, Math.max(0.0015, y), Math.sin(a) * rr)
        // marbling: streaks of white in the liquid/curd stage
        const marble = (1 - setAmt * 0.8) * Math.max(0, Math.sin(a * 3 + r * 1.7 + 0.5) * Math.sin(a * 2 - r)) * 0.55
        c.copy(base).lerp(white, marble)
        // crisp darker edge once browning
        if (r === RINGS - 1 && v > 0.5) c.multiplyScalar(1 - Math.min(0.35, (v - 0.5) * 0.8))
        col.setXYZ(i, c.r, c.g, c.b)
      }
    }
    pos.needsUpdate = true
    col.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    material.roughness = 0.12 + 0.6 * setAmt
  })

  return (
    <group {...props}>
      <mesh ref={mesh} geometry={geo} material={material} castShadow receiveShadow />
    </group>
  )
}

// ------------------------------------------------------------------ blob shadow

let blobTexture: CanvasTexture | null = null
function getBlob() {
  if (blobTexture) return blobTexture
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const g = cv.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,0.85)')
  grad.addColorStop(0.55, 'rgba(255,255,255,0.45)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  blobTexture = new CanvasTexture(cv)
  return blobTexture
}

/** A soft dark contact patch under a moving item (the baked ContactShadows can't follow it). */
export function BlobShadow({ size = [0.4, 0.34], opacity = 0.55, ...props }: { size?: [number, number]; opacity?: number } & GroupProps) {
  const geo = useMemo(() => new CircleGeometry(0.5, 24), [])
  return (
    <group {...props}>
      <mesh geometry={geo} rotation-x={-Math.PI / 2} scale={[size[0], size[1], 1]} renderOrder={-1}>
        <meshBasicMaterial color="#120c08" alphaMap={getBlob()} transparent opacity={opacity} depthWrite={false} />
      </mesh>
    </group>
  )
}

