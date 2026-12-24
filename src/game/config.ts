/**
 * Values shared by the game, the build and the server that do not depend on the language.
 * The game's name and the page texts are in src/i18n/meta.ts (per language).
 */
export const GAME = {
  /** Sent with every ranking entry; the ranking only lists entries of this version (1.1.0: faster cooking). */
  version: '1.1.0',
  /** Where the game is deployed (og:url, absolute og:image). Cloudflare Pages project address. */
  siteUrl: 'https://toast-griddle.pages.dev',
  themeColor: '#f6ead3',
  /** localStorage key prefix used by every saved setting. */
  storagePrefix: 'toast-griddle_',
} as const
