import { useEffect, type CSSProperties, type MouseEvent } from 'react'
import { MAX_PLANTS, useGarden } from '../state/store'

// OWNER: Person B. HTML overlay (outside the Canvas). Buttons wire to the store.
const active: CSSProperties = { outline: '4px solid #ffe14d' }
const scatter: CSSProperties = { background: 'linear-gradient(#c58bff, #8a4fe0)' }
const clear: CSSProperties = { background: 'linear-gradient(#9aa7b8, #637083)' }
// Stop short of the sky panel (bottom-right) and wrap onto more rows instead.
const bar: CSSProperties = { flexWrap: 'wrap', maxWidth: 'max(320px, calc(100vw - 410px))' }
const chip: CSSProperties = {
  alignSelf: 'center',
  padding: '6px 10px',
  borderRadius: 999,
  background: 'rgba(20, 24, 18, 0.72)',
  color: '#eef3e6',
  fontSize: 13,
}

// Drop focus after a click so keyboard shortcuts don't re-trigger the button.
const press = (action: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  e.currentTarget.blur()
  action()
}

export function Hud() {
  const plantMode = useGarden((s) => s.plantMode)
  const setPlantMode = useGarden((s) => s.setPlantMode)
  const plantSeed = useGarden((s) => s.plantSeed)
  const clearSeeds = useGarden((s) => s.clearSeeds)
  const toggleDusk = useGarden((s) => s.toggleDusk)
  const count = useGarden((s) => s.seeds.length)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const { plantMode, setPlantMode } = useGarden.getState()
      if (e.key === 'Escape') setPlantMode(false)
      else if (e.key.toLowerCase() === 'p') setPlantMode(!plantMode)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="hud" style={bar}>
      {/* index.css styles and adds emoji to the first two buttons: keep this order */}
      <button
        aria-pressed={plantMode}
        style={plantMode ? active : undefined}
        onClick={press(() => setPlantMode(!plantMode))}
      >
        {plantMode ? 'Planting… (Esc)' : 'Plant seed'}
      </button>
      <button onClick={press(toggleDusk)}>Toggle dusk</button>
      <button style={scatter} onClick={press(() => { for (let i = 0; i < 5; i++) plantSeed() })}>
        🎲 Scatter 5
      </button>
      <button style={clear} onClick={press(clearSeeds)}>
        🧹 Clear
      </button>
      <span style={chip}>{count}/{MAX_PLANTS}</span>
    </div>
  )
}
