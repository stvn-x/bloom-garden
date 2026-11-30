import { create } from 'zustand'
import { distanceToRiver } from '../scene/river'
import { distanceToPath } from '../scene/path'
import { blockedByFurniture } from '../scene/furniture'
import { TREE_SPECS } from '../scene/trees'

// OWNER: Person B. Shared, minimal UI state. Keep it small.

// World layout — mirrors Person A's props.tsx. The river lives in scene/river.ts.
export const FOUNTAIN = { x: 3, z: -1, basinR: 1.35, basinY: 0.5, spoutY: 1.6 }
export const PLANT_BOUNDS = 10
export const MAX_PLANTS = 40
export const MAX_TREES = 12
const MIN_TREE_SPACING = 1.8
const MIN_PLANT_SPACING = 0.6

// Keep-out circles: [x, z, radius]
const OBSTACLES: [number, number, number][] = [
  [FOUNTAIN.x, FOUNTAIN.z, 2.2],
  // trees
  ...TREE_SPECS.map((t): [number, number, number] => [t.x, t.z, t.scale]),
  // rocks
  [5.5, 2.5, 0.7],
]

export type Seed = {
  id: number
  position: [number, number, number]
  variant: 0 | 1 | 2 // 0 tulip, 1 bush, 2 tree
}

export type PlantKind = 'seed' | 'tree'
const TREE_VARIANT = 2

export function isPlantable(x: number, z: number, seeds: Seed[], kind: PlantKind = 'seed') {
  if (Math.abs(x) > PLANT_BOUNDS || Math.abs(z) > PLANT_BOUNDS) return false
  if (distanceToRiver(x, z) < 0.8) return false // water and muddy bank
  const tree = kind === 'tree'
  const room = tree ? 0.8 : 0 // a tree needs space to grow into
  if (distanceToPath(x, z) < 0.75 + room * 0.6) return false // keep the path walkable
  if (blockedByFurniture(x, z, 0.35 + room)) return false // benches and bird fountains
  if (OBSTACLES.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) <= r + room)) return false
  return seeds.every((s) => {
    const gap = tree && s.variant === TREE_VARIANT ? MIN_TREE_SPACING : MIN_PLANT_SPACING
    return Math.hypot(x - s.position[0], z - s.position[2]) >= gap
  })
}

function randomPlantableSpot(seeds: Seed[], kind: PlantKind): [number, number, number] | null {
  // Bias toward the middle of the garden so new plants are easy to see.
  const range = 7
  for (let i = 0; i < 30; i++) {
    const x = (Math.random() * 2 - 1) * range
    const z = (Math.random() * 2 - 1) * range
    if (isPlantable(x, z, seeds, kind)) return [x, 0, z]
  }
  return null
}

interface GardenState {
  seeds: Seed[]
  plantSeed: (position?: [number, number, number], kind?: PlantKind) => void
  clearSeeds: () => void
  plantMode: boolean
  plantKind: PlantKind
  setPlantMode: (on: boolean, kind?: PlantKind) => void
  dusk: boolean
  toggleDusk: () => void
}

let nextId = 1

export const useGarden = create<GardenState>((set) => ({
  seeds: [],
  plantSeed: (position, kind = 'seed') =>
    set((s) => {
      const spot = position ?? randomPlantableSpot(s.seeds, kind)
      if (!spot || !isPlantable(spot[0], spot[2], s.seeds, kind)) return s
      const id = nextId++
      const variant = (kind === 'tree' ? TREE_VARIANT : id % 2) as Seed['variant']
      let seeds = [...s.seeds, { id, position: spot, variant }]
      // Oldest makes way once there are too many trees, or the garden is full.
      const trees = seeds.filter((p) => p.variant === TREE_VARIANT)
      if (trees.length > MAX_TREES) seeds = seeds.filter((p) => p !== trees[0])
      return { seeds: seeds.slice(-MAX_PLANTS) }
    }),
  clearSeeds: () => set({ seeds: [] }),
  plantMode: false,
  plantKind: 'seed',
  setPlantMode: (on, kind) => set((s) => ({ plantMode: on, plantKind: kind ?? s.plantKind })),
  dusk: false,
  toggleDusk: () => set((s) => ({ dusk: !s.dusk })),
}))
