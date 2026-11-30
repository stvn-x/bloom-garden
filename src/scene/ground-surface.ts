import { distanceToPath } from './path'
import { BRIDGES, bridgeFrame } from './river'
import { groundHeight } from './terrain'
import type { Surface } from './footsteps'

// What is underfoot anywhere in the garden: grass, the stone path or a bridge
// deck. Shared by the walker and thrown pebbles.

const DECKS = BRIDGES.map(bridgeFrame)
export const START_BRIDGE = DECKS[0]
const RISE = 0.7 // matches the bridge model in props.tsx

export function deckAt(x: number, z: number) {
  for (const d of DECKS) {
    const dx = x - d.x
    const dz = z - d.z
    const across = dx * d.nx + dz * d.nz // along the walkway
    const side = -dx * d.nz + dz * d.nx
    if (Math.abs(across) <= d.length / 2 && Math.abs(side) <= 0.58) {
      return { top: 0.15 + Math.sin((across / d.length + 0.5) * Math.PI) * RISE, across, side, length: d.length }
    }
  }
  return null
}

export function surfaceAt(x: number, z: number) {
  const deck = deckAt(x, z)
  return deck ? Math.max(deck.top, groundHeight(x, z)) : groundHeight(x, z)
}

export function surfaceKind(x: number, z: number): Surface {
  if (deckAt(x, z)) return 'wood'
  return distanceToPath(x, z) < 0.55 ? 'stone' : 'grass'
}
