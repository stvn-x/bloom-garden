import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { PLANT_BOUNDS, isPlantable, useGarden, type Seed } from '../state/store'
import { useTimeOfDay } from './sky-state'
import { makeYoungOak } from './trees'

// OWNER: Person B. Reads planted seeds from the store and grows each one,
// plus the click-to-plant surface and placement preview used in plant mode.

// ---------- shared resources (never disposed by individual plants) ----------

const stemGeo = new THREE.CylinderGeometry(0.7, 1, 1, 6).translate(0, 0.5, 0)
const leafGeo = new THREE.SphereGeometry(0.5, 8, 6).translate(0, 0.5, 0)
const blobGeo = new THREE.IcosahedronGeometry(0.5, 1)
const moundGeo = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)

const materials = new Map<string, THREE.MeshStandardMaterial>()
function material(color: string) {
  let m = materials.get(color)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true })
    materials.set(color, m)
  }
  return m
}

// ---------- procedural plant description ----------

type Kind = 'mound' | 'stem' | 'branch' | 'leaf' | 'bloom'
type Vec3 = [number, number, number]
type Part = {
  kind: Kind
  geo: THREE.BufferGeometry
  color: string
  position: Vec3
  tilt: number // lean away from vertical
  azimuth: number // which way it leans
  scale: Vec3
  start: number
  duration: number
}

function mulberry32(seed: number) {
  let a = seed * 2654435761
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GOLDEN = 2.39996

// Point at `length` along a direction leaning `tilt` toward `azimuth`.
function along(base: Vec3, tilt: number, azimuth: number, length: number): Vec3 {
  return [
    base[0] + Math.sin(tilt) * Math.sin(azimuth) * length,
    base[1] + Math.cos(tilt) * length,
    base[2] + Math.sin(tilt) * Math.cos(azimuth) * length,
  ]
}

function buildPlant(seed: Seed): Part[] {
  const rand = mulberry32(seed.id)
  const between = (min: number, max: number) => min + rand() * (max - min)
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]
  const spin = rand() * Math.PI * 2
  const parts: Part[] = []

  const add = (
    kind: Kind,
    geo: THREE.BufferGeometry,
    color: string,
    position: Vec3,
    scale: Vec3,
    tilt = 0,
    azimuth = 0,
    stagger = 0,
  ) => {
    const [start, duration] = {
      mound: [0, 0.3],
      stem: [0.2, 1.2],
      branch: [0.9, 0.6],
      leaf: [1.3, 0.7],
      bloom: [2.3, 0.9],
    }[kind]
    parts.push({ kind, geo, color, position, scale, tilt, azimuth, start: start + stagger, duration })
  }

  add('mound', moundGeo, '#5b4a32', [0, 0, 0], [0.18, 0.07, 0.18])

  if (seed.variant === 0) {
    // Tulip
    const h = between(0.6, 0.8)
    const petal = pick(['#f06292', '#ffb74d', '#ba68c8'])
    add('stem', stemGeo, '#4f8a3a', [0, 0, 0], [0.025, h, 0.025])
    for (let i = 0; i < 2; i++) {
      add('leaf', leafGeo, '#5d9c3f', [0, 0.05, 0], [0.1, between(0.35, 0.45), 0.03],
        between(0.45, 0.7), spin + i * Math.PI, i * 0.12)
    }
    for (let i = 0; i < 5; i++) {
      add('bloom', leafGeo, petal, [0, h - 0.02, 0], [0.12, 0.2, 0.05],
        0.5, spin + (i / 5) * Math.PI * 2, i * 0.04)
    }
    add('bloom', blobGeo, '#ffe082', [0, h + 0.07, 0], [0.07, 0.07, 0.07])
  } else {
    // Bush
    const h = between(0.22, 0.32)
    add('stem', stemGeo, '#6b4a2b', [0, 0, 0], [0.04, h, 0.04])
    const count = 4 + Math.floor(rand() * 3)
    for (let i = 0; i < count; i++) {
      const az = spin + i * GOLDEN
      const tilt = between(0.5, 1.0)
      const len = between(0.18, 0.28)
      const base: Vec3 = [0, h * 0.6, 0]
      const tip = along(base, tilt, az, len)
      const size = between(0.22, 0.32)
      add('branch', stemGeo, '#6b4a2b', base, [0.018, len, 0.018], tilt, az, i * 0.1)
      add('leaf', blobGeo, pick(['#3f7a35', '#528f42', '#6aa84f']), tip, [size, size * 0.85, size],
        0, az, i * 0.1)
      add('bloom', blobGeo, '#fff8e1', [tip[0], tip[1] + size * 0.42, tip[2]], [0.07, 0.07, 0.07],
        0, 0, i * 0.04)
    }
  }
  return parts
}

// ---------- animation ----------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2

const GROWN_AT = 3.5

function Plant({ seed }: { seed: Seed }) {
  const parts = useMemo(() => buildPlant(seed), [seed])
  const refs = useRef<(THREE.Group | null)[]>([])
  const sway = useRef<THREE.Group>(null)
  const age = useRef(0)

  useFrame(({ clock }, delta) => {
    // Accumulate clamped time so a backgrounded tab doesn't skip the growth.
    age.current += Math.min(delta, 1 / 30)
    const t = age.current

    if (t < GROWN_AT + 0.5) {
      parts.forEach((part, i) => {
        const group = refs.current[i]
        if (!group) return
        const p = clamp01((t - part.start) / part.duration)
        group.visible = p > 0
        if (part.kind === 'stem') {
          const e = easeOutCubic(p)
          const width = 0.3 + 0.7 * e
          group.scale.set(width, Math.max(e, 0.001), width)
        } else {
          const e = part.kind === 'mound' ? easeOutCubic(p) : easeOutBack(p)
          group.scale.setScalar(Math.max(e, 0.001))
        }
        // Leaves and petals unfurl from nearly upright.
        if (part.kind === 'leaf' || part.kind === 'bloom') {
          group.rotation.x = part.tilt * easeOutCubic(p)
        }
      })
    }

    if (sway.current) {
      const strength = 0.04 * clamp01((t - GROWN_AT + 1) / 1)
      const time = clock.elapsedTime * 1.3 + seed.id
      sway.current.rotation.z = Math.sin(time) * strength
      sway.current.rotation.x = Math.sin(time * 0.8 + 1.7) * strength
    }
  })

  const render = (part: Part, i: number) => (
    <group
      key={i}
      ref={(g) => (refs.current[i] = g)}
      position={part.position}
      rotation={[part.tilt, part.azimuth, 0, 'YXZ']}
      visible={false}
    >
      <mesh geometry={part.geo} material={material(part.color)} scale={part.scale} castShadow dispose={null} />
    </group>
  )

  return (
    <group position={seed.position}>
      {parts.map((part, i) => (part.kind === 'mound' ? render(part, i) : null))}
      <group ref={sway}>
        {parts.map((part, i) => (part.kind === 'mound' ? null : render(part, i)))}
      </group>
    </group>
  )
}

// ---------- trees ----------

const SAPLING_SCALE = 0.22
const GROWN_SCALE = 0.85 // the limit: a little smaller than the old oaks
const GROW_SECONDS = 60 // of orbit at 1x speed, from sapling to fully grown

// Sprouts when planted, then grows only while the sun and moon are orbiting.
function PlantedTree({ seed }: { seed: Seed }) {
  const tree = useMemo(() => {
    const oak = makeYoungOak(seed.id)
    oak.rotation.y = (seed.id * 2.39996) % (Math.PI * 2)
    oak.scale.setScalar(0.001)
    return oak
  }, [seed.id])
  const sway = useRef<THREE.Group>(null)
  const mound = useRef<THREE.Mesh>(null)
  const age = useRef(0)
  const growth = useRef(0)

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1)
    age.current += dt
    const { playing, speed } = useTimeOfDay.getState()
    if (playing) growth.current = Math.min(1, growth.current + (dt * speed) / GROW_SECONDS)

    const sprout = easeOutCubic(clamp01(age.current / 2.5))
    const g = growth.current
    const size = SAPLING_SCALE + (GROWN_SCALE - SAPLING_SCALE) * g * g * (3 - 2 * g)
    tree.scale.setScalar(Math.max(0.001, size * sprout))
    mound.current?.scale.set(size * 0.7 * sprout, size * 0.12 * sprout, size * 0.7 * sprout)
    if (sway.current) sway.current.rotation.z = Math.sin(clock.elapsedTime * 0.9 + seed.id) * 0.012
  })

  return (
    <group position={seed.position}>
      <mesh ref={mound} geometry={moundGeo} material={material('#5b4a32')} receiveShadow dispose={null} />
      <group ref={sway}>
        <primitive object={tree} />
      </group>
    </group>
  )
}

// ---------- click-to-plant ----------

// Invisible catcher plane (ground.tsx isn't ours) plus a ring showing where
// the seed will go. Only mounted in plant mode.
function Planter() {
  const kind = useGarden((s) => s.plantKind)
  const ghost = useRef<THREE.Mesh>(null)
  const ghostMaterial = useRef<THREE.MeshBasicMaterial>(null)

  useEffect(() => {
    document.body.style.cursor = 'crosshair'
    return () => {
      document.body.style.cursor = ''
    }
  }, [])

  const preview = (x: number, z: number) => {
    if (!ghost.current || !ghostMaterial.current) return
    ghost.current.visible = true
    ghost.current.position.set(x, 0.06, z)
    const ok = isPlantable(x, z, useGarden.getState().seeds, kind)
    ghostMaterial.current.color.set(ok ? '#b6ff8a' : '#ff6b5e')
  }

  const plant = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta >= 5) return // end of an orbit drag, not a click
    e.stopPropagation()
    useGarden.getState().plantSeed([e.point.x, 0, e.point.z], kind)
    preview(e.point.x, e.point.z)
  }

  const size = PLANT_BOUNDS * 2 + 4

  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.002, 0]}
        userData={{ noOcclude: true }}
        onPointerMove={(e) => preview(e.point.x, e.point.z)}
        onPointerOut={() => ghost.current && (ghost.current.visible = false)}
        onClick={plant}
      >
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={ghost} rotation={[-Math.PI / 2, 0, 0]} visible={false} userData={{ noOcclude: true }}>
        <ringGeometry args={kind === 'tree' ? [0.45, 0.56, 40] : [0.2, 0.28, 32]} />
        <meshBasicMaterial ref={ghostMaterial} transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </group>
  )
}

export function PlantGrower() {
  const seeds = useGarden((s) => s.seeds)
  const plantMode = useGarden((s) => s.plantMode)
  return (
    <group>
      {seeds.map((seed) =>
        seed.variant === 2 ? <PlantedTree key={seed.id} seed={seed} /> : <Plant key={seed.id} seed={seed} />,
      )}
      {plantMode && <Planter />}
    </group>
  )
}
