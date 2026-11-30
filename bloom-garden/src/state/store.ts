import { create } from 'zustand'

// OWNER: Person B. Shared, minimal UI state. Keep it small.
export type Seed = { id: number; position: [number, number, number] }

interface GardenState {
  seeds: Seed[]
  plantSeed: (position?: [number, number, number]) => void
  dusk: boolean
  toggleDusk: () => void
}

let nextId = 1

export const useGarden = create<GardenState>((set) => ({
  seeds: [],
  plantSeed: (position = [0, 0, 0]) =>
    set((s) => ({ seeds: [...s.seeds, { id: nextId++, position }] })),
  dusk: false,
  toggleDusk: () => set((s) => ({ dusk: !s.dusk })),
}))
