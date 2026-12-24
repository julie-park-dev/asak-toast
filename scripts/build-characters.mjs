// Copies the original pixel-art characters (12 × 512px transparent PNG: *_idle.png / *_blink.png)
// into public/characters as 256px WebP (quality 88), scaled with nearest-neighbour so the pixels stay crisp.
// Usage: node scripts/build-characters.mjs <folder with the PNGs>
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import sharp from 'sharp'

const src = process.argv[2]
if (!src) throw new Error('usage: node scripts/build-characters.mjs <source folder>')
const out = 'public/characters'
mkdirSync(out, { recursive: true })
let total = 0
for (const f of readdirSync(src).filter((n) => /^\d+_.+_(idle|blink)\.png$/.test(n)).sort()) {
  const name = basename(f, '.png').replace(/^\d+_/, '')
  const dst = join(out, `${name}.webp`)
  await sharp(join(src, f)).resize(256, 256, { kernel: 'nearest' }).webp({ quality: 88, alphaQuality: 90, smartSubsample: true, effort: 6 }).toFile(dst)
  const size = statSync(dst).size
  total += size
  console.log(`${dst}  ${(size / 1024).toFixed(1)} KB`)
}
console.log(`total ${(total / 1024).toFixed(1)} KB`)
