import { useSyncExternalStore } from 'react'
import { lang } from '../i18n'
import { LANGS } from '../i18n/meta'
import { useT } from './useT'

/** KO | EN — on the title screen and in the in-game settings (saved as toast-griddle_lang). */
export function LangSwitch() {
  const t = useT().settings
  const now = useSyncExternalStore(lang.subscribe, lang.get)
  return (
    <div className="lang-switch" role="group" aria-label={t.language}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === now} onClick={() => lang.set(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
