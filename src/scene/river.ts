import * as THREE from 'three'
import { FLAT_RADIUS, groundHeight } from './terrain'

// Shape of the river, shared by ground, water, props and planting rules.
// It flows diagonally from the south-west (-x, +z) to the north-east (+x, -z).

const COURSE: [number, number][] = [
  [-46, 35], [-29, 23], [-19, 18], [-11, 13], [-3.5, 8.5], [-1.2, 4], [-3.2, 0],
  [-1.5, -4], [3, -5.8], [4.2, -10], [10, -15], [18, -18], [29, -26], [45, -40],
]

const SEGMENTS = 560
const ACROSS = 6 // strips across the width, so the ribbon can follow the curve

export type RiverPoint = {
  x: number
  z: number
  nx: number // unit normal across the river
  nz: number
  left: number // water half-width on the +normal side
  right: number // water half-width on the -normal side
}

const curve = new THREE.CatmullRomCurve3(
  COURSE.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'centripetal',
)

// Each bank wobbles on its own, which makes the shoreline irregular.
export const RIVER: RiverPoint[] = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
  const t = i / SEGMENTS
  const p = curve.getPointAt(t)
  const tangent = curve.getTangentAt(t)
  const s = t * curve.getLength()
  return {
    x: p.x,
    z: p.z,
    nx: -tangent.z,
    nz: tangent.x,
    left: 1.4 + 0.3 * Math.sin(s * 0.7) + 0.15 * Math.sin(s * 1.9 + 1),
    right: 1.4 + 0.3 * Math.sin(s * 0.53 + 2) + 0.15 * Math.sin(s * 1.6 + 4),
  }
})

// Distance from (x, z) to the water's edge. Negative means in the water.
export function distanceToRiver(x: number, z: number) {
  let best = Infinity
  let nearest = RIVER[0]
  for (const point of RIVER) {
    const d = Math.hypot(x - point.x, z - point.z)
    if (d < best) {
      best = d
      nearest = point
    }
  }
  const side = (x - nearest.x) * nearest.nx + (z - nearest.z) * nearest.nz
  return best - (side >= 0 ? nearest.left : nearest.right)
}

// A point at river sample `index`, offset across it: -1 = one edge, 1 = the other.
export function riverSpot(index: number, across: number): [number, number] {
  const p = RIVER[index]
  const reach = across * (across >= 0 ? p.left : p.right)
  return [p.x + p.nx * reach, p.z + p.nz * reach]
}

export function nearestIndex(x: number, z: number) {
  let index = 0
  RIVER.forEach((p, i) => {
    if (Math.hypot(x - p.x, z - p.z) < Math.hypot(x - RIVER[index].x, z - RIVER[index].z)) index = i
  })
  return index
}

// The reflector has to be flat, so the water is split where the ground starts to curve.
const isFlat = (p: RiverPoint) => Math.hypot(p.x, p.z) + Math.max(p.left, p.right) + 0.6 <= FLAT_RADIUS
const FLAT_FIRST = RIVER.findIndex(isFlat)
let flatLast = FLAT_FIRST
while (flatLast < SEGMENTS && isFlat(RIVER[flatLast + 1])) flatLast++

export const FLAT_REACH: [number, number] = [FLAT_FIRST, flatLast]
export const OUTER_REACHES: [number, number][] = [[0, FLAT_FIRST], [flatLast, SEGMENTS]]

// Ribbon along the river between two samples, `extra` wider on each side, draped
// over the ground. Built in the XY plane so a mesh rotated -90deg about X lays it
// flat (the reflector needs a local +Z normal).
export function riverGeometry(extra: number, [first, last]: [number, number] = [0, SEGMENTS]) {
  const positions: number[] = []
  const indices: number[] = []
  for (let i = first; i <= last; i++) {
    const p = RIVER[i]
    for (let k = 0; k <= ACROSS; k++) {
      const offset = p.left + extra - (k / ACROSS) * (p.left + p.right + 2 * extra)
      const x = p.x + p.nx * offset
      const z = p.z + p.nz * offset
      positions.push(x, -z, groundHeight(x, z))
    }
    if (i === last) continue
    for (let k = 0; k < ACROSS; k++) {
      const a = (i - first) * (ACROSS + 1) + k
      const b = a + ACROSS + 1
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Where the footbridge crosses.
export const BRIDGE_INDEX = nearestIndex(-1.4, 3.2)

// Footbridges: the central one, plus two where the garden path crosses the river.
export const BRIDGES = [BRIDGE_INDEX, nearestIndex(-2.8, 7.4), nearestIndex(4.9, -11)]

// Placement of the bridge at a river sample. The two ends sit on the banks.
export function bridgeFrame(index: number) {
  const p = RIVER[index]
  const shift = (p.left - p.right) / 2
  const x = p.x + p.nx * shift
  const z = p.z + p.nz * shift
  const length = p.left + p.right + 1.8 // reaches past both banks
  const end = (side: 1 | -1, beyond = 0): [number, number] => [
    x + p.nx * side * (length / 2 + beyond),
    z + p.nz * side * (length / 2 + beyond),
  ]
  return { x, z, nx: p.nx, nz: p.nz, length, angle: Math.atan2(-p.nz, p.nx), end }
}
