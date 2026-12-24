// Reproduces "after stirring the egg, nothing can be picked up" with real input (CDP mouse / touch).
// Each scenario: pour an egg next to a toast, stir it, end the stir in a different way, then try to
// pick the toast next to it and the bread bin. Prints the input state left behind.
//
//   node --experimental-websocket scripts/repro-stir.mjs http://127.0.0.1:4179/ mouse|touch
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL_BASE = process.argv[2] ?? 'http://127.0.0.1:4179/'
const MODE = process.argv[3] ?? 'mouse'
const TOUCH = MODE === 'touch'
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9335
const DEVICE = TOUCH ? { width: 390, height: 844, mobile: true } : { width: 1280, height: 720, mobile: false }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tg-repro-'))}`,
  ...(process.env.GPU ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  '--hide-scrollbars',
  'about:blank',
])

let failures = 0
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

  await send('Emulation.setDeviceMetricsOverride', { width: DEVICE.width, height: DEVICE.height, deviceScaleFactor: 1, mobile: DEVICE.mobile })
  await send('Emulation.setTouchEmulationEnabled', { enabled: TOUCH, maxTouchPoints: TOUCH ? 5 : 1 })
  await send('Page.navigate', { url: URL_BASE + '?dev&lang=ko' })
  await sleep(7000)

  const down = ([x, y]) =>
    TOUCH
      ? send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      : send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  const move = ([x, y]) =>
    TOUCH
      ? send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
      : send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 })
  const up = ([x, y]) =>
    TOUCH
      ? send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      : send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  const cancel = () => send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  const tap = async (p) => {
    if (!TOUCH) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] })
    await down(p)
    await sleep(40)
    await up(p)
    await sleep(150)
  }

  // the dev hooks load as a separate chunk (?dev): wait for them, then skip the title screen
  for (let i = 0; i < 100 && !(await ev('!!(window.__layout && window.__app)')); i++) await sleep(100)
  await ev("window.__app.set({ screen: 'game' })")
  await sleep(300)
  const L = await ev('window.__layout')
  const Y = L.surfaceY
  const CT = Y - 0.17
  const px = (x, y, z) => ev(`window.__project(${x}, ${y}, ${z})`)
  const input = () =>
    ev(`({ gesture: window.__pointer.gesture && window.__pointer.gesture.mode, stirring: window.__pointer.stirring, held: window.__game.getState().held })`)
  const hud = () => ev(`(() => { const r = document.querySelector('.hint').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)

  // toast in slot 1 (back right), egg in slot 3 (front right, right next to it), ham in slot 2
  const setup = async () => {
    await ev(`window.__clockPaused = true; window.__pointer.gesture = null; window.__game.dispatch({ type: 'restart' })`)
    await ev(`(() => { const g = window.__game; for (const [ing, slot] of [['bread', 1], ['ham', 2], ['egg', 3]]) { g.dispatch({ type: 'pickSource', ingredient: ing }); g.dispatch({ type: 'dropOnGriddle', slot }) } g.dispatch({ type: 'tick', dt: 3 }) })()`)
    await sleep(300)
  }
  const eggAt = (r, a) => px(L.slots[3][0] + Math.cos(a) * r, Y + 0.02, L.slots[3][1] + Math.sin(a) * r)
  const stirLoop = async () => {
    await down(await eggAt(0.08, 0))
    for (let k = 1; k <= 16; k++) await move(await eggAt(0.08, (k / 16) * Math.PI * 2))
  }
  const toastUid = async () => ev(`window.__game.getState().griddle.find((g) => g.kind === 'toast').uid`)
  const toastCenter = () => px(L.slots[1][0], Y + 0.02, L.slots[1][1])
  // the toast's edge facing the egg (toward the camera): still clearly on the toast
  const toastEdge = () => px(L.slots[1][0], Y + 0.02, L.slots[1][1] + 0.15)
  const breadBin = () => {
    const s = L.sources.find((v) => v.ingredient === 'bread')
    return px(s.x, CT + 0.08, s.z)
  }

  const check = async (name, end) => {
    await setup()
    await stirLoop()
    const during = await input()
    await end()
    await sleep(200)
    const after = await input()
    // next tap: the toast right next to the egg
    await tap(await toastCenter())
    const s1 = await input()
    const toastPicked = s1.held?.from === 'griddle' && s1.held.uid === (await toastUid())
    await ev(`window.__game.dispatch({ type: 'cancelHeld' })`)
    await tap(await breadBin())
    const s2 = await input()
    const binPicked = s2.held?.from === 'source' && s2.held.ingredient === 'bread'
    const ok = (name.startsWith('stale') || (!after.gesture && after.stirring === null)) && toastPicked && binPicked
    if (!ok) failures++
    console.log(
      `${ok ? 'OK  ' : 'FAIL'} [${MODE}] ${name}: during=${during.gesture}/${during.stirring} after-release gesture=${after.gesture} stirring=${after.stirring} | next tap toast→${toastPicked ? 'picked' : 'NOT picked'} (gesture=${s1.gesture}) | bread bin→${binPicked ? 'picked' : 'NOT picked'}`,
    )
  }

  await check('release on the egg', async () => up(await eggAt(0.08, 0)))
  await check('release over the HUD hint bar', async () => {
    const h = await hud()
    await move(h)
    await up(h)
  })
  await check('release outside the window', async () => {
    await move([DEVICE.width + 40, DEVICE.height + 40])
    await up([DEVICE.width + 40, DEVICE.height + 40])
  })
  await check('capture lost mid-stir, released over the HUD', async () => {
    await ev(`(() => { const c = document.querySelector('canvas'); const id = window.__pointer.gesture && window.__pointer.gesture.id; if (id != null && c.hasPointerCapture(id)) c.releasePointerCapture(id) })()`)
    const h = await hud()
    await move(h)
    await up(h)
  })
  if (TOUCH) await check('touch cancelled', async () => cancel())

  // up never arrives (window switched / alt-tab mid-stir): the next press must still work
  await check('release never delivered (window lost focus)', async () => {
    // a stale gesture: the page never saw the up. Simulate by sending nothing, then a fresh press
    // elsewhere: Chrome only delivers the next down once the old pointer is gone, so cancel it the
    // way a focus loss does (touch: touchcancel; mouse: blur, no mouseup).
    if (TOUCH) await cancel()
    else await ev(`window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange'))`)
  })

  // a stale gesture from another pointer id whose release never came (touch ids change every touch)
  await check('stale gesture from an earlier pointer id', async () => {
    await up(await eggAt(0.08, 0))
    await ev(`(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); const p = ${JSON.stringify(await eggAt(0.05, 0))}; c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 999, pointerType: 'touch', clientX: p[0], clientY: p[1], bubbles: true, isPrimary: true })) })()`)
    const stale = await input()
    console.log(`      stale gesture left behind: ${stale.gesture} (stirring=${stale.stirring})`)
  })

  // egg stealing taps: walk from the toast centre (slot 1) toward the egg (slot 3) and tap.
  // Every point whose spot on the plate is nearer the toast's slot must pick the toast.
  for (const eggStage of ['liquid', 'curd']) {
    for (const f of [0, 0.1, 0.2, 0.3, 0.4, 0.45]) {
      await setup()
      if (eggStage === 'liquid') await ev(`(() => { const g = window.__game; const e = g.getState().griddle.find((x) => x.kind === 'egg'); g.dispatch({ type: 'restart' }); for (const [ing, slot] of [['bread', 1], ['ham', 2]]) { g.dispatch({ type: 'pickSource', ingredient: ing }); g.dispatch({ type: 'dropOnGriddle', slot }) } g.dispatch({ type: 'tick', dt: 3 }); g.dispatch({ type: 'pickSource', ingredient: 'egg' }); g.dispatch({ type: 'dropOnGriddle', slot: 3 }) })()`)
      await sleep(250)
      const [x1, z1] = L.slots[1]
      const [x3, z3] = L.slots[3]
      const wx = x1 + (x3 - x1) * f
      const wz = z1 + (z3 - z1) * f
      const pt = await px(wx, Y + 0.02, wz)
      if (process.env.DEBUG) {
        if (!TOUCH) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt[0], y: pt[1] })
        await down(pt)
        await sleep(60)
        console.log('   down →', JSON.stringify(await input()), JSON.stringify(await ev(`(() => { const p = window.__project; return null })()`)))
        await up(pt)
        await sleep(150)
      } else await tap(pt)
      const st = await input()
      const picked = st.held?.from === 'griddle' ? 'toast' : st.stirring !== null || (await ev('(() => { const e = window.__game.getState().griddle.find((x) => x.kind === "egg"); return e.shape.some((v, i, a) => v !== a[0]) })()')) ? 'EGG (stir)' : 'nothing'
      const ok = picked === 'toast'
      if (!ok) failures++
      console.log(`${ok ? 'OK  ' : 'FAIL'} [${MODE}] ${eggStage} egg, tap ${(f * 100).toFixed(0)}% from toast centre toward egg → ${picked}  hits=${JSON.stringify(await ev(`window.__hits(...${JSON.stringify(pt)})`))}`)
    }
  }

  // and the other way round: the egg's own cell still stirs (walk from the egg centre toward the toast)
  for (const f of [0, 0.2, 0.4, 0.45]) {
    await setup()
    const [x1, z1] = L.slots[1]
    const [x3, z3] = L.slots[3]
    const pt = await px(x3 + (x1 - x3) * f, Y + 0.02, z3 + (z1 - z3) * f)
    if (!TOUCH) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt[0], y: pt[1] })
    await down(pt)
    await sleep(60)
    const st = await input()
    await up(pt)
    await sleep(120)
    const after = await input()
    const ok = st.gesture === 'stir' && st.stirring !== null && after.stirring === null && !after.held
    if (!ok) failures++
    console.log(`${ok ? 'OK  ' : 'FAIL'} [${MODE}] curd egg, press ${(f * 100).toFixed(0)}% from egg centre toward toast → ${st.gesture}${st.held ? ' (held ' + JSON.stringify(st.held) + ')' : ''}, spatula after release: ${after.stirring === null ? 'gone' : 'STILL SHOWN'}`)
  }

  console.log(failures ? `${failures} failing scenario(s)` : 'all scenarios pass')
  ws.close()
} finally {
  chrome.kill()
}
process.exit(failures ? 1 : 0)
