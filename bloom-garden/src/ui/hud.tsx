import { useGarden } from '../state/store'

// OWNER: Person B. HTML overlay (outside the Canvas). Buttons wire to the store.
export function Hud() {
  const plantSeed = useGarden((s) => s.plantSeed)
  const toggleDusk = useGarden((s) => s.toggleDusk)
  return (
    <div className="hud">
      <button
        onClick={() =>
          plantSeed([Math.random() * 6 - 3, 0, Math.random() * 6 - 3])
        }
      >
        Plant seed
      </button>
      <button onClick={toggleDusk}>Toggle dusk</button>
    </div>
  )
}
