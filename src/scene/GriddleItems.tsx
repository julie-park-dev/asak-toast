/**
 * What is cooking on the griddle. React re-renders only when items are added / removed / moved /
 * flipped; doneness, egg shape and the timers are read from the store every frame.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { CLEAN_SHOT } from '../shot'
import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import { DONENESS, EGG, eggPhase, eggSetting, eggState, grade, squareness } from '../game/cooking'
import type { SidedId } from '../game/ingredients'
import { isReady, type GriddleItem } from '../game/state'
import { game } from '../game/store'
import { useGame } from '../ui/useGame'
import { useT } from '../ui/useT'
import { dict } from '../i18n'
import { Toast } from './Models'
import { BaconStrips, BlobShadow, EggPatty, FriedEgg, HamSlice, Hashbrown, Steam, type EggView } from './food/FoodModels'
import { SLOTS, SURFACE_Y } from './layout3d'
import { pointer, registerHit } from './pointer'

type ItemKey = { uid: number; kind: GriddleItem['kind']; ingredient: GriddleItem['ingredient']; slot: number }

const find = (uid: number) => game.getState().griddle.find((g) => g.uid === uid)

export function GriddleItems() {
  const items = useGame((s) => s.griddle.map((g): ItemKey => ({ uid: g.uid, kind: g.kind, ingredient: g.ingredient, slot: g.slot })))
  return (
    <>
      {items.map((it) => (
        <Item key={it.uid} item={it} />
      ))}
    </>
  )
}

function Item({ item }: { item: ItemKey }) {
  const ref = useRef<Group>(null)
  const hit = useMemo(() => registerHit({ zone: 'item', uid: item.uid }), [item.uid])
  const [sx, sz] = SLOTS[item.slot]
  const flipT = useRef(0) // ham flip animation 0..1
  const lastUp = useRef<0 | 1 | null>(null)
  const spawn = useRef(0)
  const bob = useRef<Group>(null)
  const glow = useRef<Mesh>(null)
  const readyT = useRef(0)

  useFrame((_, dt) => {
    const o = ref.current
    if (!o) return
    const s = game.getState()
    const held = s.held?.from === 'griddle' && s.held.uid === item.uid
    // follow the pointer while held, otherwise settle in the slot
    const tx = held && pointer.active ? pointer.ghost.x : sx
    const tz = held && pointer.active ? pointer.ghost.z : sz
    const ty = held ? SURFACE_Y + (pointer.active ? pointer.ghost.y - SURFACE_Y : 0.12) : SURFACE_Y
    const k = Math.min(1, dt * 16)
    o.position.x += (tx - o.position.x) * k
    o.position.z += (tz - o.position.z) * k
    // drop-in: a quick fall + squash when the item lands
    spawn.current = Math.min(1, spawn.current + dt * 5)
    const fall = (1 - spawn.current) ** 2 * 0.15
    o.position.y += (ty + fall - o.position.y) * Math.min(1, dt * 22)

    const p = pointer.pokes.get(item.uid)
    if (p) pointer.pokes.set(item.uid, Math.max(0, p - dt * 4))

    // "ready to take off" cue: a glowing outline and a little hop every ~1.2 s
    const it = s.griddle.find((g) => g.uid === item.uid)
    const ready = !CLEAN_SHOT && !!it && isReady(it) && !held
    readyT.current = ready ? readyT.current + dt : 0
    if (bob.current) {
      const ph = (readyT.current % 1.2) / 1.2 // 0..1
      const hop = ready && ph < 0.3 ? Math.sin((ph / 0.3) * Math.PI) : 0
      bob.current.position.y = hop * 0.03
      const sq = ready && ph >= 0.3 && ph < 0.42 ? Math.sin(((ph - 0.3) / 0.12) * Math.PI) * 0.12 : 0
      bob.current.scale.set(1 + sq * 0.4, 1 - sq, 1 + sq * 0.4)
    }
    if (glow.current) {
      glow.current.visible = ready
      ;(glow.current.material as MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(readyT.current * 5)
    }
  })

  const fp = FOOTPRINT[item.ingredient] ?? [0.34, 0.34]
  return (
    <group ref={ref} position={[sx, SURFACE_Y + 0.15, sz]}>
      <BlobShadow size={[fp[0] * 0.95, fp[1] * 0.95]} position-y={0.0015} opacity={0.45} />
      <ReadyGlow meshRef={glow} size={[fp[0] * 1.15, fp[1] * 1.15]} />
      <group ref={bob}>
        {item.kind === 'toast' && <ToastItem uid={item.uid} />}
        {item.kind === 'sided' && <SidedItem uid={item.uid} ingredient={item.ingredient as SidedId} flipT={flipT} lastUp={lastUp} />}
        {item.kind === 'egg' && <EggItem uid={item.uid} />}
        {item.kind === 'fried' && <FriedItem uid={item.uid} />}
      </group>
      <mesh ref={hit} visible={false} position-y={0.03}>
        <boxGeometry args={[fp[0], 0.08, fp[1]]} />
      </mesh>
      <Gauge uid={item.uid} front={item.slot >= 2} />
    </group>
  )
}

/** Footprint on the plate (x, z) per ingredient: shadow, ready glow and the tap box. */
const FOOTPRINT: Partial<Record<GriddleItem['ingredient'], [number, number]>> = {
  bread: [0.38, 0.38],
  ham: [0.32, 0.32],
  bacon: [0.36, 0.24],
  hashbrown: [0.32, 0.24],
  egg: [0.36, 0.36],
  friedEgg: [0.32, 0.3],
}

/** Soft additive butter-yellow outline on the plate around an item that is ready to take off. */
function ReadyGlow({ meshRef, size }: { meshRef: React.RefObject<Mesh | null>; size: [number, number] }) {
  const geo = useMemo(() => new RingGeometry(0.4, 0.5, 40), [])
  const mat = useMemo(
    () => new MeshBasicMaterial({ color: '#ffd968', transparent: true, blending: AdditiveBlending, depthWrite: false }),
    [],
  )
  return <mesh ref={meshRef} geometry={geo} material={mat} rotation-x={-Math.PI / 2} position-y={0.003} scale={[size[0], size[1], 1]} visible={false} />
}

function ToastItem({ uid }: { uid: number }) {
  const last = useRef(0)
  const browning = () => {
    const it = find(uid)
    if (it?.kind === 'toast') last.current = it.doneness
    return last.current
  }
  return <Toast browning={browning} rotation-y={0.04} />
}

function SidedItem({
  uid,
  ingredient,
  flipT,
  lastUp,
}: {
  uid: number
  ingredient: SidedId
  flipT: React.RefObject<number>
  lastUp: React.RefObject<0 | 1 | null>
}) {
  const ref = useRef<Group>(null)
  const last = useRef<readonly [number, number]>([0, 0])
  useFrame((_, dt) => {
    const it = find(uid)
    if (!it || it.kind !== 'sided' || !ref.current) return
    last.current = it.sides
    if (lastUp.current === null) lastUp.current = it.up
    if (lastUp.current !== it.up) {
      lastUp.current = it.up
      flipT.current = 0
    }
    flipT.current = Math.min(1, flipT.current + dt * 3.2)
    const t = flipT.current
    // rotate about x, from the previous face to the current one, with a hop
    const from = it.up === 1 ? 0 : Math.PI
    const to = it.up === 1 ? Math.PI : 0
    const ease = t < 1 ? 1 - (1 - t) ** 3 : 1
    ref.current.rotation.x = it.flips === 0 ? 0 : from + (to - from) * ease
    ref.current.position.y = Math.sin(Math.PI * Math.min(1, t)) * 0.09 * (it.flips === 0 ? 0 : 1) + 0.007
  })
  const sides = () => last.current
  return (
    <group ref={ref}>
      {ingredient === 'ham' && <HamSlice sides={sides} position-y={-0.007} />}
      {ingredient === 'bacon' && <BaconStrips sides={sides} position-y={-0.008} />}
      {ingredient === 'hashbrown' && <Hashbrown sides={sides} position-y={-0.013} />}
    </group>
  )
}

function FriedItem({ uid }: { uid: number }) {
  const last = useRef(0)
  const doneness = () => {
    const it = find(uid)
    if (it?.kind === 'fried') last.current = it.doneness
    return last.current
  }
  return <FriedEgg doneness={doneness} />
}

function EggItem({ uid }: { uid: number }) {
  const v = useRef<EggView>({ doneness: 0, shape: new Array(16).fill(0) })
  const view = () => {
    const it = find(uid)
    if (it?.kind === 'egg') {
      v.current.doneness = it.doneness
      v.current.shape = it.shape
    }
    v.current.poke = pointer.pokes.get(uid) ?? 0
    return v.current
  }
  const steam = () => {
    const it = find(uid)
    return it?.kind === 'egg' ? eggSetting(it) : 0
  }
  return (
    <>
      <EggPatty view={view} />
      <Steam amount={steam} />
    </>
  )
}

const zone = (v: number) =>
  v < DONENESS.perfect ? '#8d7b68' : v < DONENESS.over ? '#2f9e6e' : v < DONENESS.burnt ? '#d0862c' : '#b5482a'

/**
 * Floating timer over each item: a doneness bar with the "good" band marked, and a label.
 * Updated straight into the DOM each frame (no React state).
 */
function Gauge({ uid, front }: { uid: number; front: boolean }) {
  const label = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const fill2 = useRef<HTMLSpanElement>(null)
  const extra = useRef<HTMLSpanElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const callout = useRef<HTMLSpanElement>(null)
  const kind = useGame((s) => s.griddle.find((g) => g.uid === uid)?.kind)
  const prev = useRef('')
  const t = useT()
  useFrame(() => {
    const it = find(uid)
    if (!it || !label.current || !fill.current) return
    const s = game.getState()
    const ready = isReady(it) && !(s.held?.from === 'griddle' && s.held.uid === uid)
    if (box.current && box.current.dataset.ready !== String(ready)) box.current.dataset.ready = String(ready)
    // first time only: one callout, on the first ready item, until the player has picked something up
    const showCallout = ready && !pointer.pickedFromGriddle && s.griddle.find(isReady)?.uid === uid
    if (callout.current && callout.current.hidden === showCallout) callout.current.hidden = !showCallout
    const { gauge, cooked, ingredients } = dict()
    let text = ''
    let v = 0
    if (it.kind === 'toast') {
      v = it.doneness
      text = gauge.toast(cooked.toast[grade(v)])
    } else if (it.kind === 'sided') {
      const down = it.up === 0 ? 1 : 0
      v = it.sides[down]
      text = gauge.sided(ingredients[it.ingredient].short, cooked.sided[grade(v)])
      if (fill2.current) fill2.current.style.width = `${Math.round(it.sides[it.up] * 100)}%`
      if (extra.current) {
        const msg = isReady(it) ? gauge.sidedReady : gauge.sidedTop(cooked.sided[grade(it.sides[it.up])])
        if (extra.current.textContent !== msg) extra.current.textContent = msg
      }
    } else if (it.kind === 'fried') {
      v = it.doneness
      text = gauge.fried(cooked.fried[grade(v)])
    } else {
      v = it.doneness
      const ph = eggPhase(v)
      text = gauge.egg(cooked.egg[eggState(v)])
      if (extra.current) {
        const sq = Math.round(Math.min(1, squareness(it.shape) / EGG.squareFull) * 100)
        const msg = ph === 'set' ? gauge.eggLocked(sq) : it.setting !== null ? gauge.eggSquare : gauge.eggWork(sq)
        if (extra.current.textContent !== msg) extra.current.textContent = msg
        extra.current.dataset.state = ph === 'set' ? 'locked' : sq >= 100 ? 'done' : 'work'
      }
    }
    if (text !== prev.current) {
      label.current.textContent = text
      prev.current = text
    }
    fill.current.style.width = `${Math.round(v * 100)}%`
    fill.current.style.background = zone(v)
  })
  return (
    // back row: above the item; front row: in front of it, so no gauge covers another item
    <Html position={[0, 0.06, front ? 0.17 : -0.15]} center zIndexRange={[10, 0]} pointerEvents="none" className="gauge-wrap">
      <div className="gauge" data-front={front} ref={box}>
        <span className="gauge-callout" ref={callout} hidden>
          {t.gauge.callout}
        </span>
        <span className="gauge-label" ref={label} />
        <span className="gauge-bar">
          <span className="gauge-good" />
          <span className="gauge-fill" ref={fill} />
        </span>
        {kind === 'sided' && (
          <span className="gauge-bar thin" title={t.gauge.topFace}>
            <span className="gauge-good" />
            <span className="gauge-fill top" ref={fill2} />
          </span>
        )}
        {(kind === 'egg' || kind === 'sided') && <span className="gauge-extra" ref={extra} />}
      </div>
    </Html>
  )
}
