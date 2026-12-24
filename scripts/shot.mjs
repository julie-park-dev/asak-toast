// One quick screenshot with an optional game setup, for checking layouts while developing.
//   node --experimental-websocket scripts/shot.mjs <url> <out.png> <width> <height> [setup-js]
// setup-js runs in the page after load (window.__game etc. are there with ?dev in the url).
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { constants, setPriority, tmpdir } from 'node:os'
import { join } from 'node:path'

const [url = 'http://127.0.0.1:4179/?dev', out = 'shot.png', w = '1280', h = '720', setup = ''] = process.argv.slice(2)
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = Number(process.env.PORT ?? 9341) // set another one to run several at once
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const mobile = Number(w) < Number(h)

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tg-shot-'))}`,
  // GPU=1 draws on the graphics card (light on the CPU); the default needs none (same picture everywhere)
  ...(process.env.GPU ? ['--use-angle=d3d11'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  '--hide-scrollbars',
  'about:blank',
])
setPriority(chrome.pid, constants.priority.PRIORITY_LOW) // software GL uses every core it gets: stay out of the way (child processes inherit it)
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
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) pending.get(m.id)(m)
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id
      pending.set(n, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)))
      ws.send(JSON.stringify({ id: n, method, params }))
    })
  await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile })
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 })
  await send('Page.navigate', { url })
  await sleep(7000)
  if (setup) {
    const r = await send('Runtime.evaluate', { expression: setup, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) console.error(r.exceptionDetails.exception?.description)
    else if (r.result?.value !== undefined) console.log('setup:', r.result.value)
    await sleep(1500)
  }
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(out, Buffer.from(data, 'base64'))
  console.log('saved', out)
  ws.close()
} finally {
  chrome.kill()
}
