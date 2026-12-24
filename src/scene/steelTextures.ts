import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three'

/** Small seeded PRNG so the "used griddle" look is identical on every load. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

/**
 * Seasoned (oiled) steel plate, drawn into two canvases at load time, so there's no image download:
 *  - color: dark steel, darker seasoning toward the hot centre, a few burnt-oil stains
 *  - roughness (read from the green channel): mid-rough base, glossy oil pools, and short, faint
 *    scratches loosely along the scraping direction (x) that alternate slightly rough/smooth.
 */
export function createSteelTextures(w = 512, h = 288) {
  const rand = mulberry32(20261221)

  // ---------- color ----------
  const [cc, cg] = canvas(w, h)
  cg.fillStyle = '#56575a'
  cg.fillRect(0, 0, w, h)
  const heat = cg.createRadialGradient(w * 0.5, h * 0.55, 10, w * 0.5, h * 0.55, w * 0.55)
  heat.addColorStop(0, 'rgba(20,19,19,0.7)')
  heat.addColorStop(1, 'rgba(20,19,19,0)')
  cg.fillStyle = heat
  cg.fillRect(0, 0, w, h)
  for (let i = 0; i < 18; i++) {
    const x = rand() * w
    const y = rand() * h
    const r = 12 + rand() * 46
    const g = cg.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(34,28,22,${0.2 + rand() * 0.25})`)
    g.addColorStop(1, 'rgba(34,28,22,0)')
    cg.fillStyle = g
    cg.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // ---------- roughness (G channel) ----------
  const [rc, rg] = canvas(w, h)
  rg.fillStyle = 'rgb(0,128,0)' // ~0.5
  rg.fillRect(0, 0, w, h)
  // glossy oil pools
  for (let i = 0; i < 14; i++) {
    const x = rand() * w
    const y = rand() * h
    const r = 20 + rand() * 70
    const g = rg.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(0,40,0,0.85)')
    g.addColorStop(1, 'rgba(0,40,0,0)')
    rg.fillStyle = g
    rg.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // Fine scratches: short, loosely along x (±25°), low contrast to the 0.5 base.
  // Long parallel high-contrast strokes read as wood grain, so they're kept short and faint.
  for (let i = 0; i < 260; i++) {
    const x = rand() * w
    const y = rand() * h
    const len = 10 + rand() * 60
    const ang = (rand() - 0.5) * 0.9
    const v = rand() < 0.55 ? 150 + rand() * 35 : 85 + rand() * 25
    rg.strokeStyle = `rgba(0,${v | 0},0,${0.12 + rand() * 0.18})`
    rg.lineWidth = rand() < 0.9 ? 0.5 : 1
    rg.beginPath()
    rg.moveTo(x, y)
    rg.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
    rg.stroke()
  }

  const color = new CanvasTexture(cc)
  color.colorSpace = SRGBColorSpace
  const roughness = new CanvasTexture(rc)
  roughness.colorSpace = NoColorSpace
  for (const t of [color, roughness]) {
    t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = 8
  }
  return { color, roughness }
}
