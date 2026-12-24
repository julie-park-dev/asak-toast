import { Color } from 'three'

/**
 * Toast browning: two 3-stop color ramps (crumb and crust), 0 = raw, 0.5 = golden, 1 = burnt.
 * Interpolated in linear space (THREE.Color stores linear values).
 */
const CRUMB = [new Color('#f7ead0'), new Color('#eaa552'), new Color('#3d2416')] as const
const CRUST = [new Color('#d9a46c'), new Color('#a95b26'), new Color('#22130b')] as const

function ramp(stops: readonly [Color, Color, Color], t: number, out: Color): Color {
  const k = Math.min(Math.max(t, 0), 1)
  return k <= 0.5 ? out.lerpColors(stops[0], stops[1], k / 0.5) : out.lerpColors(stops[1], stops[2], (k - 0.5) / 0.5)
}

export const crumbColor = (t: number, out = new Color()) => ramp(CRUMB, t, out)
export const crustColor = (t: number, out = new Color()) => ramp(CRUST, t, out)

/** Burnt bread gets a bit drier/rougher. */
export function browningRoughness(t: number): number {
  return 0.75 + 0.2 * Math.min(Math.max(t, 0), 1)
}
