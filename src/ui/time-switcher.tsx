import { useTimeOfDay, useWeather, type TimeMode } from '../scene/sky-state'

// OWNER: Person A. Sky controls (HTML overlay, outside the Canvas):
//  - top: jump to dawn / day / dusk / night
//  - bottom-right: orbit play/pause + speed, and the weather toggles
const MODES: { id: TimeMode; emoji: string; label: string }[] = [
  { id: 'dawn', emoji: '🌅', label: 'Dawn' },
  { id: 'day', emoji: '☀️', label: 'Day' },
  { id: 'dusk', emoji: '🌇', label: 'Dusk' },
  { id: 'night', emoji: '🌙', label: 'Night' },
]

export function TimeSwitcher() {
  const phase = useTimeOfDay((s) => s.phase)
  const setMode = useTimeOfDay((s) => s.setMode)
  const playing = useTimeOfDay((s) => s.playing)
  const speed = useTimeOfDay((s) => s.speed)
  const togglePlaying = useTimeOfDay((s) => s.togglePlaying)
  const setSpeed = useTimeOfDay((s) => s.setSpeed)

  const precip = useWeather((s) => s.precip)
  const fog = useWeather((s) => s.fog)
  const togglePrecip = useWeather((s) => s.togglePrecip)
  const toggleFog = useWeather((s) => s.toggleFog)

  return (
    <>
      <div className="time-switcher">
        {MODES.map((m) => (
          <button
            key={m.id}
            className={m.id === phase ? 'active' : ''}
            onClick={() => setMode(m.id)}
            data-mode={m.id}
          >
            <span className="emoji">{m.emoji}</span>
            {m.label}
          </button>
        ))}
      </div>

      <div className="sky-panel">
        <div className="sky-row">
          <button
            className={`orbit-btn ${playing ? 'active' : ''}`}
            onClick={togglePlaying}
            aria-pressed={playing}
          >
            <span className="emoji">{playing ? '⏸️' : '▶️'}</span>
            {playing ? 'Pause orbit' : 'Orbit'}
          </button>
          <label className="speed">
            <span>🐢</span>
            <input
              type="range"
              min={0.25}
              max={6}
              step={0.25}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label="Orbit speed"
            />
            <span>🐇</span>
            <b>{speed.toFixed(2).replace(/\.?0+$/, '')}×</b>
          </label>
        </div>
        <div className="sky-row">
          <button
            className={`wx ${precip === 'rain' ? 'active' : ''}`}
            data-wx="rain"
            onClick={() => togglePrecip('rain')}
            aria-pressed={precip === 'rain'}
          >
            <span className="emoji">🌧️</span>Rain
          </button>
          <button
            className={`wx ${precip === 'snow' ? 'active' : ''}`}
            data-wx="snow"
            onClick={() => togglePrecip('snow')}
            aria-pressed={precip === 'snow'}
          >
            <span className="emoji">❄️</span>Snow
          </button>
          <button
            className={`wx ${fog ? 'active' : ''}`}
            data-wx="fog"
            onClick={toggleFog}
            aria-pressed={fog}
          >
            <span className="emoji">🌫️</span>Fog
          </button>
        </div>
      </div>
    </>
  )
}
