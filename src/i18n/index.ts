import { en } from './en'
import { ko, type Dict } from './ko'
import { lang, type Lang } from './lang'

export type { Dict, Lang }
export { lang }

export const DICTS: Record<Lang, Dict> = { ko, en }

/** The texts of the language in use (for code that runs per frame; React components use `useT`). */
export const dict = (): Dict => DICTS[lang.get()]
