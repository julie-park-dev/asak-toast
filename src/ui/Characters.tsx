/**
 * The original characters in the HTML UI (never in the 3D scene): the customer of the current order next to the
 * ticket, and the boss on the end-of-shift card. Pixel art, drawn with nearest-neighbour scaling.
 * Every character blinks (idle ↔ blink) at a random 2–4 s interval.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { bossLine, CHARACTERS, customerAt, orderLine, reaction, type CharacterId, type Line, type Mood } from '../game/customers'
import type { OrderResult } from '../game/state'
import { game } from '../game/store'
import { useGame } from './useGame'
import { useT } from './useT'
import { lineText } from '../i18n/text'

const url = (id: CharacterId, frame: 'idle' | 'blink') => `${import.meta.env.BASE_URL}characters/${CHARACTERS[id].file}_${frame}.webp`

function useBlink() {
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const open = () => {
      setClosed(false)
      t = setTimeout(shut, 2000 + Math.random() * 2000)
    }
    const shut = () => {
      setClosed(true)
      t = setTimeout(open, 140)
    }
    t = setTimeout(shut, 600 + Math.random() * 2400)
    return () => clearTimeout(t)
  }, [])
  return closed
}

/** One character, `size` px square (the art's transparent margin is cropped by the box). */
export function Sprite({ id, size, className }: { id: CharacterId; size: number; className?: string }) {
  const closed = useBlink()
  const t = useT()
  return (
    <span className={`sprite ${className ?? ''}`} style={{ '--s': `${size}px` } as CSSProperties} role="img" aria-label={t.characters[id]}>
      <img src={url(id, 'idle')} alt="" draggable={false} style={{ visibility: closed ? 'hidden' : 'visible' }} />
      <img src={url(id, 'blink')} alt="" draggable={false} style={{ visibility: closed ? 'visible' : 'hidden' }} />
    </span>
  )
}

type Stage =
  | { mode: 'enter' | 'order'; index: number; line: Line }
  | { mode: 'react' | 'leave'; index: number; line: Line; mood: Mood }
  | null

const REACT_MS = 2200
const LEAVE_MS = 450
const ORDER_BUBBLE_MS = 3800

/** Where the stage sits: left of the ticket on a wide screen, under it on a narrow one. */
function useAnchor() {
  const [pos, setPos] = useState<{ style: CSSProperties; side: 'left' | 'below' }>({ style: { left: 8, top: 120 }, side: 'below' })
  useLayoutEffect(() => {
    const place = () => {
      const t = document.querySelector('.ticket')
      if (!t) return
      const r = t.getBoundingClientRect()
      const wide = window.innerWidth >= window.innerHeight && r.left >= 120
      setPos(
        wide
          ? { style: { right: window.innerWidth - r.left + 6, top: r.top }, side: 'left' }
          : { style: { left: r.left + 2, top: r.bottom - 4 }, side: 'below' },
      )
    }
    place()
    const ro = new ResizeObserver(place)
    const t = document.querySelector('.ticket')
    if (t) ro.observe(t)
    window.addEventListener('resize', place)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [])
  return pos
}

/**
 * The customer of the order being made: pops up with its order, reacts to what it gets
 * (happy: jumps, ok: nods, sad: bows its head), leaves, and the next customer comes in.
 */
export function CustomerStage() {
  const current = useGame((s) => s.current, Object.is)
  const served = useGame((s) => s.results.length, Object.is)
  const over = useGame((s) => s.phase === 'over', Object.is)
  const [stage, setStage] = useState<Stage>(null)
  const seen = useRef(-1)
  const anchor = useAnchor()
  const t = useT()

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (ms: number, f: () => void) => timers.push(setTimeout(f, ms))
    const enter = () => {
      const s = game.getState()
      if (s.phase === 'over' || customerAt(s.current) === null) return setStage(null)
      setStage({ mode: 'enter', index: s.current, line: orderLine(s.recipeId, Math.random) })
      later(ORDER_BUBBLE_MS, () => setStage((v) => (v && v.mode === 'enter' ? { ...v, mode: 'order' } : v)))
    }
    if (served === 0 || served < seen.current) {
      // a new shift
      seen.current = served
      enter()
    } else if (served > seen.current) {
      seen.current = served
      const results = game.getState().results
      // the customer at the counter reacts: the first new result (a time-up adds several at once)
      const r: OrderResult = results.find((x) => x.index === stageIndex(stage)) ?? results[results.length - 1]
      const { line, mood } = reaction(r, Math.random)
      setStage({ mode: 'react', index: r.index, line, mood })
      later(REACT_MS, () => setStage((v) => (v ? ({ ...v, mode: 'leave' } as Stage) : v)))
      later(REACT_MS + LEAVE_MS, enter)
    }
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [served, current === 0 && served === 0])

  if (!stage) return null
  const id = customerAt(stage.index)
  if (!id) return null
  const bubble = stage.mode !== 'order' && stage.mode !== 'leave'
  return (
    <div className="customer" data-side={anchor.side} style={anchor.style} aria-live="polite" data-over={over}>
      <div className="customer-fig" key={`${stage.index}`} data-mode={stage.mode} data-mood={'mood' in stage ? stage.mood : undefined}>
        <Sprite id={id} size={anchor.side === 'left' ? 84 : 60} />
      </div>
      {bubble && (
        <p className="bubble" key={`${stage.index}-${stage.mode}`}>
          {lineText(t, stage.line)}
        </p>
      )}
    </div>
  )
}

const stageIndex = (s: Stage) => (s ? s.index : -1)

/** The boss on the end card: pops up with a word about the shift. */
export function Boss({ results, trashed }: { results: readonly OrderResult[]; trashed: number }) {
  const t = useT()
  const [line] = useState(() => bossLine(results, trashed, Math.random))
  return (
    <div className="boss">
      <div className="boss-fig">
        <Sprite id="cheeseCat" size={78} />
      </div>
      <p className="bubble boss-bubble">{lineText(t, line)}</p>
    </div>
  )
}
