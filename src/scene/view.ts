/**
 * Camera view presets (view-only state, not game state). The HUD button cycles them; the camera rig
 * eases to the chosen one. The choice is remembered in localStorage.
 */
export type ViewId = 'top' | 'counter' | 'board'

/** In the order the button goes through them. Names: `views` in src/i18n. */
export const VIEWS: readonly ViewId[] = ['top', 'counter', 'board']

export const VIEW_KEY = 'toast-griddle_view'
/** Seconds a view change takes (input is blocked meanwhile). */
export const VIEW_EASE = 0.5

function load(): ViewId {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    if (VIEWS.some((x) => x === v)) return v as ViewId
  } catch {
    /* storage blocked: use the default */
  }
  return 'top'
}

let current: ViewId = load()
const listeners = new Set<() => void>()

export const view = {
  get: () => current,
  set(id: ViewId) {
    if (id === current) return
    current = id
    try {
      localStorage.setItem(VIEW_KEY, id)
    } catch {
      /* ignore */
    }
    listeners.forEach((l) => l())
  },
  next() {
    view.set(VIEWS[(VIEWS.indexOf(current) + 1) % VIEWS.length])
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}
