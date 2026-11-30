// Something hit the water. The river (ripples, koi) and the frogs listen.
export type Splash = { x: number; y: number; z: number; strength: number; water: 'river' | 'basin' | 'bowl' }

const listeners = new Set<(splash: Splash) => void>()

export function onSplash(listener: (splash: Splash) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitSplash(splash: Splash) {
  listeners.forEach((listener) => listener(splash))
}
