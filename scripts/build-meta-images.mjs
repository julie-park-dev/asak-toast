// Builds the share / install images from the game itself:
//   public/icons/*.png  — favicon 32, apple-touch-icon 180, PWA 192 / 512 / maskable 512 (from public/favicon.svg)
//   public/og.png, public/og-en.png — 1200×630 link previews (Korean, English title): the shop with the HUD hidden (?dev&clean), cooked by
//                         scripts/og-scene.js, with the title and the cheese-cat boss in the centre.
// Usage (a build served first, e.g. `npm run build && npm run preview -- --port 4179`):
//   node --experimental-websocket scripts/build-meta-images.mjs [--og http://127.0.0.1:4179/ [--lang ko|en]]
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const ogAt = process.argv.indexOf('--og')
const ogBase = ogAt > 0 ? process.argv[ogAt + 1] : null
const langAt = process.argv.indexOf('--lang')
const ogOnly = langAt > 0 ? process.argv[langAt + 1] : null // one language only
const src = readFileSync('src/game/config.ts', 'utf8')
const CREAM = src.match(/themeColor: '([^']+)'/)[1]
const OG_MAX = 300 * 1024

mkdirSync('public/icons', { recursive: true })
const svg = readFileSync('public/favicon.svg')
const icon = (size) => sharp(svg, { density: 384 }).resize(size, size)
await icon(32).png().toFile('public/icons/favicon-32.png')
await icon(192).png().toFile('public/icons/icon-192.png')
await icon(512).png().toFile('public/icons/icon-512.png')
// apple-touch-icon and maskable: no transparency, the slice inside the safe zone on cream
const onCream = async (size, inner) =>
  sharp({ create: { width: size, height: size, channels: 4, background: CREAM } })
    .composite([{ input: await icon(Math.round(size * inner)).png().toBuffer(), gravity: 'center' }])
    .flatten({ background: CREAM })
await (await onCream(180, 0.82)).png().toFile('public/icons/apple-touch-icon.png')
await (await onCream(512, 0.66)).png().toFile('public/icons/icon-maskable-512.png')
console.log('icons ok')

if (ogBase) {
  for (const [lang, file] of [
    ['ko', 'public/og.png'],
    ['en', 'public/og-en.png'],
  ]) {
    if (ogOnly && ogOnly !== lang) continue
    const raw = join(tmpdir(), `toast-griddle-og-raw-${lang}.png`)
    const url = new URL(`?dev&clean&lang=${lang}`, ogBase).href
    const out = execFileSync(process.execPath, ['--experimental-websocket', 'scripts/shot.mjs', url, raw, '1200', '630', readFileSync('scripts/og-scene.js', 'utf8')], {
      encoding: 'utf8',
    })
    console.log(out.trim())
    // smallest palette that stays under the limit (and still looks smooth)
    for (const colors of [256, 192, 128, 96]) {
      await sharp(raw).png({ compressionLevel: 9, palette: true, colors, dither: 0.6, effort: 10 }).toFile(file)
      const kb = statSync(file).size
      console.log(`${file}: ${colors} colours, ${(kb / 1024).toFixed(1)} KB`)
      if (kb <= OG_MAX) break
    }
  }
}
