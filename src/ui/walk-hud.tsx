import type { CSSProperties } from 'react'
import { usePlayer } from '../state/player'

// OWNER: Person B. Overlay while walking: crosshair, controls and prompts.
const font = "'Chalkboard SE', 'Comic Sans MS', 'Comic Neue', 'Trebuchet MS', system-ui, sans-serif"
const pill: CSSProperties = {
  padding: '6px 12px', borderRadius: 999, background: 'rgba(20, 24, 18, 0.7)', color: '#f4f8ee',
  fontFamily: font, fontSize: 13, fontWeight: 700, pointerEvents: 'none',
}

export function WalkHud() {
  const { locked, prompt, charge, setWalking } = usePlayer()
  return (
    <>
      {locked ? (
        <div style={{ position: 'fixed', left: '50%', top: '50%', width: 6, height: 6, margin: -3, borderRadius: '50%', background: 'rgba(255,255,255,0.85)', boxShadow: '0 0 3px #000', zIndex: 10, pointerEvents: 'none' }} />
      ) : (
        <div style={{ ...pill, position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', zIndex: 10, fontSize: 16, padding: '10px 18px' }}>
          Click to look around
        </div>
      )}
      {charge > 0 && (
        // throw strength
        <div style={{ position: 'fixed', left: '50%', top: '56%', width: 120, height: 8, marginLeft: -60, borderRadius: 4, background: 'rgba(0,0,0,0.45)', zIndex: 10, pointerEvents: 'none' }}>
          <div style={{ width: `${charge * 100}%`, height: '100%', borderRadius: 4, background: charge > 0.95 ? '#ff8a3d' : '#ffe14d' }} />
        </div>
      )}
      {prompt && (
        <div style={{ ...pill, position: 'fixed', left: '50%', top: '62%', transform: 'translateX(-50%)', zIndex: 10, fontSize: 15 }}>
          {prompt}
        </div>
      )}
      <div style={{ position: 'fixed', left: 14, bottom: 14, zIndex: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', maxWidth: 'calc(100vw - 300px)' }}>
        <button
          onClick={(e) => {
            e.currentTarget.blur()
            setWalking(false)
          }}
          style={{ padding: '6px 12px', borderRadius: 999, border: '2px solid #fff', background: 'linear-gradient(#5fd1c4, #2a8f86)', color: '#fff', fontFamily: font, fontSize: 13, fontWeight: 800, cursor: 'pointer' }}
        >
          🚶 Leave walk (V)
        </button>
        <span style={pill}>WASD move · Shift run · Space jump · E sit · F pebble · Esc free the mouse</span>
      </div>
    </>
  )
}
