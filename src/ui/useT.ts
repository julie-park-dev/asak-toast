import { useSyncExternalStore } from 'react'
import { dict, lang, type Dict } from '../i18n'

/** The texts of the language in use; the component re-renders when the language changes. */
export const useT = (): Dict => useSyncExternalStore(lang.subscribe, dict)
