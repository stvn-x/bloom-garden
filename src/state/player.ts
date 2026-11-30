import { create } from 'zustand'

// OWNER: Person B. First-person walking mode, shared by the camera and the HUD.
interface PlayerState {
  walking: boolean
  locked: boolean // mouse captured for looking around
  seated: boolean
  prompt: string | null // e.g. "Press E to sit"
  setWalking: (on: boolean) => void
  set: (part: Partial<Pick<PlayerState, 'locked' | 'seated' | 'prompt'>>) => void
}

export const usePlayer = create<PlayerState>((set) => ({
  walking: false,
  locked: false,
  seated: false,
  prompt: null,
  setWalking: (walking) => set({ walking, seated: false, prompt: null }),
  set: (part) => set(part),
}))
