import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react'

// OWNER: Person B. A short guided tour of what can be touched in the garden.
// It doesn't block the scene, so visitors can try each thing while reading.

type Step = { icon: string; title: string; text: string; highlight?: string }

const STEPS: Step[] = [
  { icon: '🌸', title: 'Welcome to Bloom Garden', text: 'Drag to look around and scroll to zoom. Here is what you can play with.' },
  { icon: '💧', title: 'Make ripples', text: 'Click the river to send rings across the water. Koi nearby will dart away.' },
  { icon: '⛲', title: 'The fountain', text: 'Hover over the fountain to strengthen the spray. Click it for a big burst.' },
  { icon: '🏮', title: 'The garden path', text: 'Follow the stone path round the garden and over three bridges. Its lamps light at dusk and stay on all night. Benches line the way.' },
  {
    icon: '🌳',
    title: 'Plant seeds and trees',
    text: 'Choose Plant seed (P) or Plant tree (T), then click the grass. A green ring means there is room. Press Esc to stop.',
    highlight: '.hud',
  },
  {
    icon: '🚶',
    title: 'Walk the garden',
    text: 'Press Walk (V) and click the scene to explore on foot. WASD to move, Shift to run, Space to jump, and E to sit on a bench. Press F by a pebble on the bank to pick it up, then hold F and let go to throw it. A fast, flat throw skips across the river.',
    highlight: '.hud',
  },
  {
    icon: '🪐',
    title: 'Watch trees grow',
    text: 'Press Orbit to move the sun and moon. Trees you planted grow while it plays. The slider changes the speed.',
    highlight: '.sky-panel',
  },
  { icon: '🌦️', title: 'Change the weather', text: 'Toggle rain, snow or fog.', highlight: '.sky-panel' },
  { icon: '🌙', title: 'Time of day', text: 'Jump to dawn, day, dusk or night. Watch what the animals do after dark.', highlight: '.time-switcher' },
  {
    icon: '🐸',
    title: 'Meet the wildlife',
    text: 'Click a frog to make it jump. Butterflies, birds, squirrels and the owl react to a click too. Watch the birds drink at the small stone fountains.',
  },
]

const SEEN = 'bloom-garden-tour-seen'
const seenBefore = () => {
  try {
    return localStorage.getItem(SEEN) === 'yes'
  } catch {
    return false
  }
}
const remember = () => {
  try {
    localStorage.setItem(SEEN, 'yes')
  } catch {
    // private window: the tour just shows again next time
  }
}

const font = "'Chalkboard SE', 'Comic Sans MS', 'Comic Neue', 'Trebuchet MS', system-ui, sans-serif"
const help: CSSProperties = {
  position: 'fixed', top: 14, left: 14, zIndex: 20, width: 32, height: 32, borderRadius: '50%',
  border: '2px solid #fff', background: 'rgba(20, 24, 18, 0.65)', color: '#fff', fontFamily: font,
  fontSize: 16, fontWeight: 800, cursor: 'pointer',
}
const card: CSSProperties = {
  position: 'fixed', top: 14, left: '50%', transform: 'translateX(-50%)', zIndex: 20,
  width: 'min(340px, calc(100vw - 28px))', padding: '14px 16px', borderRadius: 18,
  border: '2px solid rgba(255, 255, 255, 0.75)', background: 'rgba(24, 34, 22, 0.86)',
  backdropFilter: 'blur(8px)', color: '#f4f8ee', fontFamily: font, fontSize: 13, lineHeight: 1.45,
}
const button: CSSProperties = {
  padding: '4px 12px', borderRadius: 999, border: '2px solid #fff', background: 'transparent',
  color: '#fff', fontFamily: font, fontSize: 12, fontWeight: 800, cursor: 'pointer',
}
const primary: CSSProperties = { ...button, background: 'linear-gradient(#7be05a, #3fb83a)' }

export function Tour() {
  const [step, setStep] = useState<number | null>(() => (seenBefore() ? null : 0))
  const [box, setBox] = useState<DOMRect | null>(null)
  const current = step === null ? null : STEPS[step]

  const close = () => {
    remember()
    setStep(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && step !== null && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])

  // Ring around the controls the current step talks about.
  useLayoutEffect(() => {
    const measure = () => {
      const target = current?.highlight ? document.querySelector(current.highlight) : null
      setBox(target ? target.getBoundingClientRect() : null)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [current])

  if (!current || step === null) {
    return (
      <button style={help} onClick={() => setStep(0)} aria-label="Show the garden tour" title="Garden tour">
        ?
      </button>
    )
  }

  const last = step === STEPS.length - 1
  return (
    <>
      {box && (
        <div
          style={{
            position: 'fixed', left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12,
            border: '3px solid #ffe14d', borderRadius: 18, boxShadow: '0 0 18px #ffe14d', pointerEvents: 'none', zIndex: 19,
          }}
        />
      )}
      <div style={card} role="dialog" aria-label="Garden tour">
        <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>
          {current.icon} {current.title}
        </div>
        <div>{current.text}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
          <span style={{ opacity: 0.7, marginRight: 'auto' }}>
            {step + 1} / {STEPS.length}
          </span>
          {!last && <button style={button} onClick={close}>Skip</button>}
          {step > 0 && <button style={button} onClick={() => setStep(step - 1)}>Back</button>}
          <button style={primary} onClick={() => (last ? close() : setStep(step + 1))}>
            {last ? 'Start exploring' : 'Next'}
          </button>
        </div>
      </div>
    </>
  )
}
