import { useMemo, useRef, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { RIVER } from './river'
import { skyState } from './sky-state'

// Koi, 35-55 cm long, cruising the river. The water is opaque, so they are drawn
// flattened just on the surface, under the lily pads, which reads as swimming
// just below it. A click on the water nearby sends them darting away.

export type Disturbance = { x: number; z: number; id: number }

const COUNT = 10
const Y = 0.044

// Samples near the middle of the garden, and the distance between neighbours.
const NEAR = RIVER.flatMap((p, i) => (Math.hypot(p.x, p.z) < 12.5 ? [i] : []))
const FIRST = NEAR[0]
const LAST = NEAR[NEAR.length - 1]
const STEP = Math.hypot(RIVER[FIRST + 1].x - RIVER[FIRST].x, RIVER[FIRST + 1].z - RIVER[FIRST].z)

const PATTERNS: [string, string, string][] = [
  ['#f7f2e8', '#e8571f', '#f7f2e8'], // kohaku: white and red-orange
  ['#f7f2e8', '#e8571f', '#1c1a1a'], // sanke: with black
  ['#f29a1f', '#ffc247', '#f29a1f'], // gold
  ['#1c1a1a', '#e8571f', '#f7f2e8'], // showa
]

type Koi = {
  s: number // position along the river, in samples
  dir: 1 | -1
  across: number
  wanted: number
  speed: number
  burst: number
  phase: number
  heading: number
  seen: number // last disturbance reacted to
  x: number
  z: number
}

// Unit-length fish along +Z (head forward), with fins, painted with patches.
function makeKoiGeometry(pattern: [string, string, string], seed: number) {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const [base, patch, spot] = pattern.map((c) => new THREE.Color(c))
  const color = new THREE.Color()
  const paint = (x: number, z: number) => {
    const a = Math.sin(z * 11 + seed) + Math.sin(x * 31 + z * 5 + seed * 2.3)
    const b = Math.sin(z * 23 + seed * 1.7) * Math.sin(x * 47 + seed)
    color.copy(a > 0.55 ? patch : base)
    if (b > 0.55) color.copy(spot)
    return color
  }
  const vertex = (x: number, y: number, z: number, c: THREE.Color) => {
    positions.push(x, y, z)
    colors.push(c.r, c.g, c.b)
    return positions.length / 3 - 1
  }

  const RINGS = 22
  const SIDES = 12
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS // 0 tail .. 1 nose
    const z = t - 0.5
    const width = 0.125 * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.04 + t * 0.9)), 0.9) * (t < 0.25 ? 0.35 + t * 2.6 : 1)
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2
      const x = Math.cos(a) * width
      vertex(x, Math.sin(a) * width * 0.35, z, paint(x, z))
    }
    if (i === 0) continue
    for (let k = 0; k < SIDES; k++) {
      const p = (i - 1) * SIDES + k
      const q = (i - 1) * SIDES + ((k + 1) % SIDES)
      indices.push(p, q, p + SIDES, q, q + SIDES, p + SIDES)
    }
  }

  const fin = (points: [number, number][], y: number) => {
    const ids = points.map(([x, z]) => vertex(x, y, z, paint(x, z).clone().lerp(new THREE.Color('#ffffff'), 0.35)))
    for (let i = 1; i < ids.length - 1; i++) indices.push(ids[0], ids[i], ids[i + 1])
  }
  fin([[0, -0.46], [0.15, -0.7], [0.035, -0.62], [0, -0.64], [-0.035, -0.62], [-0.15, -0.7]], 0.004) // tail
  fin([[0.1, 0.2], [0.24, 0.07], [0.14, 0.08]], 0)
  fin([[-0.1, 0.2], [-0.14, 0.08], [-0.24, 0.07]], 0)
  fin([[0.07, -0.12], [0.15, -0.24], [0.06, -0.2]], 0)
  fin([[-0.07, -0.12], [-0.06, -0.2], [-0.15, -0.24]], 0)
  // eyes
  const dark = new THREE.Color('#0d0d0d')
  for (const side of [1, -1]) {
    fin([], 0)
    const ids = [[0.052, 0.4], [0.075, 0.385], [0.052, 0.37]].map(([x, z]) => vertex(side * x, 0.03, z, dark))
    indices.push(...ids)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const random = (min: number, max: number) => min + Math.random() * (max - min)

export function KoiSchool({ disturbance }: { disturbance: MutableRefObject<Disturbance> }) {
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const fish = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => {
        const geometry = makeKoiGeometry(PATTERNS[i % PATTERNS.length], i * 2.17 + 1)
        const state: Koi = {
          s: FIRST + ((i + Math.random()) / COUNT) * (LAST - FIRST),
          dir: i % 3 === 0 ? -1 : 1,
          across: random(-0.6, 0.6),
          wanted: random(-0.7, 0.7),
          speed: random(0.18, 0.4),
          burst: 0,
          phase: random(0, 6.28),
          heading: 0,
          seen: 0,
          x: 0,
          z: 0,
        }
        return { geometry, rest: geometry.attributes.position.array.slice() as Float32Array, length: random(0.35, 0.55), state }
      }),
    [],
  )

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const calm = 0.55 + 0.45 * skyState.dayness // slower at night
    fish.forEach(({ geometry, rest, length, state: k }, i) => {
      const mesh = meshes.current[i]
      if (!mesh) return

      const d = disturbance.current
      if (d.id !== k.seen) {
        k.seen = d.id
        if (Math.hypot(k.x - d.x, k.z - d.z) < 2.2) {
          const p = RIVER[Math.round(k.s)]
          // along the river and across it, both away from the splash
          k.dir = (k.x - d.x) * p.nz - (k.z - d.z) * p.nx >= 0 ? 1 : -1
          k.wanted = (k.x - d.x) * p.nx + (k.z - d.z) * p.nz >= 0 ? 0.9 : -0.9
          k.burst = 1
        }
      }
      k.burst = Math.max(0, k.burst - dt * 0.8)

      const speed = k.speed * calm * (1 + k.burst * 4)
      k.s += (k.dir * speed * dt) / STEP
      if (k.s > LAST - 1) k.dir = -1
      if (k.s < FIRST + 1) k.dir = 1
      k.s = THREE.MathUtils.clamp(k.s, FIRST, LAST - 1)
      if (Math.random() < dt * 0.25) k.wanted = random(-0.8, 0.8)

      const index = Math.floor(k.s)
      const a = RIVER[index]
      const b = RIVER[index + 1]
      const f = k.s - index
      // wanted is a share of the half-width, so the fish never leaves the water
      const half = (k.wanted >= 0 ? a.left : a.right) - 0.35
      k.across += (k.wanted * Math.max(0, half) - k.across) * Math.min(1, dt * (0.6 + k.burst * 3))
      const x = a.x + (b.x - a.x) * f + a.nx * k.across
      const z = a.z + (b.z - a.z) * f + a.nz * k.across
      if (k.x || k.z) {
        const target = Math.atan2(x - k.x, z - k.z)
        k.heading += Math.atan2(Math.sin(target - k.heading), Math.cos(target - k.heading)) * Math.min(1, dt * 5)
      } else k.heading = Math.atan2((b.x - a.x) * k.dir, (b.z - a.z) * k.dir)
      k.x = x
      k.z = z

      mesh.position.set(x, Y, z)
      mesh.rotation.y = k.heading

      // swimming wave that grows toward the tail
      k.phase += dt * (3 + speed * 14)
      const position = geometry.attributes.position as THREE.BufferAttribute
      for (let v = 0; v < position.count; v++) {
        const along = rest[v * 3 + 2]
        const tail = Math.max(0, 0.5 - along)
        position.setX(v, rest[v * 3] + Math.sin(k.phase + along * 6) * 0.1 * tail * tail)
      }
      position.needsUpdate = true
    })
  })

  return (
    <group>
      {fish.map(({ geometry, length }, i) => (
        <mesh
          key={i}
          ref={(m) => (meshes.current[i] = m)}
          geometry={geometry}
          scale={[length, length * 0.25, length]}
          frustumCulled={false}
          raycast={() => null}
          userData={{ noOcclude: true }}
        >
          <meshStandardMaterial vertexColors color="#d4ecf0" roughness={0.3} side={THREE.DoubleSide} transparent opacity={0.92} />
        </mesh>
      ))}
    </group>
  )
}
