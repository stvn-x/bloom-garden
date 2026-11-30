import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { footstep, plop } from './footsteps'
import { BIRD_FOUNTAINS, BOWL, blockedByFurniture } from './furniture'
import { deckAt, surfaceAt, surfaceKind } from './ground-surface'
import { PADS } from './lilies'
import { distanceToRiver } from './river'
import { groundHeight } from './terrain'
import { emitSplash, type Splash } from './splash-bus'
import { TREE_SPECS } from './trees'

// OWNER: Person B. Pebbles lying on the river banks. In walk mode you can pick
// one up and throw it: it flies, bounces on land, skips across the river if
// thrown flat and fast, and splashes realistically when it goes in.

type Pebble = {
  p: THREE.Vector3
  v: THREE.Vector3
  q: THREE.Quaternion
  spin: THREE.Vector3
  size: number
  shade: number
  state: 'ground' | 'flying' | 'held'
  skips: number
}

const MAX = 90
const START = 46
const GRAVITY = 9.8
const random = (min: number, max: number) => min + Math.random() * (max - min)

function bankSpot(): THREE.Vector3 | null {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2
    const r = Math.sqrt(Math.random()) * 12.5
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const d = distanceToRiver(x, z)
    if (d < 0.3 || d > 2.2 || deckAt(x, z) || blockedByFurniture(x, z, 0.1)) continue
    if (TREE_SPECS.some((t) => Math.hypot(x - t.x, z - t.z) < 0.6 * t.scale)) continue
    return new THREE.Vector3(x, surfaceAt(x, z), z)
  }
  return null
}

function restingRotation(q: THREE.Quaternion) {
  return q.setFromEuler(new THREE.Euler(random(-0.15, 0.15), random(0, Math.PI * 2), random(-0.15, 0.15)))
}

function newPebble(at: THREE.Vector3): Pebble {
  const size = random(0.03, 0.055)
  return {
    p: at.setY(at.y + size * 0.4),
    v: new THREE.Vector3(),
    q: restingRotation(new THREE.Quaternion()),
    spin: new THREE.Vector3(),
    size,
    shade: random(0.55, 1),
    state: 'ground',
    skips: 0,
  }
}

// ---------- shared state, used by the walker in first-person.tsx ----------
export const pebbles = {
  list: [] as Pebble[],
  held: null as Pebble | null,
  target: -1, // highlighted pebble the walker could pick up
  heldMesh: null as THREE.Mesh | null,
}

/** The pebble on the ground nearest to the walker's feet, or -1. */
export function pebbleNear(x: number, z: number, yaw: number) {
  let best = -1
  let bestScore = Infinity
  const fx = -Math.sin(yaw)
  const fz = -Math.cos(yaw)
  pebbles.list.forEach((pebble, i) => {
    if (pebble.state !== 'ground') return
    const dx = pebble.p.x - x
    const dz = pebble.p.z - z
    const d = Math.hypot(dx, dz)
    if (d > 1.5) return
    const score = d - ((dx * fx + dz * fz) / Math.max(d, 0.01)) * 0.4 // prefer ones in front
    if (score < bestScore) {
      bestScore = score
      best = i
    }
  })
  return best
}

export function pickUp(index: number) {
  const pebble = pebbles.list[index]
  if (!pebble || pebble.state !== 'ground') return
  pebble.state = 'held'
  pebbles.held = pebble
  footstep('stone', 0.35)
}

export function throwPebble(from: THREE.Vector3, velocity: THREE.Vector3) {
  const pebble = pebbles.held
  if (!pebble) return
  pebbles.held = null
  pebble.state = 'flying'
  pebble.p.copy(from)
  pebble.v.copy(velocity)
  pebble.skips = 0
  // a flick of the wrist: spinning flat, like a skimming stone
  pebble.q.setFromEuler(new THREE.Euler(random(-0.2, 0.2), Math.atan2(velocity.x, velocity.z), 0))
  pebble.spin.set(random(-2, 2), random(14, 22), random(-2, 2))
}

/** Put the held pebble back down at the walker's feet (when leaving walk mode). */
export function dropHeld(x: number, z: number) {
  const pebble = pebbles.held
  if (!pebble) return
  pebbles.held = null
  pebble.state = 'ground'
  pebble.p.set(x, surfaceAt(x, z) + pebble.size * 0.4, z)
}

const offset = new THREE.Vector3()
/** Keep the held pebble in view, low and to the right; drawn back while winding up. */
export function placeHeld(camera: THREE.Camera, windUp: number) {
  const mesh = pebbles.heldMesh
  const pebble = pebbles.held
  if (!mesh) return
  mesh.visible = !!pebble
  if (!pebble) return
  offset.set(0.2 + windUp * 0.08, -0.2 + windUp * 0.09, -0.42 + windUp * 0.2).applyQuaternion(camera.quaternion)
  mesh.position.copy(camera.position).add(offset)
  mesh.quaternion.copy(camera.quaternion)
  mesh.scale.setScalar(pebble.size)
  pebble.p.copy(mesh.position)
}

// ---------- where things are wet or solid ----------
function waterAt(x: number, z: number): { y: number; water: Splash['water'] } | null {
  if (distanceToRiver(x, z) < 0) return { y: 0.045, water: 'river' }
  if (Math.hypot(x - 3, z + 1) < 1.35) return { y: 0.5, water: 'basin' }
  for (const [fx, fz] of BIRD_FOUNTAINS) if (Math.hypot(x - fx, z - fz) < 0.27) return { y: BOWL.waterY, water: 'bowl' }
  return null
}

function solidAt(x: number, z: number, y: number) {
  const deck = deckAt(x, z)
  if (deck && y > deck.top - 0.12) return deck.top
  const fountain = Math.hypot(x - 3, z + 1)
  if (fountain >= 1.35 && fountain < 1.85) return 0.42 // the basin wall
  if (BIRD_FOUNTAINS.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 0.36)) return BOWL.rimY
  return groundHeight(x, z) // under a bridge deck counts as below it
}

// ---------- splash particles ----------
const DROPS = 900
type Burst = { at: number; x: number; y: number; z: number; strength: number }

function dropTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.75)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  return new THREE.CanvasTexture(canvas)
}

export function Pebbles() {
  const stones = useRef<THREE.InstancedMesh>(null)
  const held = useRef<THREE.Mesh>(null)
  const dropAttr = useRef<THREE.BufferAttribute>(null)
  const foam = useRef<(THREE.Mesh | null)[]>([])
  const texture = useMemo(dropTexture, [])

  const geometry = useMemo(() => {
    // a smooth river pebble: flattened and slightly lumpy
    const g = new THREE.IcosahedronGeometry(1, 3)
    const pos = g.attributes.position
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      const lump = 1 + 0.07 * Math.sin(v.x * 5 + 1) * Math.sin(v.z * 4 + 2) + 0.04 * Math.sin(v.y * 7)
      pos.setXYZ(i, v.x * lump, v.y * 0.42 * lump, v.z * 0.78 * lump)
    }
    g.computeVertexNormals()
    return g
  }, [])

  const sim = useMemo(() => {
    const positions = new Float32Array(DROPS * 3).fill(-50)
    return {
      positions,
      velocities: new Float32Array(DROPS * 3),
      floor: new Float32Array(DROPS), // water level each droplet falls back to
      alive: new Uint8Array(DROPS),
      next: 0,
      bursts: [] as Burst[],
      foam: [] as { x: number; y: number; z: number; t: number; strength: number }[],
      time: 0,
      respawnIn: 15,
    }
  }, [])

  useLayoutEffect(() => {
    pebbles.list = []
    for (let i = 0; i < START; i++) {
      const at = bankSpot()
      if (at) pebbles.list.push(newPebble(at))
    }
    pebbles.heldMesh = held.current
    return () => {
      pebbles.heldMesh = null
    }
  }, [])

  const drop = (x: number, y: number, z: number, vx: number, vy: number, vz: number, floor: number) => {
    const i = sim.next
    sim.next = (i + 1) % DROPS
    sim.positions.set([x, y, z], i * 3)
    sim.velocities.set([vx, vy, vz], i * 3)
    sim.floor[i] = floor
    sim.alive[i] = 1
  }

  // The crown: a ring of droplets thrown up and out around the hole.
  const crown = (x: number, y: number, z: number, strength: number) => {
    const n = Math.round(14 + 46 * strength)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + random(-0.12, 0.12)
      const out = random(0.5, 1.5) * (0.5 + strength)
      const r = 0.02 + strength * 0.03
      drop(x + Math.cos(a) * r, y + 0.01, z + Math.sin(a) * r, Math.cos(a) * out, random(1.1, 2.6) * (0.45 + strength), Math.sin(a) * out, y)
    }
  }

  const splash = (x: number, y: number, z: number, speed: number, water: Splash['water'], skip: boolean) => {
    const strength = skip ? 0.28 : THREE.MathUtils.clamp(speed / 13, 0.25, 1.15) * (water === 'bowl' ? 0.4 : 1)
    crown(x, y, z, strength)
    // the jet: the hole closes and shoots a column of water straight up
    if (!skip) sim.bursts.push({ at: sim.time + 0.11 + strength * 0.05, x, y, z, strength })
    sim.foam.push({ x, y, z, t: 0, strength })
    plop(strength)
    emitSplash({ x, y, z, strength, water })
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30)
    sim.time += dt

    // ---- pebbles in flight ----
    for (const pebble of pebbles.list) {
      if (pebble.state !== 'flying') continue
      const { p, v } = pebble
      v.y -= GRAVITY * dt
      v.multiplyScalar(1 - 0.02 * dt) // air drag
      p.addScaledVector(v, dt)
      pebble.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pebble.spin.x * dt, pebble.spin.y * dt, pebble.spin.z * dt)))

      // off a tree trunk
      for (const t of TREE_SPECS) {
        const dx = p.x - t.x
        const dz = p.z - t.z
        const d = Math.hypot(dx, dz)
        if (d < 0.3 * t.scale && p.y < 2.2 * t.scale && dx * v.x + dz * v.z < 0) {
          const along = (dx * v.x + dz * v.z) / (d * d)
          v.x = (v.x - 2 * along * dx) * 0.35
          v.z = (v.z - 2 * along * dz) * 0.35
          footstep('wood', 0.5)
        }
      }

      const water = deckAt(p.x, p.z) && p.y > (deckAt(p.x, p.z)?.top ?? 0) - 0.12 ? null : waterAt(p.x, p.z)
      if (water && p.y <= water.y) {
        // did it land on a lily pad?
        const pad = water.water === 'river' ? PADS.find((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.radius) : undefined
        if (pad) {
          pad.dip = 0.045
          pad.dipAge = 0
        }
        const flat = Math.hypot(v.x, v.z)
        const angle = Math.atan2(-v.y, flat) // how steeply it comes in
        if (water.water === 'river' && !pad && flat > 5.5 && angle < 0.36 && pebble.skips < 6) {
          // skims off the surface
          pebble.skips++
          v.y = -v.y * 0.62
          v.x *= 0.8
          v.z *= 0.8
          p.y = water.y + 0.005
          splash(p.x, water.y, p.z, flat, water.water, true)
        } else {
          splash(p.x, water.y, p.z, v.length(), water.water, false)
          pebble.state = 'ground'
          pebble.p.set(0, -100, 0) // sunk; removed below
        }
        continue
      }

      const solid = solidAt(p.x, p.z, p.y)
      if (p.y <= solid + pebble.size * 0.4 && v.y < 0) {
        // bounce, losing most of its energy
        const hit = -v.y
        p.y = solid + pebble.size * 0.4
        footstep(surfaceKind(p.x, p.z), Math.min(1, hit * 0.12))
        if (hit < 1.3 && Math.hypot(v.x, v.z) < 1.2) {
          pebble.state = 'ground'
          v.set(0, 0, 0)
          restingRotation(pebble.q)
        } else {
          v.y = hit * 0.28
          v.x *= 0.5
          v.z *= 0.5
          pebble.spin.multiplyScalar(0.5)
        }
      }
      if (Math.hypot(p.x, p.z) > 34) p.set(0, -100, 0)
    }
    // sunk or lost pebbles are gone; now and then a new one is found on a bank
    pebbles.list = pebbles.list.filter((pebble) => pebble.p.y > -50)
    sim.respawnIn -= dt
    if (sim.respawnIn <= 0) {
      sim.respawnIn = 15
      const at = pebbles.list.length < START ? bankSpot() : null
      if (at) pebbles.list.push(newPebble(at))
    }

    // ---- draw pebbles ----
    const mesh = stones.current
    if (mesh) {
      const m = new THREE.Matrix4()
      const s = new THREE.Vector3()
      const color = new THREE.Color()
      let n = 0
      pebbles.list.forEach((pebble, i) => {
        if (pebble.state === 'held' || n >= MAX) return
        mesh.setMatrixAt(n, m.compose(pebble.p, pebble.q, s.setScalar(pebble.size)))
        const glow = i === pebbles.target ? 1.6 : 1
        mesh.setColorAt(n, color.setRGB(0.62 * pebble.shade * glow, 0.6 * pebble.shade * glow, 0.56 * pebble.shade * glow))
        n++
      })
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    // ---- splash droplets ----
    sim.bursts = sim.bursts.filter((b) => {
      if (sim.time < b.at) return true
      const n = Math.round(5 + 12 * b.strength)
      for (let k = 0; k < n; k++) {
        const up = random(1.3, 3.0) * (0.45 + b.strength * 0.75) * (1 - k / (n * 1.6))
        drop(b.x + random(-0.01, 0.01), b.y + 0.02, b.z + random(-0.01, 0.01), random(-0.12, 0.12), up, random(-0.12, 0.12), b.y)
      }
      return false
    })
    const { positions, velocities, alive, floor } = sim
    for (let i = 0; i < DROPS; i++) {
      if (!alive[i]) continue
      const x = i * 3
      velocities[x + 1] -= GRAVITY * dt
      positions[x] += velocities[x] * dt
      positions[x + 1] += velocities[x + 1] * dt
      positions[x + 2] += velocities[x + 2] * dt
      if (positions[x + 1] < floor[i] && velocities[x + 1] < 0) {
        alive[i] = 0
        positions[x + 1] = -50
      }
    }
    if (dropAttr.current) dropAttr.current.needsUpdate = true

    // ---- white water at the point of impact ----
    sim.foam = sim.foam.filter((f) => (f.t += dt) < 0.7)
    foam.current.forEach((ring, i) => {
      const f = sim.foam[i]
      if (!ring) return
      ring.visible = !!f
      if (!f) return
      const k = f.t / 0.7
      ring.position.set(f.x, f.y + 0.006, f.z)
      ring.scale.setScalar((0.04 + Math.sqrt(k) * 0.3) * (0.4 + f.strength))
      ;(ring.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k) * (1 - k)
    })
  })

  return (
    <group>
      <instancedMesh ref={stones} args={[geometry, undefined, MAX]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.55} />
      </instancedMesh>
      <mesh ref={held} geometry={geometry} visible={false} castShadow frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial color="#9a958b" roughness={0.55} />
      </mesh>
      <points frustumCulled={false} raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute ref={dropAttr} attach="attributes-position" array={sim.positions} count={DROPS} itemSize={3} usage={THREE.DynamicDrawUsage} />
        </bufferGeometry>
        <pointsMaterial map={texture} color="#eef8ff" size={0.035} sizeAttenuation transparent opacity={0.9} depthWrite={false} />
      </points>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} ref={(m) => (foam.current[i] = m)} rotation={[-Math.PI / 2, 0, 0]} visible={false} raycast={() => null} renderOrder={3}>
          <circleGeometry args={[1, 24]} />
          <meshBasicMaterial color="#f4fbff" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
