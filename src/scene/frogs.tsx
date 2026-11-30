import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RIVER, distanceToRiver, riverSpot } from './river'
import { PADS, clearOfBridge, padHeight } from './lilies'
import { skyState } from './sky-state'
import { onSplash } from './splash-bus'

// OWNER: Person B. Frogs that rest, hop between lily pads, bank and water,
// and swim back to a pad. They sleep at night. Click one to startle it.

const COUNT = 6
// One size per frog (a little jitter is added), so no two look alike.
const SIZES = [1.15, 0.8, 1.0, 0.7, 1.25, 0.9]
const GRAVITY = 6 // a little floatier than real, so the arc is readable
// Floating height: body mostly under the surface, whatever the size.
const waterY = (size: number) => 0.04 - 0.048 * size
const BANK_Y = 0.012

type Splash = (x: number, z: number, delay?: number, strength?: number) => void

type Spot = { x: number; z: number; kind: 'pad' | 'bank' | 'water'; pad: number }

type Frog = {
  mode: 'sit' | 'sleep' | 'crouch' | 'leap' | 'land' | 'float' | 'swim'
  size: number
  drowsy: number // seconds of sitting at night before nodding off
  t: number // time in the current mode
  wait: number // how long to stay in it
  from: Spot
  to: Spot
  fromY: number
  height: number // apex above the straight line
  duration: number
  x: number
  z: number
  heading: number
  targetHeading: number
  blinkIn: number
}

const random = (min: number, max: number) => min + Math.random() * (max - min)

// ---------- choosing where to go ----------

const BANKS: Spot[] = RIVER.flatMap((p, i) => {
  if (i % 3 || Math.hypot(p.x, p.z) > 12.5) return []
  return [-1.18, 1.18].map((side) => {
    const [x, z] = riverSpot(i, side)
    return { x, z, kind: 'bank' as const, pad: -1 }
  })
}).filter((s) => distanceToRiver(s.x, s.z) > 0.05 && clearOfBridge(s.x, s.z))

function reachable(from: Spot, to: Spot, min: number, max: number) {
  const d = Math.hypot(to.x - from.x, to.z - from.z)
  const path = [0.25, 0.5, 0.75, 1]
  return d >= min && d <= max && path.every((u) => clearOfBridge(mix(from.x, to.x, u), mix(from.z, to.z, u)))
}

const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

function padSpot(index: number): Spot {
  const pad = PADS[index]
  // Sit on the open side of pads that carry a flower.
  const offset = pad.flower ? pad.radius * 0.35 : 0
  return {
    x: pad.x + Math.cos(pad.turn) * offset,
    z: pad.z - Math.sin(pad.turn) * offset,
    kind: 'pad',
    pad: index,
  }
}

function freePads(from: Spot, max: number) {
  return PADS.flatMap((pad, i) => {
    if (pad.occupant !== null) return []
    const spot = padSpot(i)
    return reachable(from, spot, 0.35, max) ? [spot] : []
  })
}

function waterSpot(from: Spot): Spot | null {
  for (let i = 0; i < 20; i++) {
    const a = Math.random() * Math.PI * 2
    const d = random(0.5, 1.3)
    const spot: Spot = { x: from.x + Math.cos(a) * d, z: from.z + Math.sin(a) * d, kind: 'water', pad: -1 }
    const open = PADS.every((p) => Math.hypot(spot.x - p.x, spot.z - p.z) > p.radius + 0.2)
    if (distanceToRiver(spot.x, spot.z) < -0.3 && open && reachable(from, spot, 0.4, 1.4)) return spot
  }
  return null
}

function chooseTarget(from: Spot): Spot | null {
  const pads = freePads(from, 2.3)
  const banks = BANKS.filter((b) => reachable(from, b, 0.5, 1.8))
  const roll = Math.random()
  if (roll < 0.65 && pads.length) return pickOne(pads)
  if (roll < 0.82 && banks.length) return pickOne(banks)
  return waterSpot(from) ?? (pads.length ? pickOne(pads) : banks.length ? pickOne(banks) : null)
}

function restingHeight(spot: Spot, time: number, size: number) {
  if (spot.kind === 'pad') return padHeight(PADS[spot.pad], time)
  return spot.kind === 'bank' ? BANK_Y : waterY(size)
}

// ---------- model ----------

const sphere = new THREE.SphereGeometry(1, 16, 12)
const limb = new THREE.CapsuleGeometry(1, 4, 3, 8).rotateX(Math.PI / 2).translate(0, 0, 3).scale(1, 1, 1 / 6)
const mat = (color: string, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness })
const SKINS = ['#5fae2e', '#7cb518', '#4f9a3f', '#8fb339'].map((c) => mat(c))
const BELLY = mat('#e6e9a6')
const SPOTS = mat('#2f5d1e')
const EYE = mat('#ffd54f', 0.3)
const PUPIL = mat('#101010', 0.2)

function Blob({ p, s, m }: { p: [number, number, number]; s: [number, number, number]; m: THREE.Material }) {
  return <mesh geometry={sphere} material={m} position={p} scale={s} castShadow dispose={null} />
}

// A limb segment running along +Z with the given length and thickness.
function Segment({ length, width, m }: { length: number; width: number; m: THREE.Material }) {
  return <mesh geometry={limb} material={m} scale={[width, width, length]} castShadow dispose={null} />
}

type Rig = {
  root: THREE.Group | null
  body: THREE.Group | null
  throat: THREE.Group | null
  eyes: (THREE.Group | null)[]
  hips: (THREE.Group | null)[]
  knees: (THREE.Group | null)[]
  ankles: (THREE.Group | null)[]
  arms: (THREE.Group | null)[]
  zs: (THREE.Sprite | null)[]
}

const DEG = Math.PI / 180
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// extend: 0 = folded for sitting, 1 = fully kicked out behind.
// reach: front legs, -1 swept back, 0 planted, 1 reaching forward.
function pose(rig: Rig, extend: number, reach: number) {
  const thigh = mix(20, -165, extend)
  const shin = mix(-145, -178, extend)
  const foot = mix(-20, -180, extend)
  ;[-1, 1].forEach((side, i) => {
    rig.hips[i]?.rotation.set(-thigh * DEG, side * mix(0.55, 0.14, extend), 0, 'YXZ')
    rig.knees[i]?.rotation.set(-(shin - thigh) * DEG, 0, 0)
    rig.ankles[i]?.rotation.set(-(foot - shin) * DEG, 0, 0)
    rig.arms[i]?.rotation.set((70 - reach * 55) * DEG, side * 0.35, 0, 'YXZ')
  })
}

function FrogModel({ rig, skin }: { rig: Rig; skin: THREE.Material }) {
  return (
    <group ref={(g) => (rig.body = g)}>
      <Blob p={[0, 0.095, -0.015]} s={[0.1, 0.075, 0.145]} m={skin} />
      <Blob p={[0, 0.12, 0.1]} s={[0.088, 0.058, 0.082]} m={skin} />
      <Blob p={[0, 0.072, 0.015]} s={[0.083, 0.052, 0.12]} m={BELLY} />
      <group ref={(g) => (rig.throat = g)} position={[0, 0.085, 0.125]}>
        <Blob p={[0, 0, 0]} s={[0.06, 0.036, 0.048]} m={BELLY} />
      </group>
      <Blob p={[0.035, 0.162, -0.04]} s={[0.022, 0.01, 0.03]} m={SPOTS} />
      <Blob p={[-0.042, 0.155, -0.075]} s={[0.018, 0.01, 0.022]} m={SPOTS} />
      <Blob p={[-0.008, 0.166, 0.01]} s={[0.014, 0.008, 0.018]} m={SPOTS} />

      {[-1, 1].map((side, i) => (
        <group key={side}>
          <Blob p={[side * 0.052, 0.162, 0.108]} s={[0.033, 0.033, 0.033]} m={skin} />
          <group ref={(g) => (rig.eyes[i] = g)} position={[side * 0.062, 0.172, 0.122]}>
            <Blob p={[0, 0, 0]} s={[0.025, 0.025, 0.025]} m={EYE} />
            <Blob p={[side * 0.012, 0.002, 0.018]} s={[0.011, 0.013, 0.009]} m={PUPIL} />
          </group>

          {/* hind leg: hip -> knee -> ankle -> webbed foot */}
          <group ref={(g) => (rig.hips[i] = g)} position={[side * 0.082, 0.085, -0.095]}>
            <Segment length={0.13} width={0.032} m={skin} />
            <group ref={(g) => (rig.knees[i] = g)} position={[0, 0, 0.13]}>
              <Segment length={0.13} width={0.022} m={skin} />
              <group ref={(g) => (rig.ankles[i] = g)} position={[0, 0, 0.13]}>
                <Segment length={0.07} width={0.013} m={skin} />
                <Blob p={[0, 0, 0.095]} s={[0.04, 0.007, 0.045]} m={skin} />
              </group>
            </group>
          </group>

          {/* front leg */}
          <group ref={(g) => (rig.arms[i] = g)} position={[side * 0.065, 0.088, 0.075]}>
            <Segment length={0.085} width={0.017} m={skin} />
            <Blob p={[0, 0, 0.092]} s={[0.025, 0.009, 0.025]} m={skin} />
          </group>
        </group>
      ))}
    </group>
  )
}

// ---------- behaviour ----------

const turnToward = (current: number, target: number, amount: number) =>
  current + Math.atan2(Math.sin(target - current), Math.cos(target - current)) * amount

function release(spot: Spot, id: number) {
  if (spot.pad >= 0 && PADS[spot.pad].occupant === id) PADS[spot.pad].occupant = null
}

function startJump(frog: Frog, id: number, to: Spot, time: number) {
  if (to.pad >= 0) PADS[to.pad].occupant = id
  const distance = Math.hypot(to.x - frog.x, to.z - frog.z)
  frog.to = to
  frog.targetHeading = Math.atan2(to.x - frog.x, to.z - frog.z)
  frog.height = 0.14 + distance * random(0.2, 0.3)
  frog.duration = 2 * Math.sqrt((2 * frog.height) / GRAVITY)
  frog.fromY = restingHeight(frog.from, time, frog.size)
  frog.mode = 'crouch'
  frog.t = 0
  frog.wait = random(0.22, 0.34)
}

function rest(frog: Frog, mode: 'sit' | 'float') {
  frog.mode = mode
  frog.t = 0
  frog.wait = mode === 'sit' ? random(1.2, 5) : random(0.6, 1.8)
  frog.drowsy = random(0.5, 5)
}

// Judged by where the sun actually is (degrees above the horizon), so it works
// for the time buttons and the orbiting sun alike.
const isNight = () => skyState.elev < -3

function updateFrog(frog: Frog, id: number, rig: Rig, dt: number, time: number, splash: Splash) {
  const { root, body, throat } = rig
  if (!root || !body || !throat) return
  frog.t += dt

  let y = restingHeight(frog.from, time, frog.size)
  let pitch = 0
  let squash = 1
  let extend = 0
  let reach = 0

  const night = isNight()

  switch (frog.mode) {
    case 'sleep': {
      // Settled low, head slightly down, slow deep breaths.
      squash = 0.8 + Math.sin(time * 1.6 + id) * 0.035
      pitch = 0.07
      if (!night) {
        rest(frog, 'sit')
        frog.wait = random(0.4, 3) // wake up one by one
      }
      break
    }
    case 'sit': {
      // Small repositioning turns and a pulsing throat.
      frog.heading = turnToward(frog.heading, frog.targetHeading, dt * 4)
      if (Math.random() < dt * 0.25) frog.targetHeading = frog.heading + random(-0.7, 0.7)
      if (night) {
        // No more hopping about: doze off where it is.
        if (frog.t > frog.drowsy) {
          frog.mode = 'sleep'
          frog.t = 0
        }
      } else if (frog.t > frog.wait) {
        const to = chooseTarget(frog.from)
        if (to) startJump(frog, id, to, time)
        else rest(frog, 'sit')
      }
      break
    }
    case 'crouch': {
      // Turn to face the target, then load the legs.
      frog.heading = turnToward(frog.heading, frog.targetHeading, dt * 16)
      const p = Math.min(1, frog.t / frog.wait)
      squash = 1 - 0.22 * p
      pitch = -0.12 * p
      if (p >= 1) {
        frog.heading = frog.targetHeading
        release(frog.from, id)
        if (frog.from.kind === 'pad') {
          PADS[frog.from.pad].dip = 0.022
          PADS[frog.from.pad].dipAge = 0
          splash(frog.x, frog.z, 0, 0.3)
        }
        if (frog.from.kind === 'water') splash(frog.x, frog.z, 0, 0.35)
        frog.fromY = y
        frog.mode = 'leap'
        frog.t = 0
      }
      break
    }
    case 'leap': {
      const u = Math.min(1, frog.t / frog.duration)
      const toY = restingHeight(frog.to, time, frog.size)
      // Ballistic arc: steady horizontal speed, parabolic height.
      frog.x = mix(frog.from.x, frog.to.x, u)
      frog.z = mix(frog.from.z, frog.to.z, u)
      y = mix(frog.fromY, toY, u) + 4 * frog.height * u * (1 - u)
      const distance = Math.hypot(frog.to.x - frog.from.x, frog.to.z - frog.from.z)
      const slope = (toY - frog.fromY + 4 * frog.height * (1 - 2 * u)) / Math.max(distance, 0.1)
      pitch = -Math.atan(slope) * 0.7 // nose up on take-off, down on landing
      // Legs snap straight, trail, then fold in ahead of the landing.
      extend = u < 0.18 ? u / 0.18 : u < 0.45 ? 1 : Math.max(0, 1 - (u - 0.45) / 0.45)
      reach = u < 0.5 ? -Math.min(1, u / 0.15) : Math.min(1, -1 + (u - 0.5) * 6)
      if (u >= 1) {
        frog.from = frog.to
        frog.mode = 'land'
        frog.t = 0
        if (frog.to.kind === 'pad') {
          PADS[frog.to.pad].dip = 0.035
          PADS[frog.to.pad].dipAge = 0
          splash(frog.x, frog.z, 0, 0.45)
        } else if (frog.to.kind === 'water') {
          splash(frog.x, frog.z, 0, 0.8)
          splash(frog.x, frog.z, 0.16, 0.55)
        }
      }
      break
    }
    case 'land': {
      const p = Math.min(1, frog.t / 0.24)
      squash = 1 - 0.3 * Math.sin(p * Math.PI)
      reach = 1 - p
      if (p >= 1) rest(frog, frog.from.kind === 'water' ? 'float' : 'sit')
      break
    }
    case 'float': {
      y = waterY(frog.size) + Math.sin(time * 2.2 + id) * 0.006
      extend = 0.35
      if (frog.t > frog.wait) {
        // Head for the nearest free pad; hop straight up if already close.
        const near = freePads(frog.from, 4).sort(
          (a, b) => Math.hypot(a.x - frog.x, a.z - frog.z) - Math.hypot(b.x - frog.x, b.z - frog.z),
        )[0]
        const out = near ?? pickOne(BANKS.filter((b) => reachable(frog.from, b, 0, 3)))
        if (!out) rest(frog, 'float')
        else if (Math.hypot(out.x - frog.x, out.z - frog.z) < 1) startJump(frog, id, out, time)
        else {
          if (out.pad >= 0) PADS[out.pad].occupant = id
          frog.to = out
          frog.targetHeading = Math.atan2(out.x - frog.x, out.z - frog.z)
          frog.mode = 'swim'
          frog.t = 0
        }
      }
      break
    }
    case 'swim': {
      frog.heading = turnToward(frog.heading, frog.targetHeading, dt * 6)
      // Frog kick: a quick thrust, then a glide while the legs draw back up.
      const stroke = (frog.t % 0.8) / 0.8
      extend = stroke < 0.25 ? stroke / 0.25 : 1 - (stroke - 0.25) / 0.75
      reach = -extend
      y = waterY(frog.size) + Math.sin(stroke * Math.PI) * 0.008
      const speed = stroke < 0.3 ? 1.1 : 1.1 * Math.max(0.12, 1 - (stroke - 0.3) * 1.5)
      const dx = frog.to.x - frog.x
      const dz = frog.to.z - frog.z
      const left = Math.hypot(dx, dz)
      frog.x += (dx / left) * speed * dt
      frog.z += (dz / left) * speed * dt
      if (stroke < dt / 0.8) splash(frog.x, frog.z, 0, 0.25)
      if (left < 0.75) {
        frog.from = { x: frog.x, z: frog.z, kind: 'water', pad: -1 }
        startJump(frog, id, frog.to, time)
      }
      break
    }
  }

  root.position.set(frog.x, y, frog.z)
  root.rotation.set(pitch, frog.heading, 0, 'YXZ')
  root.scale.setScalar(frog.size)
  body.scale.set(1 + (1 - squash) * 0.35, squash, 1)
  pose(rig, extend, reach)

  const breath = frog.mode === 'sit' || frog.mode === 'float'
  throat.scale.setScalar(breath ? 1 + Math.max(0, Math.sin(time * 7 + id * 2)) * 0.22 : 1)

  frog.blinkIn -= dt
  if (frog.blinkIn < -0.12) frog.blinkIn = random(2, 6)
  const asleep = frog.mode === 'sleep'
  rig.eyes.forEach((eye) => eye?.scale.set(1, asleep || frog.blinkIn < 0 ? 0.12 : 1, 1))

  // Little "z"s drifting up from a sleeping frog.
  rig.zs.forEach((z, i) => {
    if (!z) return
    z.visible = asleep
    if (!asleep) return
    const p = (time * 0.35 + id * 0.17 + i / 3) % 1
    z.position.set(0.05 + p * 0.12 + Math.sin(p * 9) * 0.02, 0.22 + p * 0.32, 0.08)
    z.scale.setScalar(0.09 + p * 0.11)
    ;(z.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.9
  })
}

function makeFrog(id: number): Frog {
  const free = PADS.flatMap((p, i) => (p.occupant === null ? [i] : []))
  // Spread the starting pads out along the river.
  const index = free[Math.floor((id * free.length) / COUNT) % free.length]
  PADS[index].occupant = id
  const spot = padSpot(index)
  const heading = random(0, Math.PI * 2)
  return {
    size: SIZES[id % SIZES.length] * random(0.95, 1.05), drowsy: random(0.5, 5),
    mode: 'sit', t: 0, wait: random(0.5, 4), from: spot, to: spot, fromY: 0, height: 0, duration: 1,
    x: spot.x, z: spot.z, heading, targetHeading: heading, blinkIn: random(1, 5),
  }
}

function makeZTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.font = 'bold 52px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#dfe8ff'
  ctx.fillText('z', 32, 32)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function Frogs({ splash }: { splash: Splash }) {
  const frogs = useRef<Frog[]>([])
  const rigs = useMemo<Rig[]>(
    () => Array.from({ length: COUNT }, () => ({ root: null, body: null, throat: null, eyes: [], hips: [], knees: [], ankles: [], arms: [], zs: [] })),
    [],
  )
  const time = useRef(0)
  const zTexture = useMemo(makeZTexture, [])

  useEffect(() => {
    PADS.forEach((p) => (p.occupant = null))
    frogs.current = []
    for (let i = 0; i < COUNT; i++) frogs.current.push(makeFrog(i))
  }, [])

  useFrame(({ clock }, delta) => {
    time.current = clock.elapsedTime
    const dt = Math.min(delta, 1 / 30)
    frogs.current.forEach((frog, i) => updateFrog(frog, i, rigs[i], dt, clock.elapsedTime, splash))
  })

  // A pebble landing close by sends a frog leaping.
  useEffect(
    () =>
      onSplash(({ x, z, strength }) => {
        frogs.current.forEach((frog, id) => {
          if (Math.hypot(frog.x - x, frog.z - z) > 0.8 + strength * 1.2) return
          if (!['sit', 'float', 'sleep'].includes(frog.mode)) return
          const to = chooseTarget(frog.from)
          if (to) {
            startJump(frog, id, to, time.current)
            frog.wait = 0.05
          }
        })
      }),
    [],
  )

  const startle = (id: number) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const frog = frogs.current[id]
    if (!frog || !['sit', 'float', 'sleep'].includes(frog.mode)) return
    const to = chooseTarget(frog.from)
    if (to) {
      startJump(frog, id, to, time.current)
      frog.wait = 0.08 // no time to dawdle
    }
  }

  return (
    <group>
      {rigs.map((rig, i) => (
        <group key={i} ref={(g) => (rig.root = g)} onPointerDown={startle(i)}>
          <FrogModel rig={rig} skin={SKINS[i % SKINS.length]} />
          {[0, 1, 2].map((k) => (
            <sprite key={k} ref={(z) => (rig.zs[k] = z)} visible={false} raycast={() => null}>
              <spriteMaterial map={zTexture} transparent depthWrite={false} />
            </sprite>
          ))}
        </group>
      ))}
    </group>
  )
}
