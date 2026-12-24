/**
 * Pointer controller: one place that turns taps, drags and rubs into game actions.
 *
 *  - Source bin: press → pick. Release elsewhere after dragging → drop there.
 *    Or tap it, then tap the griddle / board (tap-tap). Tap the same bin again → put it back.
 *  - Toast / set egg on the griddle: press → pick (drag or tap-tap to the board).
 * - Ham / bacon / hash brown: tap → flip until both faces are cooked, then tap → pick. Drag → pick any time.
 *  - Liquid/curd egg: rub over it (or tap it repeatedly) → shape it square.
 *  - Tap empty space → let go of what you hold.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, Plane, Raycaster, Vector2, Vector3, type Intersection, type Object3D } from 'three'
import { game } from '../game/store'
import { eggPhase } from '../game/cooking'
import { freeSlots, isReady } from '../game/state'
import { hitTargets, pointer, type Zone } from './pointer'
import { nearestSlot, SLOT_HALF, SLOTS, SURFACE_Y } from './layout3d'

const DRAG_PX = 10
const HOVER_LIFT = 0.13
/** Height at which a tap is mapped onto the plate (between a thin egg / ham and a toast's top). */
const TAP_PLANE_LIFT = 0.02
/** Tap footprint of an item around its slot centre (half sizes x, z), never larger than its slot cell. */
const footprint = (kind: string): [number, number] =>
  kind === 'toast' ? [Math.min(0.24, SLOT_HALF[0]), Math.min(0.21, SLOT_HALF[1])] : [Math.min(0.2, SLOT_HALF[0]), Math.min(0.19, SLOT_HALF[1])]

type Mode = 'none' | 'drag' | 'hamPress' | 'stir' | 'target' | 'reselect'

interface Gesture {
  id: number
  x: number
  y: number
  moved: boolean
  mode: Mode
  uid?: number
  last?: Vector3
  lastBuzz: number
}

const vibrate = (ms: number) => {
  if ('vibrate' in navigator) navigator.vibrate(ms)
}

export function Interaction() {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const raycaster = useMemo(() => new Raycaster(), [])
  const ndc = useMemo(() => new Vector2(), [])
  const hoverPlane = useMemo(() => new Plane(new Vector3(0, 1, 0), -(SURFACE_Y + HOVER_LIFT)), [])
  const surfacePlane = useMemo(() => new Plane(new Vector3(0, 1, 0), -SURFACE_Y), [])
  const tapPlane = useMemo(() => new Plane(new Vector3(0, 1, 0), -(SURFACE_Y + TAP_PLANE_LIFT)), [])
  const tapPoint = useMemo(() => new Vector3(), [])
  const g = useRef<Gesture | null>(null)
  const center = useMemo(() => new Vector3(), [])

  useEffect(() => {
    const el = gl.domElement
    el.style.touchAction = 'none' // we handle drags ourselves (no page scroll / zoom on the canvas)

    const setRay = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
    }
    const pick = (): (Intersection<Object3D> & { zone: Zone }) | null => {
      // the item in hand follows the pointer: never let it hide what is under it
      const held = game.getState().held
      const inHand = held?.from === 'griddle' ? held.uid : -1
      const s = game.getState()
      // Items on the griddle: decided on the plate, not by their (tall, finger-sized) hit boxes, which
      // overlap the neighbouring slot at an oblique view. A tap belongs to the slot cell it lands in;
      // an item only answers inside its own cell, so a spread egg can never steal a tap on the toast.
      const onPlate = raycaster.ray.intersectPlane(tapPlane, tapPoint)
      const cell = onPlate ? nearestSlot(onPlate.x, onPlate.z, [0, 1, 2, 3]) : undefined
      const inCell = (uid: number) => {
        const item = s.griddle.find((i) => i.uid === uid)
        return !!item && item.slot === cell
      }
      const hits = raycaster
        .intersectObjects([...hitTargets], false)
        .filter((h) => {
          const z = h.object.userData.zone as Zone
          return !(z.zone === 'item' && (z.uid === inHand || !inCell(z.uid)))
        })
      // the plate spot is on an item's footprint: that item, even if the ray slipped past its hit box
      if (onPlate && cell !== undefined) {
        const item = s.griddle.find((i) => i.slot === cell && i.uid !== inHand)
        if (item) {
          const [hx, hz] = footprint(item.kind)
          const [cx, cz] = SLOTS[cell]
          if (Math.abs(onPlate.x - cx) <= hx && Math.abs(onPlate.z - cz) <= hz) {
            const own = hits.find((h) => (h.object.userData.zone as Zone).zone === 'item')
            if (own) return Object.assign(own, { zone: own.object.userData.zone as Zone })
            const anyHit = hits.find((h) => (h.object.userData.zone as Zone).zone === 'griddle') ?? hits[0]
            if (anyHit) return Object.assign(anyHit, { point: onPlate.clone(), zone: { zone: 'item', uid: item.uid } as Zone })
          }
        }
      }
      // Hit boxes are generous (finger-sized), so at an oblique view a front box can cover the bin
      // behind it. Among the things hit (the plate excepted: items on it win), take the one whose
      // centre is closest to the ray, not the first box the ray enters.
      const targets = hits.filter((h) => (h.object.userData.zone as Zone).zone !== 'griddle')
      let h = hits[0]
      if (targets.length) {
        let best = Infinity
        for (const t of targets) {
          const d = raycaster.ray.distanceSqToPoint(t.object.getWorldPosition(center))
          if (d < best) {
            best = d
            h = t
          }
        }
      }
      return h ? Object.assign(h, { zone: h.object.userData.zone as Zone }) : null
    }
    const updateGhost = () => {
      raycaster.ray.intersectPlane(hoverPlane, pointer.ghost)
    }
    const surfacePoint = (out: Vector3) => raycaster.ray.intersectPlane(surfacePlane, out)

    const drop = (hit: ReturnType<typeof pick>, dragged: boolean) => {
      const s = game.getState()
      if (!s.held) return
      const z = hit?.zone
      if (z && (z.zone === 'griddle' || z.zone === 'item')) {
        const p = hit!.point
        const slot = nearestSlot(p.x, p.z, freeSlots(s))
        game.dispatch({ type: 'dropOnGriddle', slot })
        vibrate(8)
        return
      }
      if (z?.zone === 'board') {
        game.dispatch({ type: 'dropOnStack' })
        vibrate(8)
        return
      }
      if (z?.zone === 'trash') {
        game.dispatch({ type: 'trashHeld' })
        vibrate(14)
        return
      }
      if (dragged) game.dispatch({ type: 'cancelHeld' })
    }

    const stirAt = (uid: number, p: Vector3, length: number, tap = false) => {
      const s = game.getState()
      const item = s.griddle.find((i) => i.uid === uid)
      if (!item || item.kind !== 'egg') return
      const [cx, cz] = SLOTS[item.slot]
      const x = p.x - cx
      const z = p.z - cz
      if (x * x + z * z > 0.3 * 0.3) return
      game.dispatch({ type: 'stir', uid, x, z, length, tap })
      pointer.pokes.set(uid, Math.min(1, (pointer.pokes.get(uid) ?? 0) + (tap ? 0.45 : length * 6 + 0.12)))
    }

    /**
     * End the current gesture without acting on it: the release was never delivered (capture lost,
     * released outside the window / over the HUD, tab switched, touch cancelled). Whatever is in hand
     * stays in hand (tap-tap still works); the spatula goes away.
     */
    const abort = () => {
      const gesture = g.current
      if (!gesture) return
      g.current = null
      pointer.gesture = null
      pointer.stirring = null
      try {
        if (el.hasPointerCapture(gesture.id)) el.releasePointerCapture(gesture.id)
      } catch {
        /* pointer already gone */
      }
    }

    const onDown = (e: PointerEvent) => {
      if (pointer.locked) {
        // the camera is moving to another view: nothing under the finger is where it looks yet
        abort()
        return
      }
      if (g.current) {
        // a second finger while one is down: ignore it
        if (e.pointerType !== 'mouse' && g.current.id !== e.pointerId && el.hasPointerCapture(g.current.id)) return
        // otherwise the previous gesture is stale (its release never came): drop it, take this one
        abort()
      }
      setRay(e)
      updateGhost()
      pointer.active = true
      const s = game.getState()
      const gesture: Gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, mode: 'none', lastBuzz: 0 }
      g.current = gesture
      pointer.gesture = gesture
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        /* not an active pointer (synthetic event): the window-level release still ends the gesture */
      }
      if (s.phase === 'over') return // the next order can be prepped while one is packed
      const hit = pick()
      const z = hit?.zone
      if (!z) return

      if (z.zone === 'item') {
        const item = s.griddle.find((i) => i.uid === z.uid)
        if (!item) return
        if (item.kind === 'egg' && eggPhase(item.doneness) !== 'set' && !s.held) {
          gesture.mode = 'stir'
          gesture.uid = item.uid
          gesture.last = surfacePoint(new Vector3()) ?? undefined
          pointer.stirring = item.uid
          pointer.spatula.copy(hit!.point)
          return
        }
        if (s.held) {
          gesture.mode = s.held.from === 'griddle' && s.held.uid === item.uid ? 'reselect' : 'target'
          return
        }
        if (item.kind === 'sided' && !isReady(item)) {
          // not cooked on both faces yet: a tap flips it, a drag still picks it up
          gesture.mode = 'hamPress'
          gesture.uid = item.uid
          return
        }
        game.dispatch({ type: 'pickGriddle', uid: item.uid })
        gesture.mode = game.getState().held ? 'drag' : 'none'
        if (gesture.mode === 'drag') {
          pointer.pickedFromGriddle = true
          vibrate(8)
        }
        return
      }
      if (z.zone === 'source') {
        if (s.held?.from === 'source' && s.held.ingredient === z.ingredient) {
          gesture.mode = 'reselect'
          return
        }
        game.dispatch({ type: 'pickSource', ingredient: z.ingredient })
        gesture.mode = 'drag'
        vibrate(6)
        return
      }
      gesture.mode = 'target'
    }

    const onMove = (e: PointerEvent) => {
      setRay(e)
      updateGhost()
      pointer.active = true
      const gesture = g.current
      if (!gesture || gesture.id !== e.pointerId) return
      if (pointer.locked) return abort()
      if (!gesture.moved && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > DRAG_PX) {
        gesture.moved = true
        if (gesture.mode === 'hamPress') {
          game.dispatch({ type: 'pickGriddle', uid: gesture.uid! })
          pointer.pickedFromGriddle = true
          gesture.mode = 'drag'
        }
      }
      if (gesture.mode === 'stir' && gesture.uid !== undefined) {
        // Browsers merge the moves of one frame into a single event: replay all of them, so a fast
        // rub on a 120 Hz touch screen (or a slow frame) counts the whole path, not one jump.
        const events = e.getCoalescedEvents?.() ?? []
        for (const ce of events.length ? events : [e]) {
          setRay(ce)
          const p = surfacePoint(new Vector3())
          if (!p) continue
          pointer.spatula.copy(p)
          if (gesture.last) {
            // clamp: a jump (finger lifted and replaced, lost events) is not a stroke
            const len = Math.min(0.08, p.distanceTo(gesture.last))
            if (len > 0.002) stirAt(gesture.uid, p, len)
          }
          gesture.last = p
        }
        const now = performance.now()
        if (now - gesture.lastBuzz > 90) {
          vibrate(3)
          gesture.lastBuzz = now
        }
      }
    }

    const onUp = (e: PointerEvent) => {
      const gesture = g.current
      if (!gesture || gesture.id !== e.pointerId) return
      if (e.type === 'pointercancel') {
        abort()
        return
      }
      g.current = null
      pointer.gesture = null
      pointer.stirring = null
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      if (e.pointerType !== 'mouse') pointer.active = false
      setRay(e)
      updateGhost()
      const hit = pick()
      switch (gesture.mode) {
        case 'drag':
          // a tap on a bin / toast keeps it in hand (tap-tap); a drag drops it where released
          if (gesture.moved) drop(hit, true)
          break
        case 'hamPress':
          game.dispatch({ type: 'flip', uid: gesture.uid! })
          vibrate(10)
          break
        case 'stir':
          if (!gesture.moved) {
            const p = surfacePoint(new Vector3())
            if (p) {
              stirAt(gesture.uid!, p, 0, true)
              vibrate(5)
            }
          }
          break
        case 'target':
          if (game.getState().held) drop(hit, false)
          break
        case 'reselect':
          if (!gesture.moved) game.dispatch({ type: 'cancelHeld' })
          else drop(hit, true)
          break
        case 'none':
          if (!gesture.moved && !hit) game.dispatch({ type: 'cancelHeld' })
          break
      }
    }

    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !g.current) pointer.active = false
    }

    // capture lost before the release (it normally goes after pointerup, when no gesture is left)
    const onLostCapture = (e: PointerEvent) => {
      if (g.current?.id === e.pointerId) abort()
    }
    const onHidden = () => {
      if (document.visibilityState === 'hidden') abort()
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    el.addEventListener('lostpointercapture', onLostCapture)
    // on the window, so a release over the HUD or outside the canvas still ends the gesture
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('blur', abort)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      abort()
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('lostpointercapture', onLostCapture)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('blur', abort)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [gl, camera, raycaster, ndc, hoverPlane, surfacePlane, tapPlane, tapPoint, center])

  return <Spatula />
}

/** A small spatula that follows the finger while stirring the egg. */
function Spatula() {
  const ref = useRef<Group>(null)
  const tilt = useRef(0)
  useFrame((_, dt) => {
    const o = ref.current
    if (!o) return
    const on = pointer.stirring !== null
    o.visible = on
    if (!on) return
    o.position.lerp(new Vector3(pointer.spatula.x, SURFACE_Y + 0.012, pointer.spatula.z), Math.min(1, dt * 30))
    tilt.current += dt * 9
    o.rotation.set(0, Math.sin(tilt.current) * 0.15 + 0.5, 0)
  })
  return (
    <group ref={ref} visible={false}>
      {/* blade */}
      <mesh position={[0, 0.004, 0]} rotation-x={-0.12}>
        <boxGeometry args={[0.13, 0.006, 0.1]} />
        <meshStandardMaterial color="#c9ccd0" metalness={1} roughness={0.3} />
      </mesh>
      {/* neck + handle (mint, the shop accent) */}
      <mesh position={[0, 0.04, 0.09]} rotation-x={-0.7}>
        <boxGeometry args={[0.018, 0.008, 0.1]} />
        <meshStandardMaterial color="#c9ccd0" metalness={1} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.1, 0.16]} rotation-x={-0.7}>
        <boxGeometry args={[0.028, 0.026, 0.13]} />
        <meshStandardMaterial color="#7fd1b9" roughness={0.5} />
      </mesh>
    </group>
  )
}
