import { useTimeOfDay, type TimeMode } from '../scene/sky-state'

// OWNER: Person A. Time-of-day picker (HTML overlay, outside the Canvas).
const MODES: { id: TimeMode; emoji: string; label: string }[] = [
  { id: 'dawn', emoji: '🌅', label: 'Dawn' },
  { id: 'day', emoji: '☀️', label: 'Day' },
  { id: 'dusk', emoji: '🌇', label: 'Dusk' },
  { id: 'night', emoji: '🌙', label: 'Night' },
]

export function TimeSwitcher() {
  const mode = useTimeOfDay((s) => s.mode)
  const setMode = useTimeOfDay((s) => s.setMode)
  return (
    <div className="time-switcher">
      {MODES.map((m) => (
        <button
          key={m.id}
          className={m.id === mode ? 'active' : ''}
          onClick={() => setMode(m.id)}
          data-mode={m.id}
        >
          <span className="emoji">{m.emoji}</span>
          {m.label}
        </button>
      ))}
    </div>
  )
}
