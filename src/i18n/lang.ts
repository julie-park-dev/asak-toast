/**
 * The display language: which one to start in, and a tiny store for switching it at any time.
 * Only what is shown depends on it; the game state holds no text (see src/game/text.ts).
 */
import { GAME } from '../game/config'
import { headTags, LANGS, META, type Lang } from './meta'

export type { Lang }
export const LANG_KEY = GAME.storagePrefix + 'lang'

const asLang = (v: string | null | undefined): Lang | null => LANGS.find((l) => l === v) ?? null

/** `?lang=en|ko` → the saved choice → the browser's language (Korean, or else English). */
export function decideLang(search: string, saved: string | null, browser: string | undefined): Lang {
  return asLang(new URLSearchParams(search).get('lang')) ?? asLang(saved) ?? (/^ko\b/i.test(browser ?? '') ? 'ko' : 'en')
}

/** `search` with its `lang` changed, or null when it has none (then the saved choice decides). */
export function searchWithLang(search: string, lang: Lang): string | null {
  const q = new URLSearchParams(search)
  if (!q.has('lang')) return null
  // a plain text replace keeps valueless flags such as `?dev` as they are
  return search.replace(/([?&]lang=)[^&]*/, `$1${lang}`)
}

function load(): Lang {
  if (typeof location === 'undefined') return 'ko' // tests, scripts
  let saved: string | null = null
  try {
    saved = localStorage.getItem(LANG_KEY)
  } catch {
    /* storage blocked: the browser's language decides */
  }
  return decideLang(location.search, saved, navigator.languages?.[0] ?? navigator.language)
}

/** <html lang>, the tab title and the head's meta tags (the server does the same for `?lang=en`). */
function applyToPage(l: Lang) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = l
  document.title = META[l].pageTitle
  for (const t of headTags(l)) document.head.querySelector(t.selector)?.setAttribute(t.attr, t.value)
}

let current: Lang = load()
applyToPage(current)
const listeners = new Set<() => void>()

export const lang = {
  get: () => current,
  set(l: Lang) {
    try {
      localStorage.setItem(LANG_KEY, l)
    } catch {
      /* ignore */
    }
    if (l === current) return
    current = l
    // the address wins over the saved choice, so keep it in step (a reload stays in this language)
    const search = searchWithLang(location.search, l)
    if (search !== null) history.replaceState(history.state, '', location.pathname + search + location.hash)
    applyToPage(l)
    listeners.forEach((f) => f())
  },
  subscribe(f: () => void) {
    listeners.add(f)
    return () => listeners.delete(f)
  },
}
