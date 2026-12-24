import { useEffect, useRef, useState } from 'react'
import { LangSwitch } from './LangSwitch'
import { useT } from './useT'

/** ⚙️ in the order ticket: a small menu with the language. The shift goes on while it is open. */
export function SettingsMenu() {
  const t = useT().settings
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="settings" ref={box}>
      <button type="button" className="sound-btn" aria-label={t.title} title={t.title} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">⚙️</span>
      </button>
      {open && (
        <div className="settings-menu" role="dialog" aria-label={t.title}>
          <span>{t.language}</span>
          <LangSwitch />
        </div>
      )}
    </div>
  )
}
