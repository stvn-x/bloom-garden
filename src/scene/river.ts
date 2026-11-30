import * as THREE from 'three'

// Shape of the river, shared by ground, water, props and planting rules.
// It flows diagonally from the south-west (-x, +z) to the north-east (+x, -z).

const COURSE: [number, number][] = [
  [-29, 23], [-19, 18], [-11, 13], [-3.5, 8.5], [-1.2, 4], [-3.2, 0],
  [-1.5, -4], [3, -5.8], [4.2, -10], [10, -15], [18, -18], [29, -26],
]

const SEGMENTS = 320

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

// Ribbon along the river, `extra` wider on each side. Built in the XY plane so a
// mesh rotated -90deg about X lays it flat (the reflector needs a local +Z normal).
export function riverGeometry(extra: number) {
  const positions: number[] = []
  const indices: number[] = []
  RIVER.forEach((p, i) => {
    const l = p.left + extra
    const r = p.right + extra
    positions.push(p.x + p.nx * l, -(p.z + p.nz * l), 0)
    positions.push(p.x - p.nx * r, -(p.z - p.nz * r), 0)
    if (i === SEGMENTS) return
    const a = i * 2
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Where the footbridge crosses.
export const BRIDGE_INDEX = nearestIndex(-1.4, 3.2)
