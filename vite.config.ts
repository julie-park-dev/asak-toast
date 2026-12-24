import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { GAME } from './src/game/config.ts'
import { LANGS, META, type Lang } from './src/i18n/meta.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** The web app manifest in one language. */
const manifest = (lang: Lang) => ({
  name: META[lang].name,
  short_name: META[lang].name,
  description: META[lang].description,
  lang,
  start_url: lang === 'ko' ? '/' : `/?lang=${lang}`,
  display: 'standalone',
  orientation: 'any',
  background_color: GAME.themeColor,
  theme_color: GAME.themeColor,
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
})

/**
 * Fills the page's title / og / theme tags from src/i18n/meta.ts (Korean, the default of the static
 * file; English is done by functions/index.ts and in the page) and emits a manifest per language.
 */
function gameMeta(): Plugin {
  const vars: Record<string, string> = {
    '%GAME_NAME%': esc(META.ko.name),
    '%PAGE_TITLE%': esc(META.ko.pageTitle),
    '%GAME_DESCRIPTION%': esc(META.ko.description),
    '%OG_IMAGE_ALT%': esc(META.ko.imageAlt),
    '%GAME_URL%': esc(GAME.siteUrl),
    '%THEME_COLOR%': GAME.themeColor,
  }
  return {
    name: 'game-meta',
    transformIndexHtml: (html) => html.replace(/%[A-Z_]+%/g, (k) => vars[k] ?? k),
    configureServer(server) {
      for (const lang of LANGS)
        server.middlewares.use(META[lang].manifest, (_req, res) => {
          res.setHeader('Content-Type', 'application/manifest+json')
          res.end(JSON.stringify(manifest(lang)))
        })
    },
    generateBundle() {
      for (const lang of LANGS)
        this.emitFile({ type: 'asset', fileName: META[lang].manifest.slice(1), source: JSON.stringify(manifest(lang), null, 2) })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), gameMeta()],
})
