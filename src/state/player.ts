import { create } from 'zustand'

// OWNER: Person B. First-person walking mode, shared by the camera and the HUD.
interface PlayerState {
  walking: boolean
  locked: boolean // mouse captured for looking around
  seated: boolean
  prompt: string | null // e.g. "Press E to sit"
  holding: boolean // a pebble in hand
  charge: number // 0..1 while winding up a throw
  setWalking: (on: boolean) => void
  set: (part: Partial<Pick<PlayerState, 'locked' | 'seated' | 'prompt' | 'holding' | 'charge'>>) => void
}

export const usePlayer = create<PlayerState>((set) => ({
  walking: false,
  locked: false,
  seated: false,
  prompt: null,
  holding: false,
  charge: 0,
  setWalking: (walking) => set({ walking, seated: false, prompt: null, charge: 0 }),
  set: (part) => set(part),
}))
