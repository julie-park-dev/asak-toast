// Captures the look-test screenshots through the Chrome DevTools Protocol with exact device metrics.
//
//   npm run build && npm run preview -- --port 4179 --strictPort
//   node --experimental-websocket scripts/screenshot.mjs http://127.0.0.1:4179/
//
// Rendering uses SwiftShader (software GL), so this is for images only, not for FPS.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const URL_BASE = process.argv[2] ?? 'http://127.0.0.1:4179/'
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9333
const OUT = process.env.OUT ?? 'docs/screenshots'

const SHOTS = [
  { file: 'desktop-1280x720.png', width: 1280, height: 720, scale: 1, mobile: false, query: '?lang=ko' },
  { file: 'mobile-390x844@2x.png', width: 390, height: 844, scale: 2, mobile: true, query: '?dev&lang=ko' },
]

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tg-cdp-'))}`,
  '--enable-unsafe-swiftshader',
  '--use-angle=swiftshader',
  '--hide-scrollbars',
  'about:blank',
])
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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

  mkdirSync(OUT, { recursive: true })
  for (const s of SHOTS) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: s.width,
      height: s.height,
      deviceScaleFactor: s.scale,
      mobile: s.mobile,
    })
    await send('Emulation.setTouchEmulationEnabled', { enabled: s.mobile, maxTouchPoints: s.mobile ? 5 : 1 })
    await send('Page.navigate', { url: URL_BASE + s.query })
    await sleep(7000) // models + env map + contact shadows (software GL is slow)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(OUT, s.file), Buffer.from(data, 'base64'))
    console.log(`${OUT}/${s.file}`)
  }
  ws.close()
} finally {
  chrome.kill()
}
