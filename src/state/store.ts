import { create } from 'zustand'

// OWNER: Person B. Shared, minimal UI state. Keep it small.

// World layout — mirrors Person A's ground.tsx / props.tsx. Keep in sync.
export const POND = { x: -2, z: 4, r: 3 }
export const FOUNTAIN = { x: 3, z: -1, basinR: 1.35, basinY: 0.5, spoutY: 1.6 }
export const PLANT_BOUNDS = 10
export const MAX_PLANTS = 40
const MIN_PLANT_SPACING = 0.6

// Keep-out circles: [x, z, radius]
const OBSTACLES: [number, number, number][] = [
  [POND.x, POND.z, 3.8],
  [FOUNTAIN.x, FOUNTAIN.z, 2.2],
  // trees
  [-8, -5, 1], [7, -7, 1], [-6, 8, 1], [9, 5, 1], [0, -9, 1],
  // rocks
  [1.2, 4.5, 0.7], [-5, 3.2, 0.7], [5.5, 2.5, 0.7],
]

export type Seed = {
  id: number
  position: [number, number, number]
  variant: 0 | 1 | 2
}

export function isPlantable(x: number, z: number, seeds: Seed[]) {
  if (Math.abs(x) > PLANT_BOUNDS || Math.abs(z) > PLANT_BOUNDS) return false
  if (OBSTACLES.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) <= r)) return false
  return seeds.every(
    (s) => Math.hypot(x - s.position[0], z - s.position[2]) >= MIN_PLANT_SPACING,
  )
}

function randomPlantableSpot(seeds: Seed[]): [number, number, number] | null {
  // Bias toward the middle of the garden so new plants are easy to see.
  const range = 7
  for (let i = 0; i < 30; i++) {
    const x = (Math.random() * 2 - 1) * range
    const z = (Math.random() * 2 - 1) * range
    if (isPlantable(x, z, seeds)) return [x, 0, z]
  }
  return null
}

interface GardenState {
  seeds: Seed[]
  plantSeed: (position?: [number, number, number]) => void
  clearSeeds: () => void
  plantMode: boolean
  setPlantMode: (on: boolean) => void
  dusk: boolean
  toggleDusk: () => void
}

let nextId = 1

export const useGarden = create<GardenState>((set) => ({
  seeds: [],
  plantSeed: (position) =>
    set((s) => {
      const spot = position ?? randomPlantableSpot(s.seeds)
      if (!spot || !isPlantable(spot[0], spot[2], s.seeds)) return s
      const id = nextId++
      const seed: Seed = { id, position: spot, variant: (id % 3) as Seed['variant'] }
      // Oldest plant makes way once the garden is full.
      return { seeds: [...s.seeds, seed].slice(-MAX_PLANTS) }
    }),
  clearSeeds: () => set({ seeds: [] }),
  plantMode: false,
  setPlantMode: (on) => set({ plantMode: on }),
  dusk: false,
  toggleDusk: () => set((s) => ({ dusk: !s.dusk })),
}))
