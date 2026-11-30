import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { flowerSpots, groundY, mulberry32 } from './nature'
import { TREE_SPECS } from './trees'
import { distanceToRiver } from './river'
import { distanceToPath } from './path'
import { blockedByFurniture } from './furniture'

// OWNER: Person C (ambient life). Wind-blown grass, wildflower meadows and toadstools
// across the whole 60x60 world. Everything is instanced (a handful of draw calls) and the
// wind sway runs in the vertex shader, so thousands of plants cost almost no CPU.

// ---------- layout (mirrors Person A's props so nothing grows through them) ----------
// Person A's ground is a small planet: flat inside r=14, then curves down (groundY, nature.tsx).
const EXTENT = 36 // plant out to here; beyond it the planet curves out of view

const TREES: [number, number, number][] = TREE_SPECS.map((t) => [t.x, t.z, t.scale])
// [x, z, radius]
const BLOCKERS: [number, number, number][] = [
  [3, -1, 2.0], // fountain base
  [1.2, 4.5, 0.5], // rocks
  [-5, 3.2, 0.4],
  [5.5, 2.5, 0.6],
  ...TREES.map(([x, z, s]) => [x, z, 0.55 * s] as [number, number, number]),
]

function blocked(x: number, z: number, pad: number) {
  if (Math.hypot(x, z) > EXTENT) return true
  for (const [bx, bz, r] of BLOCKERS) {
    const dx = x - bx
    const dz = z - bz
    if (dx * dx + dz * dz < (r + pad) * (r + pad)) return true
  }
  if (distanceToPath(x, z) < pad + 0.6) return true // the stone path stays clear
  if (blockedByFurniture(x, z, pad + 0.12)) return true // benches and bird fountains
  // keep out of Person B's river (and a little off its banks)
  return distanceToRiver(x, z) < pad + 0.25
}

function scatter(count: number, rand: () => number, pad: number) {
  const pts: [number, number][] = []
  let guard = 0
  while (pts.length < count && guard++ < count * 30) {
    const x = (rand() * 2 - 1) * EXTENT
    const z = (rand() * 2 - 1) * EXTENT
    if (!blocked(x, z, pad)) pts.push([x, z])
  }
  return pts
}

// Natural meadow distribution: most flowers grow in soft patches, a few are scattered.
function meadow(count: number, rand: () => number, patches: number, patchR: number, loose: number) {
  const centers = Array.from({ length: patches }, () => [(rand() * 2 - 1) * EXTENT, (rand() * 2 - 1) * EXTENT])
  const pts: [number, number][] = []
  let guard = 0
  while (pts.length < count && guard++ < count * 30) {
    let x: number
    let z: number
    if (rand() < loose) {
      x = (rand() * 2 - 1) * EXTENT
      z = (rand() * 2 - 1) * EXTENT
    } else {
      const [cx, cz] = centers[Math.floor(rand() * centers.length)]
      // roughly gaussian offset -> dense middle, soft edges
      const r = patchR * Math.sqrt(-2 * Math.log(1 - rand() * 0.999)) * 0.5
      const a = rand() * Math.PI * 2
      x = cx + Math.cos(a) * r
      z = cz + Math.sin(a) * r
    }
    if (!blocked(x, z, 0.15)) pts.push([x, z])
  }
  return pts
}

// ---------- shared wind (vertex shader) ----------
// Displacement depends on world-space height, so a flower head (its own instance) moves
// exactly with the top of its stem.
const wind = { uTime: { value: 0 } }

const WIND_VERTEX = /* glsl */ `
  vec4 mvPosition = vec4( transformed, 1.0 );
  vec3 root = vec3( 0.0 );
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    root = instanceMatrix[3].xyz;
  #endif
  vec4 worldPos = modelMatrix * mvPosition;
  // height above the curved ground under this plant (same formula as groundY)
  float over = max( length( root.xz ) - 14.0, 0.0 );
  float h = max( worldPos.y + over * over / 100.0, 0.0 );
  float gust = sin( uTime * 1.7 + root.x * 0.35 + root.z * 0.22 ) * 0.6
             + sin( uTime * 3.3 + root.x * 1.3 - root.z * 0.9 ) * 0.25;
  mvPosition.x += gust * h * h * uWindAmp;
  mvPosition.z += ( gust * 0.4 + 0.2 ) * h * h * uWindAmp * 0.6;
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
`

function windMaterial(params: THREE.MeshStandardMaterialParameters, amp: number) {
  const m = new THREE.MeshStandardMaterial(params)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind.uTime
    shader.uniforms.uWindAmp = { value: amp }
    shader.vertexShader =
      'uniform float uTime;\nuniform float uWindAmp;\n' +
      shader.vertexShader.replace('#include <project_vertex>', WIND_VERTEX)
  }
  m.customProgramCacheKey = () => 'bloom-garden-wind'
  return m
}

function WindClock() {
  useFrame(({ clock }) => {
    wind.uTime.value = clock.elapsedTime
  })
  return null
}

// ---------- grass ----------
// Tufts of pointed, creased blades: thick around the garden, thinner far away.
const NEAR_RADIUS = 17
const NEAR_TUFTS = 15000
const FAR_TUFTS = 8000

function makeTuftGeometry(blades: number) {
  const rand = mulberry32(99)
  const positions: number[] = []
  const colors: number[] = []
  const v = new THREE.Vector3()
  for (let b = 0; b < blades; b++) {
    const yaw = (b / blades) * Math.PI * 2 + rand() * 0.8
    const height = 0.6 + rand() * 0.4
    const lean = 0.15 + rand() * 0.45
    const half = 0.016 + rand() * 0.01
    const root = 0.02 + rand() * 0.07
    // [across, up, outward], then spun around the tuft
    const at = (across: number, up: number, out: number) => {
      v.set(across, up, root + out).applyAxisAngle(UP, yaw)
      return [v.x, v.y, v.z]
    }
    const left = at(-half, 0, 0)
    const mid = at(0, 0, 0.012)
    const right = at(half, 0, 0)
    const tip = at(0, height, lean * height)
    // The two halves are shaded differently, which draws a crisp midrib.
    for (const [corners, shade] of [[[left, mid, tip], 0.72], [[mid, right, tip], 1.12]] as const) {
      for (const order of [[0, 1, 2], [0, 2, 1]]) {
        for (const k of order) {
          positions.push(...corners[k])
          const light = shade * (corners[k] === tip ? 1.45 : 0.45)
          colors.push(light, light, light * 0.85)
        }
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  // up-facing normals so blades are evenly lit (no dark backsides)
  g.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return g
}

const UP = new THREE.Vector3(0, 1, 0)

function GrassPatch({ count, blades, inner, outer, seed }: { count: number; blades: number; inner: number; outer: number; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const geometry = useMemo(() => makeTuftGeometry(blades), [blades])
  const material = useMemo(() => windMaterial({ vertexColors: true, roughness: 0.8 }, 1.1), [])

  useLayoutEffect(() => {
    const mesh = ref.current
    const rand = mulberry32(seed)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    const c = new THREE.Color()
    let placed = 0
    for (let tries = 0; placed < count && tries < count * 4; tries++) {
      // even coverage over the ring between the two radii
      const r = Math.sqrt(inner * inner + rand() * (outer * outer - inner * inner))
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (blocked(x, z, 0.05)) continue
      const h = 0.14 + rand() * rand() * 0.28
      p.set(x, groundY(x, z), z)
      e.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2)
      q.setFromEuler(e)
      s.set(h * 3.2, h, h * 3.2)
      mesh.setMatrixAt(placed, m.compose(p, q, s))
      c.setHSL(0.23 + rand() * 0.09, 0.55 + rand() * 0.25, 0.3 + rand() * 0.14)
      mesh.setColorAt(placed, c)
      placed++
    }
    mesh.count = placed
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [count, inner, outer, seed])

  return <instancedMesh ref={ref} args={[geometry, material, count]} receiveShadow frustumCulled={false} />
}

function Grass() {
  return (
    <group>
      <GrassPatch count={NEAR_TUFTS} blades={6} inner={0} outer={NEAR_RADIUS} seed={7} />
      <GrassPatch count={FAR_TUFTS} blades={3} inner={NEAR_RADIUS} outer={EXTENT} seed={8} />
    </group>
  )
}

// ---------- flower head geometries (origin = top of stem, facing +y) ----------
function ellipsoid(rx: number, ry: number, rz: number, w = 8, h = 6) {
  const g = new THREE.SphereGeometry(1, w, h)
  g.scale(rx, ry, rz)
  return g
}

function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!
  parts.forEach((p) => p.dispose())
  return merged
}

// Ring of petals around the y axis. `cup` tips the petals up into a bowl.
function petalRing(n: number, petal: () => THREE.BufferGeometry, radius: number, cup: number, jitter = 0) {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < n; i++) {
    const g = petal()
    g.translate(0, 0, radius)
    g.rotateX(-cup)
    g.rotateY((i / n) * Math.PI * 2 + (jitter ? Math.sin(i * 12.9898) * jitter : 0))
    parts.push(g)
  }
  return merge(parts)
}

const heads = {
  daisy: () => ({
    petals: petalRing(16, () => ellipsoid(0.011, 0.003, 0.034), 0.034, 0.12, 0.08),
    center: (() => {
      const g = ellipsoid(0.019, 0.011, 0.019, 10, 8)
      g.translate(0, 0.004, 0)
      return g
    })(),
  }),
  buttercup: () => ({
    petals: petalRing(5, () => ellipsoid(0.02, 0.006, 0.022), 0.018, 0.55),
    center: ellipsoid(0.008, 0.008, 0.008),
  }),
  poppy: () => ({
    petals: petalRing(4, () => ellipsoid(0.042, 0.008, 0.038, 10, 6), 0.03, 0.6),
    center: (() => {
      const g = ellipsoid(0.013, 0.012, 0.013)
      g.translate(0, 0.008, 0)
      return g
    })(),
  }),
  tulip: () => ({
    petals: (() => {
      const parts: THREE.BufferGeometry[] = []
      for (let i = 0; i < 6; i++) {
        const g = ellipsoid(0.024, 0.05, 0.011, 10, 8)
        g.translate(0, 0.045, 0)
        g.rotateX(i % 2 ? -0.12 : -0.2)
        g.translate(0, 0, i % 2 ? 0.016 : 0.02)
        g.rotateY((i / 6) * Math.PI * 2)
        parts.push(g)
      }
      return merge(parts)
    })(),
  }),
  lavender: () => ({
    petals: (() => {
      const parts: THREE.BufferGeometry[] = []
      const n = 11
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const r = 0.016 * (1 - t * 0.55)
        const g = ellipsoid(r, r * 1.5, r, 6, 4)
        g.translate(Math.sin(i * 2.4) * 0.006, t * 0.16, Math.cos(i * 2.4) * 0.006)
        parts.push(g)
      }
      return merge(parts)
    })(),
  }),
  forgetMeNot: () => ({
    petals: (() => {
      const parts: THREE.BufferGeometry[] = []
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2
        const r = k === 0 ? 0 : 0.03
        const flower = petalRing(5, () => ellipsoid(0.008, 0.002, 0.009, 6, 4), 0.008, 0.2)
        flower.translate(Math.cos(a) * r, 0.006 * Math.sin(k * 3.1), Math.sin(a) * r)
        parts.push(flower)
      }
      return merge(parts)
    })(),
    center: (() => {
      const parts: THREE.BufferGeometry[] = []
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2
        const r = k === 0 ? 0 : 0.03
        const g = ellipsoid(0.003, 0.003, 0.003, 5, 4)
        g.translate(Math.cos(a) * r, 0.006 * Math.sin(k * 3.1) + 0.002, Math.sin(a) * r)
        parts.push(g)
      }
      return merge(parts)
    })(),
  }),
}

type FlowerKind = {
  name: keyof typeof heads
  count: number
  patches: number
  patchR: number
  loose: number
  stem: [number, number] // stem height range
  size: [number, number] // head scale range
  colors: string[]
  center?: string
  roughness?: number
  clump?: number // plants per clump (lavender grows in bushes)
}

const KINDS: FlowerKind[] = [
  {
    name: 'daisy',
    count: 2400,
    patches: 16,
    patchR: 3.5,
    loose: 0.25,
    stem: [0.22, 0.4],
    size: [1.0, 2.0],
    colors: ['#ffffff', '#fbfaf3', '#fff6fa', '#f4f1ff'],
    center: '#f2b705',
  },
  {
    name: 'buttercup',
    count: 1700,
    patches: 14,
    patchR: 3,
    loose: 0.3,
    stem: [0.25, 0.45],
    size: [1.0, 1.9],
    colors: ['#ffd21f', '#ffcc00', '#f7c600'],
    center: '#c9a400',
    roughness: 0.25,
  },
  {
    name: 'poppy',
    count: 800,
    patches: 9,
    patchR: 3,
    loose: 0.15,
    stem: [0.42, 0.72],
    size: [1.0, 1.7],
    colors: ['#e0251b', '#d81e1e', '#f04a1d', '#ff6a2b'],
    center: '#2a1d1a',
  },
  {
    name: 'tulip',
    count: 600,
    patches: 8,
    patchR: 2.2,
    loose: 0.08,
    stem: [0.38, 0.58],
    size: [1.1, 1.6],
    colors: ['#e8283c', '#ffcf2e', '#ff7eb6', '#9b5de5', '#ffffff', '#ff8c2e'],
    roughness: 0.4,
  },
  {
    name: 'lavender',
    count: 1000,
    patches: 10,
    patchR: 2.5,
    loose: 0.05,
    stem: [0.32, 0.52],
    size: [1.1, 1.6],
    colors: ['#8e6cc9', '#7b5cbf', '#a083d8'],
    clump: 9,
  },
  {
    name: 'forgetMeNot',
    count: 1000,
    patches: 12,
    patchR: 2.5,
    loose: 0.2,
    stem: [0.2, 0.34],
    size: [1.1, 1.9],
    colors: ['#7fb3ff', '#8fc0ff', '#a5c8ff', '#c4a7ff'],
    center: '#ffe066',
  },
]

// Grass leads now: keep only a share of the flowers.
const FLOWER_DENSITY = 0.3

const FLOWER_WIND = 0.55

function makeLeafGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.quadraticCurveTo(0.03, 0.06, 0, 0.14)
  s.quadraticCurveTo(-0.03, 0.06, 0, 0)
  const g = new THREE.ShapeGeometry(s, 4)
  g.rotateX(-0.9) // lean outward from the stem
  return g
}

function FlowerBed({ kind, seed }: { kind: FlowerKind; seed: number }) {
  const stemRef = useRef<THREE.InstancedMesh>(null!)
  const leafRef = useRef<THREE.InstancedMesh>(null!)
  const headRef = useRef<THREE.InstancedMesh>(null!)
  const centerRef = useRef<THREE.InstancedMesh>(null)

  const geo = useMemo(() => {
    const stem = new THREE.CylinderGeometry(0.004, 0.006, 1, 4)
    stem.translate(0, 0.5, 0)
    const head: { petals: THREE.BufferGeometry; center?: THREE.BufferGeometry } = heads[kind.name]()
    return { stem, leaf: makeLeafGeometry(), petals: head.petals, center: head.center }
  }, [kind.name])

  const mats = useMemo(
    () => ({
      stem: windMaterial({ color: '#4a8a2c', roughness: 0.8 }, FLOWER_WIND),
      leaf: windMaterial({ color: '#4f9330', roughness: 0.8, side: THREE.DoubleSide }, FLOWER_WIND),
      head: windMaterial({ roughness: kind.roughness ?? 0.6, side: THREE.DoubleSide }, FLOWER_WIND),
      center: windMaterial({ color: kind.center ?? '#ffcc00', roughness: 0.7 }, FLOWER_WIND),
    }),
    [kind],
  )

  useLayoutEffect(() => {
    const rand = mulberry32(seed)
    let pts = meadow(Math.ceil(kind.count / (kind.clump ?? 1)), rand, kind.patches, kind.patchR, kind.loose)
    if (kind.clump) {
      // a bush: several spikes fanning out from one spot
      pts = pts.flatMap(([x, z]) =>
        Array.from({ length: kind.clump! }, () => [x + (rand() - 0.5) * 0.12, z + (rand() - 0.5) * 0.12] as [number, number]),
      )
    }
    pts = pts.slice(0, kind.count)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const hq = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const top = new THREE.Vector3()
    const s = new THREE.Vector3()
    const c = new THREE.Color()
    let leafIndex = 0
    pts.forEach(([x, z], i) => {
      const h = kind.stem[0] + rand() * (kind.stem[1] - kind.stem[0])
      const lean = kind.clump ? 0.35 : 0.15
      e.set((rand() - 0.5) * lean, rand() * Math.PI * 2, (rand() - 0.5) * lean)
      q.setFromEuler(e)
      p.set(x, groundY(x, z), z)
      stemRef.current.setMatrixAt(i, m.compose(p, q, s.set(1, h, 1)))

      top.set(0, h, 0).applyQuaternion(q).add(p)
      // heads nod a little and face slightly different ways
      hq.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5)))
      const size = kind.size[0] + rand() * (kind.size[1] - kind.size[0])
      m.compose(top, hq, s.setScalar(size))
      headRef.current.setMatrixAt(i, m)
      centerRef.current?.setMatrixAt(i, m)
      // open flowers near the middle become landing spots for butterflies
      if (!kind.clump && kind.name !== 'forgetMeNot' && i % 2 === 0 && Math.hypot(x, z) < 13 && flowerSpots.length < 600) {
        flowerSpots.push(top.clone().setY(top.y + 0.02 * size))
      }

      const col = c.set(kind.colors[Math.floor(rand() * kind.colors.length)])
      col.offsetHSL(0, 0, (rand() - 0.5) * 0.06)
      headRef.current.setColorAt(i, col)

      // two leaves near the base (skip on lavender bushes to save instances)
      if (!kind.clump) {
        for (let k = 0; k < 2; k++) {
          const lq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * Math.PI * 2, 0))
          const ls = 0.7 + rand() * 0.6
          m.compose(p, lq, s.set(ls, ls * (0.8 + h), ls))
          leafRef.current.setMatrixAt(leafIndex++, m)
        }
      }
    })
    stemRef.current.count = pts.length
    headRef.current.count = pts.length
    if (centerRef.current) centerRef.current.count = pts.length
    leafRef.current.count = leafIndex
    for (const mesh of [stemRef.current, headRef.current, leafRef.current, centerRef.current]) {
      if (!mesh) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }, [kind, seed])

  return (
    <group>
      <instancedMesh ref={stemRef} args={[geo.stem, mats.stem, kind.count]} frustumCulled={false} />
      <instancedMesh ref={leafRef} args={[geo.leaf, mats.leaf, kind.count * 2]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={headRef} args={[geo.petals, mats.head, kind.count]} receiveShadow frustumCulled={false} />
      {geo.center && (
        <instancedMesh ref={centerRef} args={[geo.center, mats.center, kind.count]} frustumCulled={false} />
      )}
    </group>
  )
}

const SPARSE_KINDS = KINDS.map((k) => ({ ...k, count: Math.round(k.count * FLOWER_DENSITY) }))

function Flowers() {
  return (
    <group>
      {SPARSE_KINDS.map((kind, i) => (
        <FlowerBed key={kind.name} kind={kind} seed={101 + i * 977} />
      ))}
    </group>
  )
}

// ---------- toadstools (static, near the trees) ----------
const SPOTS_PER_CAP = 5

function Toadstools() {
  const capRef = useRef<THREE.InstancedMesh>(null!)
  const stemRef = useRef<THREE.InstancedMesh>(null!)
  const spotRef = useRef<THREE.InstancedMesh>(null!)

  const geo = useMemo(() => {
    const cap = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    cap.scale(0.22, 0.17, 0.22)
    cap.translate(0, 0.2, 0)
    const stem = new THREE.CylinderGeometry(0.075, 0.095, 0.22, 12)
    stem.translate(0, 0.11, 0)
    const spot = new THREE.SphereGeometry(0.032, 8, 6)
    return { cap, stem, spot }
  }, [])

  const shrooms = useMemo(() => {
    const rand = mulberry32(2024)
    const list: { x: number; z: number; s: number; yaw: number }[] = []
    for (const [tx, tz, ts] of TREES) {
      const n = 2 + Math.floor(rand() * 2)
      for (let k = 0; k < n; k++) {
        const a = rand() * Math.PI * 2
        const r = (1.1 + rand() * 0.9) * ts
        const x = tx + Math.cos(a) * r
        const z = tz + Math.sin(a) * r
        if (!blocked(x, z, 0.2)) list.push({ x, z, s: 0.5 + rand() * 0.6, yaw: rand() * Math.PI * 2 })
      }
    }
    return list
  }, [])

  useLayoutEffect(() => {
    const rand = mulberry32(5)
    const base = new THREE.Matrix4()
    const local = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    const capColors = ['#d92b2b', '#c62828', '#b5651d', '#a0522d']
    const c = new THREE.Color()
    let spotIndex = 0
    shrooms.forEach((m, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.yaw)
      base.compose(p.set(m.x, groundY(m.x, m.z), m.z), q, s.setScalar(m.s))
      capRef.current.setMatrixAt(i, base)
      stemRef.current.setMatrixAt(i, base)
      capRef.current.setColorAt(i, c.set(capColors[Math.floor(rand() * capColors.length)]))
      for (let k = 0; k < SPOTS_PER_CAP; k++) {
        const theta = (k / SPOTS_PER_CAP) * Math.PI * 2 + rand() * 0.6
        const phi = k === 0 ? 0.05 : 0.55 + rand() * 0.5
        local.makeTranslation(
          Math.sin(phi) * Math.cos(theta) * 0.22,
          0.2 + Math.cos(phi) * 0.17,
          Math.sin(phi) * Math.sin(theta) * 0.22,
        )
        spotRef.current.setMatrixAt(spotIndex++, local.premultiply(base))
      }
    })
    capRef.current.count = shrooms.length
    stemRef.current.count = shrooms.length
    spotRef.current.count = spotIndex
    for (const mesh of [capRef.current, stemRef.current, spotRef.current]) mesh.instanceMatrix.needsUpdate = true
    if (capRef.current.instanceColor) capRef.current.instanceColor.needsUpdate = true
  }, [shrooms])

  const max = TREES.length * 4
  return (
    <group>
      <instancedMesh ref={capRef} args={[geo.cap, undefined, max]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={stemRef} args={[geo.stem, undefined, max]} castShadow frustumCulled={false}>
        <meshStandardMaterial color="#f3ead8" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={spotRef} args={[geo.spot, undefined, max * SPOTS_PER_CAP]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </instancedMesh>
    </group>
  )
}

export function Foliage() {
  return (
    <group>
      <WindClock />
      <Grass />
      <Flowers />
      <Toadstools />
    </group>
  )
}
