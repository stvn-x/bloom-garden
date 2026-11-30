import { useEffect, type CSSProperties, type MouseEvent } from 'react'
import { MAX_PLANTS, useGarden } from '../state/store'
import { Tour } from './tour'
import { WalkHud } from './walk-hud'
import { usePlayer } from '../state/player'

// OWNER: Person B. HTML overlay (outside the Canvas). Buttons wire to the store.
const active: CSSProperties = { outline: '4px solid #ffe14d' }
const treeButton: CSSProperties = { background: 'linear-gradient(#b98a52, #7d5a33)' }
const scatter: CSSProperties = { background: 'linear-gradient(#c58bff, #8a4fe0)' }
const walk: CSSProperties = { background: 'linear-gradient(#5fd1c4, #2a8f86)' }
const clear: CSSProperties = { background: 'linear-gradient(#9aa7b8, #637083)' }
// Stop short of the sky panel (bottom-right) and wrap onto more rows instead.
const bar: CSSProperties = { flexWrap: 'wrap', maxWidth: 'max(320px, calc(100vw - 300px))' }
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
  const plantKind = useGarden((s) => s.plantKind)
  const setPlantMode = useGarden((s) => s.setPlantMode)
  const plantSeed = useGarden((s) => s.plantSeed)
  const clearSeeds = useGarden((s) => s.clearSeeds)
  const toggleDusk = useGarden((s) => s.toggleDusk)
  const count = useGarden((s) => s.seeds.length)
  const walking = usePlayer((s) => s.walking)
  const setWalking = usePlayer((s) => s.setWalking)

  const planting = (kind: 'seed' | 'tree') => plantMode && plantKind === kind
  const toggle = (kind: 'seed' | 'tree') => setPlantMode(!planting(kind), kind)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.target instanceof HTMLInputElement) return
      const { plantMode, plantKind, setPlantMode } = useGarden.getState()
      const key = e.key.toLowerCase()
      const player = usePlayer.getState()
      if (key === 'v') {
        setPlantMode(false)
        player.setWalking(!player.walking)
        return
      }
      if (player.walking) return // planting keys don't apply on foot
      if (e.key === 'Escape') setPlantMode(false)
      else if (key === 'p') setPlantMode(!(plantMode && plantKind === 'seed'), 'seed')
      else if (key === 't') setPlantMode(!(plantMode && plantKind === 'tree'), 'tree')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      {/* outside .hud so its buttons don't pick up the bar's styles */}
      <Tour />
      {walking && <WalkHud />}
      {!walking && (
        <div className="hud" style={bar}>
          {/* index.css styles and adds emoji to the first two buttons: keep this order */}
          <button
            aria-pressed={planting('seed')}
            style={planting('seed') ? active : undefined}
            onClick={press(() => toggle('seed'))}
          >
            {planting('seed') ? 'Planting… (Esc)' : 'Plant seed'}
          </button>
          <button onClick={press(toggleDusk)}>Toggle dusk</button>
          <button
            aria-pressed={planting('tree')}
            style={planting('tree') ? { ...treeButton, ...active } : treeButton}
            title="Trees grow while the orbit is playing"
            onClick={press(() => toggle('tree'))}
          >
            {planting('tree') ? '🌳 Planting… (Esc)' : '🌳 Plant tree'}
          </button>
          <button style={scatter} onClick={press(() => { for (let i = 0; i < 5; i++) plantSeed() })}>
            🎲 Scatter 5
          </button>
          <button
            style={walk}
            title="Explore on foot"
            onClick={press(() => {
              setPlantMode(false)
              setWalking(true)
            })}
          >
            🚶 Walk (V)
          </button>
          <button style={clear} onClick={press(clearSeeds)}>
            🧹 Clear
          </button>
          <span style={chip}>{count}/{MAX_PLANTS}</span>
        </div>
      )}
    </>
  )
}
