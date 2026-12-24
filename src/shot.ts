/**
 * `?dev&clean`: a clean frame of the 3D shop for the share image (scripts/build-meta-images.mjs).
 * No HUD, no title / loading screen, no gauges or "ready" glow: only the scene. Never on without ?dev.
 */
const q = new URLSearchParams(location.search)
export const CLEAN_SHOT = q.has('dev') && q.has('clean')
