import { game } from './game/store'
import { useGame } from './ui/useGame'
import { useT } from './ui/useT'

const SPEEDS = [1, 2, 4] as const

/** `?dev` only: timer speed (cooking and the clock both scale). */
export function DevPanel() {
  const t = useT()
  const speed = useGame((s) => s.speed, Object.is)
  return (
    <div className="dev-panel" role="group" aria-label={t.dev.speedAria}>
      <span>{t.dev.speed}</span>
      {SPEEDS.map((v) => (
        <button key={v} aria-pressed={speed === v} onClick={() => game.dispatch({ type: 'setSpeed', speed: v })}>
          {v}×
        </button>
      ))}
    </div>
  )
}
