// Plays a whole shift (the fixed 5 orders) — the first two orders fully with real input (CDP touch on mobile, mouse on desktop) and saves a frame
// at each beat; the other three mix real taps (in each camera view) with dev dispatches. Game time is
// advanced with the dev hook (`?dev` exposes window.__game), so the run is deterministic even on slow
// software GL. It also checks the customers, the bin, the views and the end-of-shift card.
//
//   npm run build && npx wrangler pages dev dist --d1 DB=asak-toast-local --port 8788 --compatibility-date=2026-05-01
//   node --experimental-websocket scripts/playthrough.mjs http://127.0.0.1:8788/ mobile out/frames [ko|en] [390x844]
// At every frame it also checks the texts: nothing cut off or outside the screen, and in English no
// Korean left. After order 2 the language is switched in the settings and back, and the game must not change.
// (with `npm run preview` instead there is no ranking API: the run then checks the "offline" message.)
//
// Then e.g. ffmpeg turns the frames into the GIF (see README).
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { constants, setPriority, tmpdir } from 'node:os'
import { join } from 'node:path'

const URL_BASE = process.argv[2] ?? 'http://127.0.0.1:4179/'
const MODE = process.argv[3] ?? 'mobile'
const OUT = process.argv[4] ?? 'docs/screenshots/frames'
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const LANG = process.argv[5] ?? 'ko'
const [W, H] = (process.argv[6] ?? (MODE === 'mobile' ? '390x844' : '1280x720')).split('x').map(Number)
const PORT = Number(process.env.PORT ?? 9334) // set another one to run several at once
const DEVICE = { width: W, height: H, scale: 1, mobile: MODE === 'mobile' }
/** The texts this script looks for. */
const T = {
  ko: {
    title: '아삭 토스트 | 3D 토스트 가게 게임', name: '아삭 토스트', best: '내 최고 기록', ranking: '랭킹 보기', board: '전체 랭킹', close: '닫기', start: '시작',
    guide: '안내', pack: '포장하기', serve: '내기', waste: ['버린 재료 3개', '-6점'], newBest: '최고 기록', blocked: '쓸 수 없는 말', send: '등록',
    ranked: /위예요/, offline: /랭킹을 불러오지 못했어요/, empty: /기록이 없어요/, again: '다시 하기',
  },
  en: {
    title: 'Asak Toast | 3D Toast Shop Game', name: 'Asak Toast', best: 'My best', ranking: 'Leaderboard', board: 'Leaderboard', close: 'Close', start: 'Start',
    guide: 'Guide', pack: 'Wrap', serve: 'Serve', waste: ['Trashed: 3', '-6 pts'], newBest: 'personal best', blocked: "can't use", send: 'Submit',
    ranked: /You're #\d+!/, offline: /Couldn't load the leaderboard/, empty: /No records yet/, again: 'Try again',
  },
}[LANG]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tg-play-'))}`,
  // GPU=1 draws on the graphics card (light on the CPU); the default needs none (same picture everywhere)
  ...(process.env.GPU ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  '--hide-scrollbars',
  'about:blank',
])
setPriority(chrome.pid, constants.priority.PRIORITY_LOW) // software GL uses every core it gets: stay out of the way (child processes inherit it)

let frame = 0
try {
  let target
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200)
    target = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      .then((r) => r.json())
      .then((l) => l.find((t) => t.type === 'page'))
      .catch(() => undefined)
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r, { once: true }))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data)
    if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg)
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id
      pending.set(n, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)))
      ws.send(JSON.stringify({ id: n, method, params }))
    })
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed')
    return r.result.value
  }

  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(OUT, { recursive: true })
  await send('Emulation.setDeviceMetricsOverride', {
    width: DEVICE.width,
    height: DEVICE.height,
    deviceScaleFactor: DEVICE.scale,
    mobile: DEVICE.mobile,
  })
  await send('Emulation.setTouchEmulationEnabled', { enabled: DEVICE.mobile, maxTouchPoints: DEVICE.mobile ? 5 : 1 })
  await send('Page.navigate', { url: URL_BASE + '?dev&lang=' + LANG })
  await sleep(7000)
  // the frames show what players see: the dev speed buttons float on their own layer, so hiding them moves nothing
  await ev(`document.head.insertAdjacentHTML('beforeend', '<style>.dev-panel { display: none !important }</style>')`)

  // ---------------------------------------------------------------- helpers
  const labels = []
  const textProblems = []
  // Texts that are cut off or outside the screen, or in the wrong language. The gauges float over
  // the griddle and follow the camera, so for them only the text inside the box counts.
  const badTexts = () =>
    ev(`(() => {
      const bad = []
      const user = (e) => e.closest('.rank-name') // players' own names
      for (const e of document.querySelectorAll('#root *')) {
        const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim())
        if (!own.length || e.closest('.dev-panel, [hidden]') || getComputedStyle(e).visibility === 'hidden') continue
        const text = own.map((n) => n.data).join('')
        const range = document.createRange()
        range.setStart(own[0], 0); range.setEnd(own[own.length - 1], own[own.length - 1].length)
        const r = range.getBoundingClientRect()
        if (!r.width) continue
        const gauge = e.closest('.gauge')
        if (!gauge && (r.left < -0.5 || r.right > innerWidth + 0.5)) bad.push('off screen: ' + text)
        const box = (gauge && !e.closest('.gauge-callout') ? gauge : e.closest('button, .ticket, .order-toast, .result, .title-card, .bubble, .hint, .toast-msg'))
        if (box) {
          const b = box.getBoundingClientRect()
          if (r.left < b.left - 0.5 || r.right > b.right + 0.5) bad.push('out of its box: ' + text)
        }
        if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !user(e)) bad.push('cut off: ' + text)
        if (${JSON.stringify(LANG)} === 'en' && !user(e) && /[가-힣]/.test(text)) bad.push('Korean: ' + text)
      }
      if (${JSON.stringify(LANG)} === 'en') for (const e of document.querySelectorAll('[aria-label], [title], [placeholder]'))
        for (const a of ['aria-label', 'title', 'placeholder']) if (/[가-힣]/.test(e.getAttribute(a) ?? '')) bad.push(a + ': ' + e.getAttribute(a))
      const t = document.querySelector('.ticket')?.getBoundingClientRect()
      const cells = [...document.querySelectorAll('.ticket-layers li')].map((e) => e.getBoundingClientRect())
      cells.forEach((c, i) => { if (i && c.left < cells[i - 1].right - 0.5) bad.push('ticket layers overlap at ' + i) })
      const head = [...document.querySelectorAll('.ticket header > *')].map((e) => e.getBoundingClientRect())
      head.forEach((c, i) => { if ((i && c.left < head[i - 1].right - 0.5) || c.right > t.right) bad.push('ticket header overlaps at ' + i) })
      const [h, tools] = ['#game-title', '.card-tools'].map((q) => {
        const e = document.querySelector(q)
        if (!e) return null
        const r = document.createRange() // the content, not the full-width box
        r.selectNodeContents(e)
        return r.getBoundingClientRect()
      })
      if (h && h.right > tools.left && h.left < tools.right && h.bottom > tools.top && h.top < tools.bottom) bad.push('the buttons cover the name')
      return [...new Set(bad)]
    })()`)
  const snap = async (label, hold = 1) => {
    await sleep(350)
    const bad = await badTexts()
    if (bad.length) console.log(`  TEXT ${W}px, ${label}: ${bad.join(' | ')}`)
    textProblems.push(...bad)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    labels.push(`${String(frame).padStart(3, '0')} ${label}`)
    for (let i = 0; i < hold; i++) writeFileSync(join(OUT, `${String(frame++).padStart(3, '0')}.png`), Buffer.from(data, 'base64'))
    writeFileSync(join(OUT, 'labels.txt'), labels.join('\n') + '\n')
    console.log(`frame ${frame - 1}: ${label}`)
  }
  const L = await ev('window.__layout')
  const Y = L.surfaceY
  const CT = Y - 0.17 // counter top
  const px = (x, y, z) => ev(`window.__project(${x}, ${y}, ${z})`)
  const src = (ing) => {
    const s = L.sources.find((v) => v.ingredient === ing)
    return px(s.x, CT + 0.08, s.z)
  }
  const slot = (i) => px(L.slots[i][0], Y + 0.02, L.slots[i][1])
  const board = () => px(L.board.x, CT + 0.06, L.board.z)
  const state = () => ev('JSON.parse(JSON.stringify(window.__game.getState()))')
  const advanceTo = async (t) => {
    const s = await state()
    if (t > s.elapsed) await ev(`window.__game.dispatch({ type: 'tick', dt: ${t - s.elapsed} })`)
  }
  const button = (text) =>
    ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)}); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)

  const down = ([x, y]) =>
    DEVICE.mobile
      ? send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      : send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
  const move = ([x, y]) =>
    DEVICE.mobile
      ? send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
      : send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 })
  const up = ([x, y]) =>
    DEVICE.mobile
      ? send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      : send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
  const hover = ([x, y]) => (DEVICE.mobile ? Promise.resolve() : send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }))
  const tap = async (p) => {
    await hover(p)
    await down(p)
    await sleep(40)
    await up(p)
    await sleep(120)
  }
  const drag = async (a, b, steps = 8, snapMid) => {
    await hover(a)
    await down(a)
    for (let i = 1; i <= steps; i++) {
      await move([a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps])
      await sleep(30)
      if (snapMid && i === Math.round(steps * 0.6)) await snapMid()
    }
    await up(b)
    await sleep(150)
  }
  const center = (sel) =>
    ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
  const trash = () => px(L.trash.x, CT + 0.12, L.trash.z)
  const dispatch = (a) => ev(`window.__game.dispatch(${JSON.stringify(a)})`)
  const setView = async (id) => {
    for (let i = 0; i < 3 && (await ev('window.__view.get()')) !== id; i++) {
      await tap(await center('.view-btn'))
      await sleep(800) // the 0.5 s ease (input is locked meanwhile)
    }
    expect((await ev('window.__view.get()')) === id && !(await ev('window.__pointer.locked')), `view ${id}`)
  }
  const expect = (cond, msg) => {
    if (!cond) throw new Error('check failed: ' + msg)
  }

  // ---------------------------------------------------------------- loading → title → start
  // each run looks like a new player to the local rate limit (Cloudflare sets this header itself in production)
  await send('Network.enable')
  await send('Network.setExtraHTTPHeaders', { headers: { 'CF-Connecting-IP': `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } })
  expect(!(await ev(`!!document.querySelector('.loading')`)) && (await ev(`!!document.querySelector('.title-card')`)), 'loading done, title screen up')
  const titleText = await ev(`document.querySelector('.title-card').innerText`)
  expect(titleText.includes(T.name) && titleText.includes(T.best) && titleText.includes(T.ranking), 'title: name, my best, ranking button')
  expect((await ev('document.title')) === T.title && (await ev('document.documentElement.lang')) === LANG, 'page title and <html lang>')
  await snap('title screen', 3)
  await tap(await button(T.ranking))
  let board0 = ''
  const listed = () => T.empty.test(board0) || T.offline.test(board0) || /\d:\d\d/.test(board0)
  for (let i = 0; i < 40 && !listed(); i++) {
    await sleep(250)
    board0 = await ev(`document.querySelector('.leaderboard')?.innerText ?? ''`)
  }
  expect(board0.includes(T.board) && listed(), 'ranking dialog opens (list or offline message)')
  await snap('ranking dialog')
  await tap(await button(T.close))
  expect(await ev(`!!document.querySelector('.title-card .sound-btn')`), 'title: sound toggle')
  await tap(await button(T.start))
  expect((await ev('window.__app.get().screen')) === 'game', 'start → game')
  expect(await ev(`!!document.querySelector('.ticket .sound-btn')`), 'game: sound toggle by the timer')

  // ---------------------------------------------------------------- the order
  // the script owns the clock (deterministic on slow software GL); restart so t = 0 now
  await ev("window.__clockPaused = true; window.__game.dispatch({ type: 'restart' })")
  const hintText = () => ev(`document.querySelector('.hint')?.innerText ?? ''`)
  expect((await hintText()).includes(T.guide + ' 1/6'), 'first shift: walkthrough step 1')

  let s0
  // --- regression: after stirring, the spatula goes away and the very next tap picks the toast next
  // to the egg (it used to stay in "stir" and swallow every later tap) ---
  {
    await tap(await src('bread'))
    await tap(await slot(1))
    await drag(await src('egg'), await slot(3))
    await advanceTo(2.5)
    const eg = (await state()).griddle.find((g) => g.kind === 'egg')
    const [qx, qz] = L.slots[3]
    const at = (a) => px(qx + Math.cos(a) * 0.1, Y + 0.02, qz + Math.sin(a) * 0.1)
    await down(await at(0))
    for (let k = 1; k <= 24; k++) await move(await at((k / 24) * Math.PI * 2))
    expect((await ev('window.__pointer.stirring')) === eg.uid, 'spatula shown while stirring')
    await up(await at(0))
    await sleep(100)
    expect((await ev('window.__pointer.stirring')) === null && (await ev('window.__pointer.gesture')) === null, 'spatula gone right after release')
    await snap('stirred and released: spatula gone')
    await tap(await slot(1)) // the toast right behind the egg, the very next tap
    s0 = await state()
    expect(s0.held?.from === 'griddle' && s0.griddle.find((g) => g.uid === s0.held.uid)?.kind === 'toast', 'next tap after stirring picks the neighbouring toast')
    await tap(await board())
    s0 = await state()
    expect(s0.stack.length === 1 && s0.stack[0].ingredient === 'bread' && !s0.held, 'and it lands on the board')
    console.log('after-stir regression ok: spatula gone, neighbouring toast picked and stacked')
    // fresh round; the first-time callout is once per page, so re-arm it for the main run's check
    await ev("window.__game.dispatch({ type: 'restart' }); window.__pointer.pickedFromGriddle = false")
    await sleep(200)
  }
  await snap('start: order ticket', 2)

  await tap(await src('bread'))
  await snap('picked bread (tap)')
  await tap(await slot(0))
  expect((await hintText()).includes(T.guide + ' 2/6'), 'walkthrough follows: step 2 after the bread is on')
  await tap(await src('ham'))
  await tap(await slot(2))
  let s = await state()
  expect(s.griddle.length === 2, 'bread + ham on the griddle')

  await drag(await src('egg'), await slot(3), 8, () => snap('dragging the egg'))
  s = await state()
  expect(s.griddle.some((g) => g.kind === 'egg'), 'egg poured')
  await snap('egg poured: liquid')

  // the liquid stage lasts ~1.5 s
  await advanceTo(2.5)
  const egg = (await state()).griddle.find((g) => g.kind === 'egg')
  expect(egg.doneness >= 0.055 && egg.doneness < 0.5, 'egg is 몽글몽글 2.5 s after pouring')
  await snap('egg curdling')

  // rub in loops around the egg (~0.7 m per loop, ~1 s of game time each), until it is square
  const [ex, ez] = L.slots[egg.slot]
  const ring = async (r, a) => px(ex + Math.cos(a) * r, Y + 0.02, ez + Math.sin(a) * r)
  const path = []
  for (let k = 0; k <= 24; k++) path.push([await ring(0.1, (k / 24) * Math.PI * 2), await ring(0.13, (k / 24) * Math.PI * 2)])
  const squareOf = async () => (await state()).griddle.find((g) => g.kind === 'egg').shape.reduce((a, b) => a + b, 0) / 16
  await down(path[0][0])
  let rubSeconds = 0
  for (let loop = 0; loop < 6 && (await squareOf()) < 0.75; loop++) {
    for (let k = 1; k <= 24; k++) {
      await move(path[k][loop % 2])
      if (k === 12) await ev(`window.__game.dispatch({ type: 'tick', dt: 0.5 })`)
    }
    await ev(`window.__game.dispatch({ type: 'tick', dt: 0.5 })`)
    rubSeconds += 1
    await snap(`stirring loop ${loop + 1}`)
  }
  await up(await ring(0.1, 0))
  const sq = await squareOf()
  console.log(`egg squareness ${sq.toFixed(2)} after ~${rubSeconds} s of rubbing`)
  expect(sq >= 0.75 && rubSeconds <= 3, 'egg squared by ~2–3 s of rubbing')

  // times below follow the 1.1.0 tempo: toast golden ~11 s, ham face ~7 s
  await advanceTo(6)
  await drag(await src('bread'), await slot(1))
  await advanceTo(8.2)
  await snap('ham ready to flip')
  // ham not cooked on both faces: tap = flip
  const hamSlot = s.griddle.find((g) => g.ingredient === 'ham').slot
  await tap(await slot(hamSlot))
  await snap('ham flipping')
  s = await state()
  expect(s.griddle.find((g) => g.ingredient === 'ham').flips === 1 && !s.held, 'half-cooked ham: tap flips it')

  await advanceTo(13)
  await sleep(600) // let a few frames render the cue
  const calloutShown = await ev(`!!document.querySelector('.gauge-callout:not([hidden])')`)
  expect(calloutShown, 'first-time "tap to move" callout is shown on a ready item')
  await snap('toast golden, egg set: ready cue + callout', 2)

  // assemble: toast, sauce, egg, corn, cheese
  await tap(await slot(0))
  expect((await state()).held?.from === 'griddle', 'golden toast: tap picks it')
  await snap('toast in hand: board target')
  await sleep(300)
  expect(!(await ev(`!!document.querySelector('.gauge-callout:not([hidden])')`)), 'callout gone after the first pick')
  await tap(await board())
  await drag(await src('sauce'), await board())
  await tap(await slot(egg.slot))
  await snap('egg picked up')
  await tap(await board())
  await tap(await src('corn'))
  await tap(await board())
  await drag(await src('cheese'), await board())
  s = await state()
  expect(s.stack.map((l) => l.ingredient).join() === 'bread,sauce,egg,corn,cheese', 'first five layers: ' + s.stack.map((l) => l.ingredient))
  await snap('half stacked', 2)

  await advanceTo(17.5)
  // ham cooked on both faces: tap = pick (no long-press any more)
  await tap(await slot(hamSlot))
  s = await state()
  expect(s.held?.from === 'griddle' && s.griddle.find((g) => g.uid === s.held.uid)?.ingredient === 'ham', 'cooked ham: tap picks it')
  await tap(await board())
  await tap(await src('cabbage'))
  await tap(await board())
  await tap(await src('sauce'))
  await tap(await board())
  await drag(await slot(1), await board())
  s = await state()
  expect(s.stack.length === 9, 'nine layers')
  await snap('all nine layers', 2)

  await tap(await button(T.pack))
  await snap('packed', 2)
  await tap(await button(T.serve))
  s = await state()
  expect(s.results.length === 1 && s.current === 1 && s.phase === 'playing', 'order 1 served, order 2 comes in at once')
  expect((await ev(`document.querySelector('.customer-fig')?.dataset.mode`)) === 'react', 'the customer reacts')
  console.log('order 1:', JSON.stringify({ total: s.results[0].total, reason: s.results[0].reason, time: s.results[0].time.toFixed(1) }))
  await snap('order 1 served: toast + customer reaction', 3)

  // ---------------------------------------------------------------- order 2: 계란후라이 모닝 (real input)
  expect(s.recipeId === 'fried-egg-morning', 'order 2 is 계란후라이 모닝')
  let T0 = s.elapsed
  await tap(await src('hashbrown'))
  await tap(await slot(0))
  await advanceTo(T0 + 4)
  await tap(await src('bread'))
  await tap(await slot(1))
  await drag(await src('bread'), await slot(2))
  await advanceTo(T0 + 8.5)
  await tap(await src('friedEgg'))
  await tap(await slot(3))
  await advanceTo(T0 + 9)
  await tap(await slot(0)) // half-cooked hash brown: tap flips
  s = await state()
  expect(s.griddle.find((g) => g.ingredient === 'hashbrown').flips === 1, 'hash brown flipped')
  await advanceTo(T0 + 17)
  await snap('order 2: hash brown, toasts, fried egg', 2)
  await advanceTo(T0 + 20)
  await tap(await slot(1))
  await tap(await board())
  await tap(await src('sauce'))
  await tap(await board())
  await drag(await slot(3), await board()) // fried egg
  await tap(await slot(0)) // hash brown, both faces cooked: tap picks
  await tap(await board())
  await tap(await src('cabbage'))
  await tap(await board())
  await tap(await src('sauce'))
  await tap(await board())
  await tap(await slot(2))
  await tap(await board())
  s = await state()
  expect(s.stack.map((l) => l.ingredient).join() === 'bread,sauce,friedEgg,hashbrown,cabbage,sauce,bread', 'order 2 stacked: ' + s.stack.map((l) => l.ingredient))
  await snap('order 2 stacked', 2)
  await tap(await button(T.pack))
  await tap(await button(T.serve))
  s = await state()
  expect(s.results.length === 2 && s.recipeId === 'bacon-double', 'order 2 served; order 3 is 베이컨 더블')
  console.log('order 2:', JSON.stringify({ total: s.results[1].total, reason: s.results[1].reason }))

  // ---------------------------------------------------------------- the other language and back, in the middle of the shift
  {
    const other = LANG === 'ko' ? 'en' : 'ko'
    const wasSaved = await state()
    await tap(await center('.ticket .settings .sound-btn'))
    await snap('settings menu')
    for (const [l, name] of [[other, other === 'en' ? 'Double Bacon' : '베이컨 더블'], [LANG, LANG === 'en' ? 'Double Bacon' : '베이컨 더블']]) {
      await tap(await center(`.settings-menu [lang="${l}"]`))
      expect((await ev(`document.querySelector('.ticket-name').innerText`)) === name, `switched to ${l}: ${name}`)
      expect((await ev('document.documentElement.lang')) === l && (await ev(`localStorage.getItem('toast-griddle_lang')`)) === l, `${l}: page and saved choice`)
      expect((await ev('location.search')).includes('lang=' + l), `${l}: the address follows`)
      expect(JSON.stringify(await state()) === JSON.stringify(wasSaved), `${l}: the game state did not change`)
    }
    await tap(await center('.settings .sound-btn'))
    expect(!(await ev(`!!document.querySelector('.settings-menu')`)), 'settings menu closed')
    console.log('language switch ok: state kept')
  }

  // ---------------------------------------------------------------- the bin: a burnt toast goes in
  await tap(await src('bread'))
  await tap(await slot(0))
  await advanceTo((await state()).elapsed + 26)
  s = await state()
  expect(s.griddle[0].doneness >= 0.85, 'the toast is burnt')
  await tap(await slot(0))
  await snap('burnt toast in hand: bin ring')
  await tap(await trash())
  s = await state()
  expect(s.trashed === 1 && s.griddle.length === 0 && !s.held, 'burnt toast thrown in the bin')
  await snap('burnt toast in the bin')

  // A whole order by dispatch (cook in parallel, then stack in the recipe's order).
  const cookAndStack = async (skipFirst = 0) => {
    let st = await state()
    const recipe = { 'ham-cheese-classic': ['bread', 'sauce', 'egg', 'corn', 'cheese', 'ham', 'cabbage', 'sauce', 'bread'], 'bacon-double': ['bread', 'sauce', 'egg', 'corn', 'cheese', 'bacon', 'cabbage', 'sauce', 'bread'] }[st.recipeId]
    const meat = recipe.includes('bacon') ? 'bacon' : 'ham'
    for (const [ing, sl] of [['egg', 0], [meat, 1]]) {
      await dispatch({ type: 'pickSource', ingredient: ing })
      await dispatch({ type: 'dropOnGriddle', slot: sl })
    }
    await advanceTo(st.elapsed + 4)
    for (const sl of [2, 3]) {
      await dispatch({ type: 'pickSource', ingredient: 'bread' })
      await dispatch({ type: 'dropOnGriddle', slot: sl })
    }
    await advanceTo(st.elapsed + 7.5)
    st = await state()
    await dispatch({ type: 'flip', uid: st.griddle.find((g) => g.ingredient === meat).uid })
    await advanceTo(st.elapsed + 8)
    for (const ing of recipe.slice(skipFirst)) {
      st = await state()
      const g = st.griddle.find((x) => x.ingredient === ing)
      await dispatch(g && ing !== 'sauce' ? { type: 'pickGriddle', uid: g.uid } : { type: 'pickSource', ingredient: ing })
      await dispatch({ type: 'dropOnStack' })
    }
    st = await state()
    expect(st.stack.length === recipe.length && !st.held, `${st.recipeId} stacked`)
    await dispatch({ type: 'pack' })
    await dispatch({ type: 'serve' })
  }

  // ---------------------------------------------------------------- order 3 in the counter view
  await setView('counter')
  await snap('view: 가게 시점', 2)
  await tap(await src('cheese'))
  expect((await state()).held?.ingredient === 'cheese', '가게 시점: tap picks from a bin')
  await tap(await trash())
  expect((await state()).trashed === 2, '가게 시점: drop into the bin')
  await cookAndStack()
  s = await state()
  expect(s.results.length === 3 && s.results[2].recipeId === 'bacon-double', 'order 3 served')

  // ---------------------------------------------------------------- order 4 in the board close-up
  await setView('board')
  await snap('view: 조립대 클로즈업', 2)
  await tap(await src('hashbrown'))
  expect((await state()).held?.ingredient === 'hashbrown', '조립대: tap picks from a bin')
  await tap(await trash())
  expect((await state()).trashed === 3, '조립대: drop into the bin')
  await cookAndStack()
  s = await state()
  expect(s.results.length === 4, 'order 4 served')

  // ---------------------------------------------------------------- order 5 back in the default view
  await setView('top')
  await dispatch({ type: 'pickSource', ingredient: 'bread' })
  await dispatch({ type: 'dropOnGriddle', slot: 0 })
  await advanceTo((await state()).elapsed + 13)
  await tap(await slot(0))
  await tap(await board())
  expect((await state()).stack[0]?.ingredient === 'bread', '내려다보기: griddle → board')
  await cookAndStack(1)
  s = await state()
  expect(s.phase === 'over' && s.results.length === 5, 'shift over after five orders')
  await sleep(3200)
  expect(await ev(`!!document.querySelector('.result .boss-bubble')`), 'the boss has a word on the end card')
  const card = await ev(`document.querySelector('.result').innerText`)
  expect(T.waste.every((w) => card.includes(w)), 'end card shows the waste')
  console.log('shift:', JSON.stringify(s.results.map((x) => [x.recipeId, x.total])), 'trashed', s.trashed)
  await snap('end of shift: boss + scores', 3)

  // ---------------------------------------------------------------- sound (headless Chrome has Web Audio; it still works without)
  const snd = await ev('window.__sound()')
  if (snd.loaded && snd.state === 'running') {
    const heard = new Set(snd.played)
    const want = ['pick', 'drop', 'pour', 'scrape', 'flip', 'ready', 'trash', 'pack', 'serve', 'customer']
    expect(want.every((c) => heard.has(c)) && [...heard].some((c) => c.startsWith('finish')), 'sounds played: ' + [...heard].join(' '))
    console.log('sound ok:', [...heard].join(' '))
  } else console.log('sound: no audio here (' + JSON.stringify(snd) + '), the game ran without it')

  // ---------------------------------------------------------------- ranking entry
  expect(await ev(`!!document.querySelector('.rank-entry input')`), 'all orders ≥ 60: the nickname form is shown')
  expect((await ev(`document.querySelector('.best-chip')?.innerText ?? ''`)).includes(T.newBest), 'saved as my best')
  const best = JSON.parse(await ev(`localStorage.getItem('toast-griddle_best')`))
  expect(best && best.rankable && best.total > 0, 'best record in localStorage')
  await ev(`document.querySelector('.result').scrollTop = 1e6`)
  await tap(await center('.rank-entry input'))
  await send('Input.insertText', { text: '씨1발' })
  await sleep(200)
  expect((await ev(`document.querySelector('.rank-entry .rank-status').innerText`)).includes(T.blocked), 'swear word refused before sending')
  await ev(`(() => { const i = document.querySelector('.rank-entry input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await tap(await center('.rank-entry input'))
  await send('Input.insertText', { text: MODE !== 'mobile' ? 'Griddle99' : LANG === 'en' ? 'ToastChef' : '토스트장인' })
  await snap('nickname typed', 2)
  await tap(await button(T.send))
  let entry = ''
  for (let i = 0; i < 40 && !T.ranked.test(entry) && !T.offline.test(entry); i++) {
    await sleep(250)
    entry = await ev(`document.querySelector('.rank-entry')?.innerText ?? ''`)
  }
  if (T.ranked.test(entry)) {
    expect(await ev(`!!document.querySelector('.rank-list li[data-mine]')`), 'my row is highlighted in the top 10')
    console.log('ranking:', entry.split('\n')[0])
  } else {
    // no ranking API (vite preview): the game says so and carries on
    expect(T.offline.test(entry), 'offline: ' + entry)
    console.log('ranking: offline message shown')
  }
  await ev(`document.querySelector('.result').scrollTop = 1e6`)
  await snap('ranking entry result', 5)

  await tap(await button(T.again))
  s = await state()
  expect(s.phase === 'playing' && s.current === 0 && s.results.length === 0 && s.trashed === 0, 'restart')
  expect(!(await hintText()).includes(T.guide), 'the walkthrough shows only on the first shift')
  console.log('restart ok')
  expect(textProblems.length === 0, `${textProblems.length} text problems (listed above)`)
  console.log(`texts ok: ${LANG}, ${W}px, ${frame} frames`)
  ws.close()
} finally {
  chrome.kill()
}
