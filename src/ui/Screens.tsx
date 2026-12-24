/**
 * The screens around the game: loading (asset progress + the boss blinking), the title (name, how to
 * play, my best, the ranking, start), and the ranking list used by the title and the result card.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useProgress } from '@react-three/drei'
import type { RankRow } from '../game/ranking'
import { game } from '../game/store'
import { app, loadBest } from './app'
import { Sprite } from './Characters'
import { fetchTop, type TopReply } from './rankingApi'
import { startAudio } from '../audio/settings'
import { nicknameText } from '../i18n/text'
import { LangSwitch } from './LangSwitch'
import { SoundToggle } from './SoundToggle'
import { useT } from './useT'

export const useApp = () => useSyncExternalStore(app.subscribe, app.get)

export const fmtMs = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Loading: the models' download progress. Moves on to the title once the scene has rendered. */
export function LoadingScreen() {
  const { screen, sceneReady } = useApp()
  const { progress } = useProgress()
  const t = useT().loading
  const pct = sceneReady ? 100 : Math.min(99, Math.round(progress))
  useEffect(() => {
    if (screen !== 'loading' || !sceneReady) return
    const id = setTimeout(() => app.set({ screen: 'title' }), 350)
    return () => clearTimeout(id)
  }, [screen, sceneReady])
  if (screen !== 'loading') return null
  return (
    <div className="screen loading" role="status" aria-live="polite" aria-label={t.aria(pct)}>
      <Sprite id="cheeseCat" size={96} />
      <p className="loading-text">{t.text}</p>
      <div className="loading-bar" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="loading-pct">{pct}%</p>
    </div>
  )
}

export function TitleScreen() {
  const { screen } = useApp()
  const [board, setBoard] = useState(false)
  const t = useT()
  if (screen !== 'title') return null
  const best = loadBest()
  const start = () => {
    startAudio() // inside the tap: iOS Safari only lets audio start from a gesture
    game.dispatch({ type: 'restart' })
    app.set({ screen: 'game' })
  }
  return (
    <div className="screen title">
      <section className="title-card" aria-labelledby="game-title">
        <div className="card-tools">
          <LangSwitch />
          <SoundToggle />
        </div>
        <div className="title-head">
          <Sprite id="cheeseCat" size={72} />
          <div>
            <h1 id="game-title">{t.name}</h1>
            <p className="title-tagline">{t.title.tagline}</p>
          </div>
        </div>
        <ol className="title-controls">
          {t.title.controls.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <p className="title-best">
          <span>{t.title.best}</span>
          <strong>{best ? t.title.bestValue(fmtMs(best.timeMs), best.total, best.rankable) : t.title.noBest}</strong>
        </p>
        <div className="title-actions">
          <button onClick={() => setBoard(true)}>{t.title.ranking}</button>
          <button className="primary" onClick={start} autoFocus>
            {t.title.start}
          </button>
        </div>
      </section>
      {board && <LeaderboardDialog onClose={() => setBoard(false)} />}
    </div>
  )
}

function LeaderboardDialog({ onClose }: { onClose: () => void }) {
  const [reply, setReply] = useState<TopReply | null>(null)
  const t = useT()
  useEffect(() => {
    let live = true
    fetchTop().then((r) => live && setReply(r))
    return () => {
      live = false
    }
  }, [])
  return (
    <div className="result-backdrop" onClick={onClose}>
      <section className="result leaderboard" role="dialog" aria-label={t.ranking.title} onClick={(e) => e.stopPropagation()}>
        <h2>{t.ranking.title}</h2>
        <p className="rank-rule">{t.ranking.rule}</p>
        {!reply && <p className="rank-status">{t.ranking.loading}</p>}
        {reply && !reply.ok && <p className="rank-status">{t.errors[reply.error]}</p>}
        {reply?.ok && <RankList rows={reply.top} />}
        <button className="big" onClick={onClose}>
          {t.ranking.close}
        </button>
      </section>
    </div>
  )
}

export function RankList({ rows }: { rows: RankRow[] }) {
  const t = useT()
  if (rows.length === 0) return <p className="rank-status">{t.ranking.empty}</p>
  return (
    <ol className="rank-list">
      {rows.map((r) => (
        <li key={r.rank} data-mine={r.mine || undefined}>
          <span className="rank-no">{t.ranking.no(r.rank)}</span>
          <span className="rank-name">{nicknameText(t, r.nickname)}</span>
          <span className="rank-time">{fmtMs(r.timeMs)}</span>
          <span className="rank-total">{t.result.points(r.total)}</span>
        </li>
      ))}
    </ol>
  )
}
