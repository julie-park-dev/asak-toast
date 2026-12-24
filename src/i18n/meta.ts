/**
 * What the game is called outside its own screens, per language: tab title, meta description, og and
 * twitter tags, web app manifest, README heading. No other imports than the game constants, so
 * vite.config.ts, the page (src/i18n/lang.ts) and the server (functions/index.ts) all use this file.
 * Change the name here only.
 */
import { GAME } from '../game/config.ts'

export const LANGS = ['ko', 'en'] as const
export type Lang = (typeof LANGS)[number]

export interface PageMeta {
  /** In the game, the manifest and the home-screen icon. */
  name: string
  /** Browser tab, og:title and twitter:title (link previews). */
  pageTitle: string
  /** meta description, og:description and the manifest: one short line. */
  description: string
  /** og:locale */
  locale: string
  /** Address to share for this language. */
  url: string
  /** Share image (public/), and what is on it. */
  image: string
  imageAlt: string
  manifest: string
}

export const META: Record<Lang, PageMeta> = {
  ko: {
    name: '아삭 토스트',
    pageTitle: '아삭 토스트 | 3D 토스트 가게 게임',
    description: '3D 토스트 가게 게임',
    locale: 'ko_KR',
    url: `${GAME.siteUrl}/`,
    image: `${GAME.siteUrl}/og.png`,
    imageAlt: '아삭 토스트: 철판 위의 네모 토스트와 치즈 고양이 사장님',
    manifest: '/manifest.webmanifest',
  },
  en: {
    name: 'Asak Toast',
    pageTitle: 'Asak Toast | 3D Toast Shop Game',
    description: 'Grill it, stack it in order, and serve five customers at a morning toast shop.',
    locale: 'en_US',
    url: `${GAME.siteUrl}/?lang=en`,
    image: `${GAME.siteUrl}/og-en.png`,
    imageAlt: 'Asak Toast: square toast on the griddle and Cheese Cat, the shop owner',
    manifest: '/manifest.en.webmanifest',
  },
}

/** One tag of index.html's <head> whose attribute depends on the language. */
export interface HeadTag {
  selector: string
  attr: 'content' | 'href'
  value: string
}

/** Every language-dependent attribute in index.html's <head> (the <title> text and <html lang> are apart). */
export function headTags(lang: Lang): HeadTag[] {
  const m = META[lang]
  const content = (selector: string, value: string): HeadTag => ({ selector, attr: 'content', value })
  return [
    content('meta[name="description"]', m.description),
    content('meta[name="apple-mobile-web-app-title"]', m.name),
    content('meta[property="og:locale"]', m.locale),
    content('meta[property="og:site_name"]', m.name),
    content('meta[property="og:title"]', m.pageTitle),
    content('meta[property="og:description"]', m.description),
    content('meta[property="og:url"]', m.url),
    content('meta[property="og:image"]', m.image),
    content('meta[property="og:image:alt"]', m.imageAlt),
    content('meta[name="twitter:title"]', m.pageTitle),
    content('meta[name="twitter:description"]', m.description),
    content('meta[name="twitter:image"]', m.image),
    { selector: 'link[rel="manifest"]', attr: 'href', value: m.manifest },
  ]
}
