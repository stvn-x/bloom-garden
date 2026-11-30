// The world is a small planet: flat inside FLAT_RADIUS (everything is placed there), then it
// curves away like the Earth so the horizon dips and the garden reads as rounded.
export const FLAT_RADIUS = 14
const PLANET_RADIUS = 50

// Height of the ground at (x, z): 0 in the garden, negative past FLAT_RADIUS.
export function groundHeight(x: number, z: number) {
  const over = Math.max(0, Math.hypot(x, z) - FLAT_RADIUS)
  return -(over * over) / (2 * PLANET_RADIUS)
}
