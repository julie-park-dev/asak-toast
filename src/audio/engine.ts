/**
 * The sound engine: every sound is synthesised with Web Audio (no audio files). Loaded as its own chunk
 * after 시작 (see settings.ts). It follows the game store: each state change goes through `cuesFor`
 * (pure, tested) and the limiter, then plays here. Loops: the griddle sizzle (louder with more items,
 * fades out when the griddle is empty) and the spatula scrape (only while the egg is being rubbed).
 */
import { game } from '../game/store'
import { CueLimiter, cuesFor, sizzleLevel, type Cue } from './cues'

/** Overall volume when sound is on. */
export const MASTER_VOLUME = 0.5
const SIZZLE_MAX = 0.2
const SCRAPE_VOL = 0.16
/** The scrape stops this long after the last rub. */
const SCRAPE_HOLD_MS = 140

type Out = AudioNode

function noiseBuffer(ctx: BaseAudioContext, seconds: number) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}

/** Hiss plus random fat crackles, made once (3 s, looped). */
function sizzleBuffer(ctx: BaseAudioContext) {
  const sr = ctx.sampleRate
  const b = ctx.createBuffer(1, sr * 3, sr)
  const d = b.getChannelData(0)
  let env = 0
  const decay = Math.exp(-1 / (sr * 0.004))
  for (let i = 0; i < d.length; i++) {
    if (Math.random() < 55 / sr) env = 0.35 + Math.random() * 0.65
    const wobble = 0.75 + 0.25 * Math.sin((i / sr) * Math.PI * 2 * 0.7)
    d[i] = (Math.random() * 2 - 1) * (0.16 * wobble + env)
    env *= decay
  }
  return b
}

export function createEngine(ctx: AudioContext, initiallyOn: boolean) {
  let on = initiallyOn
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.ratio.value = 4
  comp.connect(ctx.destination)
  const master = ctx.createGain()
  master.gain.value = on ? MASTER_VOLUME : 0
  master.connect(comp)

  const noise = noiseBuffer(ctx, 1.5)

  // ---------------------------------------------------------------- one-shot helpers
  const env = (g: GainNode, t: number, vol: number, attack: number, dur: number) => {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  }

  function tone(t: number, f0: number, f1: number, dur: number, type: OscillatorType, vol: number, attack = 0.005, out: Out = master) {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9)
    env(g, t, vol, attack, dur)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + dur + 0.02)
    o.onended = () => g.disconnect()
  }

  function burst(t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1 = f0, q = 1, attack = 0.004) {
    const s = ctx.createBufferSource()
    s.buffer = noise
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur)
    const g = ctx.createGain()
    env(g, t, vol, attack, dur)
    s.connect(f).connect(g).connect(master)
    s.start(t, Math.random() * 0.8)
    s.stop(t + dur + 0.02)
    s.onended = () => g.disconnect()
  }

  const SYNTH: Record<Exclude<Cue, 'scrape'>, (t: number) => void> = {
    pick: (t) => {
      tone(t, 900, 620, 0.06, 'sine', 0.22)
      burst(t, 0.02, 0.05, 'highpass', 3500)
    },
    drop: (t) => {
      tone(t, 430, 250, 0.08, 'sine', 0.28)
      burst(t, 0.035, 0.07, 'bandpass', 1500, 1500, 1)
    },
    pour: (t) => {
      burst(t, 0.65, 0.3, 'bandpass', 600, 2800, 0.8, 0.03)
      burst(t + 0.05, 0.5, 0.08, 'highpass', 4500, 4500, 0.7, 0.05)
    },
    flip: (t) => {
      burst(t, 0.07, 0.32, 'bandpass', 2300, 1600, 1.2)
      tone(t, 170, 90, 0.09, 'sine', 0.3)
    },
    ready: (t) => {
      tone(t, 1319, 1319, 0.7, 'sine', 0.16, 0.004)
      tone(t, 2637, 2637, 0.35, 'sine', 0.05, 0.004)
    },
    burn: (t) => {
      tone(t, 740, 740, 0.08, 'square', 0.05, 0.003)
      tone(t + 0.13, 620, 620, 0.1, 'square', 0.05, 0.003)
    },
    trash: (t) => {
      tone(t, 120, 55, 0.2, 'sine', 0.4)
      burst(t, 0.2, 0.16, 'lowpass', 1200, 500)
    },
    pack: (t) => {
      for (let i = 0; i < 4; i++) burst(t + i * 0.075 + Math.random() * 0.02, 0.06, 0.08 + Math.random() * 0.05, 'highpass', 2600 + Math.random() * 1500, 2600, 0.6)
    },
    serve: (t) => {
      ;[1047, 1319, 1568].forEach((f, i) => {
        tone(t + i * 0.09, f, f, 0.65, 'sine', 0.15, 0.004)
        tone(t + i * 0.09, f * 2, f * 2, 0.3, 'triangle', 0.03, 0.004)
      })
    },
    customer: (t) => tone(t, 480, 1050, 0.13, 'sine', 0.2, 0.004),
    tick: (t) => tone(t, 1700, 1700, 0.03, 'square', 0.03, 0.002),
    tickUrgent: (t) => {
      tone(t, 2300, 2300, 0.04, 'square', 0.045, 0.002)
      tone(t, 1150, 1150, 0.05, 'sine', 0.06, 0.002)
    },
    finishGreat: (t) => {
      ;[523, 659, 784].forEach((f, i) => tone(t + i * 0.12, f, f, 0.35, 'triangle', 0.18))
      tone(t + 0.36, 1047, 1047, 0.9, 'triangle', 0.2)
      tone(t + 0.36, 1319, 1319, 0.9, 'sine', 0.07)
    },
    finishGood: (t) => {
      tone(t, 784, 784, 0.3, 'triangle', 0.17)
      tone(t + 0.16, 1047, 1047, 0.7, 'triangle', 0.18)
    },
    finishSad: (t) => {
      tone(t, 392, 370, 0.35, 'triangle', 0.17)
      tone(t + 0.32, 330, 277, 0.75, 'triangle', 0.17)
    },
    ranked: (t) => {
      ;[1047, 1319, 1568, 2093].forEach((f, i) => tone(t + i * 0.065, f, f, 0.4, 'sine', 0.13, 0.003))
    },
  }

  // ---------------------------------------------------------------- loops
  function loop(buffer: AudioBuffer, ...nodes: AudioNode[]) {
    const s = ctx.createBufferSource()
    s.buffer = buffer
    s.loop = true
    const g = ctx.createGain()
    g.gain.value = 0
    let n: AudioNode = s
    for (const x of nodes) n = n.connect(x)
    n.connect(g).connect(master)
    s.start()
    return g
  }
  const filter = (type: BiquadFilterType, f: number, q = 0.7) => {
    const x = ctx.createBiquadFilter()
    x.type = type
    x.frequency.value = f
    x.Q.value = q
    return x
  }
  const sizzle = loop(sizzleBuffer(ctx), filter('highpass', 1700), filter('lowpass', 9000))
  const scrapeFilter = filter('bandpass', 950, 2.2)
  const scrape = loop(noise, scrapeFilter)
  let lastScrape = -1e9
  let scrapeTimer = 0

  function setSizzle(items: number) {
    const target = sizzleLevel(items) * SIZZLE_MAX
    sizzle.gain.setTargetAtTime(target, ctx.currentTime, target > 0 ? 0.15 : 0.45) // slow fade-out
  }

  function scrapeNow() {
    lastScrape = performance.now()
    scrape.gain.setTargetAtTime(SCRAPE_VOL, ctx.currentTime, 0.02)
    scrapeFilter.frequency.setTargetAtTime(800 + Math.random() * 500, ctx.currentTime, 0.03)
    if (!scrapeTimer)
      scrapeTimer = window.setInterval(() => {
        if (performance.now() - lastScrape < SCRAPE_HOLD_MS) return
        scrape.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
        clearInterval(scrapeTimer)
        scrapeTimer = 0
      }, 50)
  }

  // ---------------------------------------------------------------- follow the game
  const limiter = new CueLimiter()
  /** The last sounds actually played (for ?dev checks: window.__sound). */
  const played: Cue[] = []
  function play(cue: Cue) {
    if (!on || ctx.state !== 'running') return
    if (cue === 'scrape') {
      if (played.at(-1) !== 'scrape') played.push(cue)
      return scrapeNow()
    }
    if (!limiter.allow(cue, performance.now())) return
    SYNTH[cue](ctx.currentTime + 0.005)
    played.push(cue)
    if (played.length > 200) played.splice(0, 100)
  }

  let prev = game.getState()
  setSizzle(prev.griddle.length)
  game.subscribe(() => {
    const next = game.getState()
    for (const c of cuesFor(prev, next)) play(c)
    if (next.griddle.length !== prev.griddle.length) setSizzle(next.griddle.length)
    prev = next
  })

  // a hidden tab is silent (the context stops), and picks up again when it comes back
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void ctx.suspend()
    else if (on) void ctx.resume()
  })

  return {
    play,
    debug: () => ({ state: ctx.state, played: [...played], sizzle: +sizzle.gain.value.toFixed(3), scrape: +scrape.gain.value.toFixed(3) }),
    setOn(v: boolean) {
      on = v
      master.gain.setTargetAtTime(v ? MASTER_VOLUME : 0, ctx.currentTime, 0.03)
      if (v && document.visibilityState === 'visible') void ctx.resume()
    },
  }
}
