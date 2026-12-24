import { useSyncExternalStore } from 'react'
import { sound } from '../audio/settings'
import { useT } from './useT'

/** 🔊 / 🔇 — the same switch on the title screen and in the game (saved as toast-griddle_sound). */
export function SoundToggle({ className = '' }: { className?: string }) {
  const t = useT().settings
  const on = useSyncExternalStore(sound.subscribe, sound.isOn)
  return (
    <button
      type="button"
      className={`sound-btn ${className}`}
      onClick={sound.toggle}
      aria-pressed={on}
      aria-label={on ? t.soundOnAria : t.soundOffAria}
      title={on ? t.soundOff : t.soundOn}
    >
      <span aria-hidden="true">{on ? '🔊' : '🔇'}</span>
    </button>
  )
}
