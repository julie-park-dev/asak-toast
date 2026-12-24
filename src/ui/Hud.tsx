/**
 * HTML overlay: order ticket + next-order preview (top band), hint + actions (bottom), messages,
 * the per-order result toast, and the end-of-shift result card.
 * Reads the game through `useGame` selectors that change rarely (never per frame).
 */
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { view, VIEWS } from '../scene/view'
import { Boss, CustomerStage, Sprite } from './Characters'
import { customerAt } from '../game/customers'
import { INGREDIENTS } from '../game/ingredients'
import { EGG, eggPhase, squareness } from '../game/cooking'
import { getRecipe } from '../game/recipes'
import { game } from '../game/store'
import { isReady, nextOrder, SHIFT, shiftScore, type GameState, type OrderResult } from '../game/state'
import { IngredientIcon } from './icons'
import { GAME } from '../game/config'
import { checkNickname, isRankable, type RankRow } from '../game/ranking'
import { tutorialStep } from '../game/tutorial'
import { markTutorialDone, saveBest, tutorialDone } from './app'
import { submitScore } from './rankingApi'
import { playCue, unlockAudio } from '../audio/settings'
import { SettingsMenu } from './SettingsMenu'
import { SoundToggle } from './SoundToggle'
import { RankList, useApp } from './Screens'
import { useGame } from './useGame'
import { useT } from './useT'
import type { Dict } from '../i18n'
import { messageText, reasonText } from '../i18n/text'
import type { ErrorCode, Message } from '../game/text'

const dispatch = game.dispatch
export const newShift = () => {
  unlockAudio()
  dispatch({ type: 'restart' })
}

function fmtTime(t: number) {
  const s = Math.max(0, Math.floor(t))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function Hud() {
  const { screen } = useApp()
  if (screen !== 'game') return null
  return (
    <>
      <OrderTicket />
      <BottomBar />
      <MessageToast />
      <OrderToast />
      <CustomerStage />
      <ViewButton />
      <ShiftResult />
    </>
  )
}

function OrderTicket() {
  const t = useT()
  const recipe = getRecipe(useGame((s) => s.recipeId, Object.is))
  const placed = useGame((s) => s.stack.map((l) => l.ingredient))
  const no = useGame((s) => Math.min(s.current, s.orders.length - 1) + 1, Object.is)
  const left = useGame((s) => Math.ceil(SHIFT.timeLimit - s.elapsed), Object.is)
  const next = useGame(nextOrder, Object.is)
  const nextCustomer = useGame((s) => customerAt(s.current + 1), Object.is)
  const over = useGame((s) => s.phase === 'over', Object.is)
  if (over) return null
  return (
    <section className="ticket" aria-label={t.ticket.aria}>
      <header>
        <span className="ticket-no">
          {t.ticket.order(no, SHIFT.orders)}
        </span>
        <strong className="ticket-name">{t.recipes[recipe.id]}</strong>
        <span className="ticket-time" data-low={left <= 30} aria-label={t.ticket.timeLeft}>
          {fmtTime(left)}
        </span>
        <SoundToggle />
        <SettingsMenu />
      </header>
      <ol className="ticket-layers" aria-label={t.ticket.layers} style={{ '--n': recipe.layers.length } as CSSProperties}>
        {recipe.layers.map((id, i) => {
          const got = placed[i]
          const state = got === undefined ? (i === placed.length ? 'next' : 'todo') : got === id ? 'ok' : 'wrong'
          return (
            <li key={i} data-state={state} title={t.ingredients[id].name}>
              <IngredientIcon id={id} />
              <span>{t.ingredients[id].short}</span>
            </li>
          )
        })}
      </ol>
      {next && <NextPreview recipeId={next} customer={nextCustomer} />}
    </section>
  )
}

/** The order after this one, small: so its things can go on the griddle early. */
function NextPreview({ recipeId, customer }: { recipeId: string; customer: ReturnType<typeof customerAt> }) {
  const t = useT()
  const r = getRecipe(recipeId)
  const cooked = [...new Set(r.layers.filter((id) => INGREDIENTS[id].cook))]
  return (
    <aside className="ticket-next" aria-label={t.ticket.nextAria(t.recipes[r.id])}>
      <span className="ticket-next-label">{t.ticket.next}</span>
      {customer && <Sprite id={customer} size={22} className="ticket-next-face" />}
      <span className="ticket-next-name">{t.recipes[r.id]}</span>
      <span className="ticket-next-icons" title={t.ticket.cookEarly}>
        {cooked.map((id) => (
          <IngredientIcon key={id} id={id} size={16} />
        ))}
      </span>
    </aside>
  )
}

/** The one-line hint, picked from the current situation. */
function hintFor(s: GameState, t: Dict): string {
  const h = t.hint
  if (s.phase === 'over') return ''
  if (s.phase === 'packed') return h.packed
  if (s.held) {
    if (s.held.from === 'source') {
      const id = s.held.ingredient
      const { name } = t.ingredients[id]
      if (id === 'egg') return h.heldEgg(name)
      if (id === 'friedEgg') return h.heldFriedEgg
      if (INGREDIENTS[id].cook) return h.heldCooked(name)
      return h.heldRaw(name)
    }
    return h.heldFromGriddle
  }
  const egg = s.griddle.find((g) => g.kind === 'egg')
  if (egg?.kind === 'egg' && egg.setting !== null && eggPhase(egg.doneness) !== 'set') return h.eggSetting
  if (egg?.kind === 'egg' && eggPhase(egg.doneness) === 'curd' && squareness(egg.shape) < EGG.squareFull)
    return h.eggCurd
  if (egg?.kind === 'egg' && eggPhase(egg.doneness) === 'liquid') return h.eggLiquid
  const ready = s.griddle.find(isReady)
  if (ready) {
    const what =
      ready.kind === 'toast'
        ? h.readyToast
        : ready.kind === 'sided'
          ? h.readySided(t.ingredients[ready.ingredient].name)
          : ready.kind === 'fried'
            ? h.readyFried
            : h.readyEgg
    return h.ready(what)
  }
  const sided = s.griddle.find((g) => g.kind === 'sided')
  if (sided) return h.sided(t.ingredients[sided.ingredient].name)
  if (s.griddle.length > 0) return h.cooking
  if (s.stack.length === 0 && s.current === 0) return h.start
  return h.stack
}

/** The first-order walkthrough (first shift on this device only). null when it is not showing. */
function useTutorial() {
  const step = useGame(tutorialStep, Object.is)
  const [done, setDone] = useState(tutorialDone)
  useEffect(() => {
    if (!done && step === null) {
      markTutorialDone()
      setDone(true)
    }
  }, [done, step])
  const skip = () => {
    markTutorialDone()
    setDone(true)
  }
  return done || step === null ? null : { step, skip }
}

function BottomBar() {
  const t = useT()
  const hint = useGame((s) => hintFor(s, t), Object.is)
  const tutorial = useTutorial()
  const v = useGame((s) => ({
    phase: s.phase,
    held: s.held ? (s.held.from === 'source' ? t.ingredients[s.held.ingredient].name : t.held.fromGriddle) : null,
    heldFromGriddle: s.held?.from === 'griddle',
    stack: s.stack.length,
  }))
  if (v.phase === 'over') return null
  return (
    <div className="bottombar">
      {tutorial ? (
        <p className="hint tutorial" role="status">
          <span className="held-chip">
            {t.tutorial.label(tutorial.step + 1, t.tutorial.steps.length)}
          </span>
          {t.tutorial.steps[tutorial.step]}
          <button className="tutorial-skip" onClick={tutorial.skip}>
            {t.tutorial.skip}
          </button>
        </p>
      ) : (
        <p className="hint" role="status">
          {v.held && <span className="held-chip">{t.held.chip(v.held)}</span>}
          {hint}
        </p>
      )}
      <div className="actions">
        {v.held && (
          <button onClick={() => dispatch(v.heldFromGriddle ? { type: 'trashHeld' } : { type: 'cancelHeld' })}>
            {v.heldFromGriddle ? t.actions.trash : t.actions.putBack}
          </button>
        )}
        {v.phase === 'playing' && v.stack > 0 && <button onClick={() => dispatch({ type: 'popStack' })}>{t.actions.popTop}</button>}
        {v.phase === 'playing' && (
          <button className="primary" disabled={v.stack === 0} onClick={() => dispatch({ type: 'pack' })}>
            {t.actions.pack}
          </button>
        )}
        {v.phase === 'packed' && (
          <button className="primary" onClick={() => dispatch({ type: 'serve' })}>
            {t.actions.serve}
          </button>
        )}
      </div>
    </div>
  )
}

function MessageToast() {
  const t = useT()
  const msg = useGame((s) => s.message)
  const [shown, setShown] = useState<Message | null>(null)
  useEffect(() => {
    if (!msg) return
    setShown(msg.say)
    const id = setTimeout(() => setShown(null), 2400)
    return () => clearTimeout(id)
  }, [msg])
  if (!shown) return null
  return <div className="toast-msg">{messageText(t, shown)}</div>
}

/** After each order: a short toast with its score and the biggest deduction. */
function OrderToast() {
  const t = useT()
  const last = useGame((s) => (s.results.length ? s.results[s.results.length - 1] : null), Object.is)
  const over = useGame((s) => s.phase === 'over', Object.is)
  const [shown, setShown] = useState<OrderResult | null>(null)
  useEffect(() => {
    if (!last || last.timedOut) return
    setShown(last)
    const id = setTimeout(() => setShown(null), 2600)
    return () => clearTimeout(id)
  }, [last])
  if (!shown || over) return null
  return (
    <div className="order-toast" role="status" key={shown.index}>
      <span className="order-toast-no">{t.result.order(shown.index + 1)}</span>
      <strong>{t.recipes[shown.recipeId]}</strong>
      <span className="order-toast-score" data-grade={grade(shown.total)}>
        {t.result.points(shown.total)}
      </span>
      <span className="order-toast-reason">{reasonText(t, shown.reason)}</span>
    </div>
  )
}

const grade = (n: number) => (n >= 90 ? 'great' : n >= 70 ? 'good' : n >= 50 ? 'meh' : 'bad')

/** End of the shift: every order's score and reason, the total, the time used, and a button for another shift. */
function ShiftResult() {
  const t = useT()
  const over = useGame((s) => s.phase === 'over', Object.is)
  const results = useGame((s) => s.results, Object.is)
  const elapsed = useGame((s) => s.elapsed, Object.is)
  const trashed = useGame((s) => s.trashed, Object.is)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!over) {
      setVisible(false)
      return
    }
    const id = setTimeout(() => setVisible(true), 2600) // let the last customer react and leave
    return () => clearTimeout(id)
  }, [over])
  if (!over || !visible) return null
  const { total, max, penalty } = shiftScore({ results, trashed })
  const rankable = isRankable(results)
  const served = results.filter((r) => !r.timedOut).length
  return (
    <div className="result-backdrop">
      <section className="result" role="dialog" aria-label={t.result.aria}>
        <Boss results={results} trashed={trashed} />
        <header>
          <span>{t.result.served(served, SHIFT.orders)}</span>
          <strong className="score">
            {total}
            <small>/{max}</small>
          </strong>
          <span className="verdict">{t.result.verdict[grade(total / SHIFT.orders)]}</span>
        </header>
        <ol className="shift-orders">
          {results.map((r) => (
            <li key={r.index} data-grade={r.timedOut ? 'bad' : grade(r.total)}>
              <span className="shift-no">{r.index + 1}</span>
              <span className="shift-name">
                {t.recipes[r.recipeId]}
                <small>{reasonText(t, r.reason)}</small>
              </span>
              <span className="shift-time">{r.timedOut && r.time === 0 ? t.result.noTime : fmtTime(r.time)}</span>
              <strong className="shift-score">{r.total}</strong>
            </li>
          ))}
        </ol>
        <p className="shift-total">
          <span>{t.result.trashed(trashed)}</span>
          <strong>{penalty ? t.result.penalty(penalty) : t.result.noPenalty}</strong>
        </p>
        <p className="shift-total">
          <span>{t.result.time}</span>
          <strong>
            {fmtTime(elapsed)} / {fmtTime(SHIFT.timeLimit)}
          </strong>
        </p>
        <ShiftRecord total={total} timeMs={Math.round(elapsed * 1000)} rankable={rankable} />
        {rankable ? (
          <RankingEntry results={results} trashed={trashed} timeMs={Math.round(elapsed * 1000)} />
        ) : (
          <p className="rank-note">{t.result.notRankable}</p>
        )}
        <button className="primary big" onClick={newShift}>
          {t.result.again}
        </button>
      </section>
    </div>
  )
}

/** Bottom-left: cycles the camera presets (내려다보기 → 가게 시점 → 조립대). */
function ViewButton() {
  const t = useT()
  const id = useSyncExternalStore(view.subscribe, view.get)
  const next = VIEWS[(VIEWS.indexOf(id) + 1) % VIEWS.length]
  return (
    <button className="view-btn" onClick={view.next} aria-label={t.view.aria(t.views[id], t.views[next])} data-view={id}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4 8h3l2-2h6l2 2h3v11H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <span>{t.views[id]}</span>
    </button>
  )
}

/** Saves the shift to "my best" (localStorage) once, and says so when it is a new best. */
function ShiftRecord({ total, timeMs, rankable }: { total: number; timeMs: number; rankable: boolean }) {
  const t = useT()
  const [isNew] = useState(() => saveBest({ timeMs, total, rankable, at: Date.now() }))
  return isNew ? <p className="best-chip">{t.result.newBest}</p> : null
}

type EntryState = { kind: 'form'; error: ErrorCode | null } | { kind: 'sending' } | { kind: 'done'; rank: number; top: RankRow[] }

/** A ranking-quality shift: nickname → 등록 → "지금 N위" + ranks 1–10 with mine highlighted. */
function RankingEntry({ results, trashed, timeMs }: { results: readonly OrderResult[]; trashed: number; timeMs: number }) {
  const t = useT()
  const [name, setName] = useState('')
  const [st, setSt] = useState<EntryState>({ kind: 'form', error: null })
  const check = checkNickname(name)
  const send = async () => {
    if (!check.ok) return
    setSt({ kind: 'sending' })
    const r = await submitScore({ nickname: check.value, timeMs, orders: results.map((x) => x.total), trashed, version: GAME.version })
    setSt(r.ok ? { kind: 'done', rank: r.rank, top: r.top } : { kind: 'form', error: r.error })
    if (r.ok) playCue('ranked')
  }
  if (st.kind === 'done') {
    const [before, rank, after] = t.ranking.now(st.rank)
    return (
      <div className="rank-entry">
        <p className="rank-now">
          {before}
          <strong>{rank}</strong>
          {after}
        </p>
        <RankList rows={st.top} />
      </div>
    )
  }
  return (
    <form
      className="rank-entry"
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <label htmlFor="nickname">{t.ranking.entry}</label>
      <div className="rank-form">
        <input
          id="nickname"
          value={name}
          maxLength={10}
          autoComplete="nickname"
          placeholder={t.ranking.placeholder}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={!check.ok}
          disabled={st.kind === 'sending'}
        />
        <button className="primary" type="submit" disabled={!check.ok || st.kind === 'sending'}>
          {st.kind === 'sending' ? t.ranking.sending : t.ranking.send}
        </button>
      </div>
      <p className="rank-status" role="status">
        {!check.ok ? t.errors[check.error] : st.kind === 'form' && st.error ? t.errors[st.error] : t.ranking.rules}
      </p>
    </form>
  )
}
