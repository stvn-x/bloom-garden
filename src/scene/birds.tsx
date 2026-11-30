import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { allPerches, TREE_SPECS, type Perch } from './trees'
import { distanceToRiver } from './river'
import { BOWL, DRINK_SPOTS } from './furniture'
import { dampAngle, groundY, nightAmount, Snooze, sunElevation } from './nature'

// OWNER: Person C (ambient life). Songbirds and an owl that live on the tree branches.
// Birds: by day they perch on branches, look around, flit between trees and hop on the grass
//        to peck, and drop by the bird fountains to drink; as night falls each flies back to
//        its own branch, tucks its head and sleeps.
// Owl:   sits on a big oak limb day and night - asleep by day, awake from dusk with glowing
//        eyes, swivelling its head and blinking.
// Tap a bird to make it fly off (or wake it briefly at night); tap the owl to make it look at you.

const BIRD_SCALE = 1.5

type BirdLook = { back: string; breast: string; head: string; wing: string; beak: string; tail?: string }
const LOOKS: BirdLook[] = [
  { back: '#6b5848', breast: '#d8662a', head: '#3f352d', wing: '#594838', beak: '#e1b03a' }, // robin
  { back: '#3b6fd0', breast: '#c8693a', head: '#3b6fd0', wing: '#2c58b6', beak: '#2a2a2a' }, // bluebird
  { back: '#8a6a4a', breast: '#d8cbb5', head: '#7a5a3a', wing: '#6c5036', beak: '#55473a' }, // sparrow
  { back: '#f0c51f', breast: '#f5d52c', head: '#1d1d1d', wing: '#202020', beak: '#efa060' }, // goldfinch
  { back: '#c21d1d', breast: '#d42727', head: '#c21d1d', wing: '#9c1717', beak: '#ff8b2a' }, // cardinal
  { back: '#7c9a5a', breast: '#f1d535', head: '#3a7ed4', wing: '#4877c6', beak: '#2a2a2a' }, // blue tit
  { back: '#8f6d4d', breast: '#e2d4bd', head: '#6e4f33', wing: '#715336', beak: '#5a4a3a' }, // sparrow
]

// ---------- shared geometry ----------
let geo: ReturnType<typeof buildGeo> | null = null
function ellipsoid(rx: number, ry: number, rz: number, w = 14, h = 10) {
  const g = new THREE.SphereGeometry(1, w, h)
  g.scale(rx, ry, rz)
  return g
}
function buildGeo() {
  const wingShape = new THREE.Shape()
  wingShape.moveTo(0, 0)
  wingShape.bezierCurveTo(0.05, 0.02, 0.1, 0.0, 0.125, -0.03) // leading edge to tip
  wingShape.bezierCurveTo(0.09, -0.04, 0.05, -0.06, 0.0, -0.055) // trailing edge back to body
  wingShape.closePath()
  const wing = new THREE.ShapeGeometry(wingShape, 8)
  wing.rotateX(-Math.PI / 2) // lies flat, extends +x, trailing edge toward +z (back)
  const beak = new THREE.ConeGeometry(0.009, 0.03, 8)
  beak.rotateX(-Math.PI / 2)
  const tail = new THREE.BoxGeometry(0.036, 0.006, 0.07)
  tail.translate(0, 0, 0.035)
  const leg = new THREE.CylinderGeometry(0.0035, 0.0035, 0.035, 4)
  leg.translate(0, 0.0175, 0)
  return {
    body: ellipsoid(0.048, 0.046, 0.072),
    breast: ellipsoid(0.042, 0.04, 0.05),
    head: ellipsoid(0.034, 0.033, 0.035),
    eye: ellipsoid(0.0062, 0.0062, 0.0062, 8, 6),
    beak,
    tail,
    leg,
    wing,
    hit: new THREE.SphereGeometry(0.11, 8, 6),
  }
}
function getGeo() {
  return (geo ??= buildGeo())
}

// ---------- perch bookkeeping ----------
const OWL_TREE = 3 // the oak nearest the starting camera
function owlPerch(perches: Perch[]) {
  const onTree = perches.filter((p) => p.tree === OWL_TREE && p.level === 1)
  const pool = onTree.length ? onTree : perches
  // among the thickest limbs, take the lowest one (more open space above for its head)
  const thick = [...pool].sort((a, b) => b.radius - a.radius).slice(0, 4)
  return thick.reduce((best, p) => (p.pos.y < best.pos.y ? p : best), thick[0])
}
/** Owls face out from the trunk so you can see their face. */
function owlYaw(p: Perch) {
  const t = TREE_SPECS[p.tree]
  return Math.atan2(p.pos.x - t.x, p.pos.z - t.z)
}
const taken = new Set<number>()
const drinking = new Set<number>() // bird-fountain places in use

function freePerch(perches: Perch[], avoid: number, exclude: Perch) {
  for (let k = 0; k < 30; k++) {
    const i = Math.floor(Math.random() * perches.length)
    if (i !== avoid && !taken.has(i) && perches[i] !== exclude) return i
  }
  return avoid
}

const HOME_TREES = TREE_SPECS.filter((t) => !t.backdrop)

function groundSpot(out: THREE.Vector3) {
  for (let k = 0; k < 20; k++) {
    const t = HOME_TREES[Math.floor(Math.random() * HOME_TREES.length)]
    const a = Math.random() * Math.PI * 2
    const r = 1.5 + Math.random() * 2.5
    const x = t.x + Math.cos(a) * r
    const z = t.z + Math.sin(a) * r
    out.set(x, groundY(x, z), z)
    if (distanceToRiver(x, z) > 0.5) break // hop on the grass, not the river
  }
  return out
}

// ---------- songbird ----------
type BirdMode = 'perch' | 'fly' | 'ground' | 'drink'

function Bird({ index }: { index: number }) {
  const look = LOOKS[index % LOOKS.length]
  const g = getGeo()
  const perches = allPerches()
  const owl = useMemo(() => owlPerch(perches), [perches])

  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const tail = useRef<THREE.Mesh>(null!)
  const wingR = useRef<THREE.Group>(null!)
  const wingL = useRef<THREE.Group>(null!)
  const eyes = useRef<THREE.Group>(null!)

  const s = useMemo(() => {
    const home = freePerch(perches, -1, owl)
    taken.add(home)
    return {
      mode: 'perch' as BirdMode,
      home,
      perch: home,
      pos: perches[home].pos.clone(),
      yaw: perches[home].yaw,
      from: new THREE.Vector3(),
      ctrl: new THREE.Vector3(),
      to: new THREE.Vector3(),
      toYaw: 0,
      next: 'perch' as BirdMode,
      nextPerch: home,
      u: 0,
      dur: 1,
      timer: 3 + Math.random() * 8,
      lookIn: 0,
      headYaw: 0,
      headPitch: 0,
      headYawT: 0,
      headPitchT: 0,
      hopT: 0,
      hopFrom: new THREE.Vector3(),
      hopTo: new THREE.Vector3(),
      peck: 0,
      flap: 0,
      hopDur: 1,
      sleep: 0,
      wakeUntil: 0,
      clock: 0,
      spot: -1, // which place at a bird fountain
      sip: 0,
    }
  }, [perches, owl])

  useEffect(
    () => () => {
      taken.delete(s.perch)
      drinking.delete(s.spot)
      document.body.style.cursor = 'auto'
    },
    [s],
  )

  const flyTo = (to: THREE.Vector3, mode: BirdMode, perch: number, yaw: number) => {
    taken.delete(s.perch)
    drinking.delete(s.spot)
    s.spot = -1
    if (mode === 'perch') taken.add(perch)
    s.from.copy(s.pos)
    s.to.copy(to)
    const dist = s.from.distanceTo(s.to)
    s.ctrl.addVectors(s.from, s.to).multiplyScalar(0.5)
    s.ctrl.y = Math.max(s.from.y, s.to.y) + 0.6 + dist * 0.25
    s.dur = 0.5 + dist / 3.2
    s.u = 0
    s.mode = 'fly'
    s.next = mode
    s.nextPerch = perch
    s.toYaw = yaw
    s.perch = mode === 'perch' ? perch : -1
  }

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = clock.elapsedTime
    s.clock = t
    const night = nightAmount()
    const awake = t < s.wakeUntil

    // ---- decide ----
    if (s.mode !== 'fly') {
      if (night > 0.4) {
        // go home to roost
        if (!(s.mode === 'perch' && s.perch === s.home)) flyTo(perches[s.home].pos, 'perch', s.home, perches[s.home].yaw)
      } else {
        s.timer -= dt
        if (s.timer <= 0) {
          s.timer = s.mode === 'ground' ? 6 + Math.random() * 8 : 4 + Math.random() * 10
          const free = DRINK_SPOTS.map((_, i) => i).filter((i) => !drinking.has(i))
          if (s.mode !== 'drink' && free.length && Math.random() < 0.45) {
            const i = free[Math.floor(Math.random() * free.length)]
            const { x, z, yaw } = DRINK_SPOTS[i]
            flyTo(new THREE.Vector3(x, BOWL.rimY, z), 'drink', -1, yaw)
            s.spot = i
            drinking.add(i)
          } else if (s.mode === 'perch' && Math.random() < 0.4) {
            const spot = groundSpot(new THREE.Vector3())
            flyTo(spot, 'ground', -1, Math.random() * Math.PI * 2)
          } else {
            const p = freePerch(perches, s.perch, owl)
            flyTo(perches[p].pos, 'perch', p, perches[p].yaw)
          }
        }
      }
    }

    // ---- move ----
    let wing = 0 // 0 = folded
    let flapAngle = 0
    if (s.mode === 'fly') {
      s.u = Math.min(1, s.u + dt / s.dur)
      const u = s.u
      const prev = s.pos.clone()
      const a = (1 - u) * (1 - u)
      const b = 2 * (1 - u) * u
      const c = u * u
      s.pos.set(
        a * s.from.x + b * s.ctrl.x + c * s.to.x,
        a * s.from.y + b * s.ctrl.y + c * s.to.y,
        a * s.from.z + b * s.ctrl.z + c * s.to.z,
      )
      const v = s.pos.clone().sub(prev)
      if (v.x * v.x + v.z * v.z > 1e-7) s.yaw = dampAngle(s.yaw, Math.atan2(-v.x, -v.z), 10, dt)
      s.flap += dt * 30
      wing = 1
      flapAngle = Math.sin(s.flap) * 0.9 + 0.2
      body.current.rotation.x = THREE.MathUtils.clamp(-v.y / Math.max(dt, 1e-3) * 0.1, -0.5, 0.5)
      if (u >= 1) {
        s.mode = s.next
        s.timer = 4 + Math.random() * 8
        s.sip = 0
        body.current.rotation.x = 0
      }
    } else if (s.mode === 'perch') {
      s.yaw = dampAngle(s.yaw, perches[s.perch]?.yaw ?? s.yaw, 4, dt)
    } else if (s.mode === 'drink') {
      s.yaw = dampAngle(s.yaw, s.toYaw, 8, dt)
      s.sip += dt
    } else if (s.mode === 'ground') {
      // little two-footed hops, then peck
      s.hopT -= dt
      if (s.hopT <= 0) {
        s.hopT = 0.5 + Math.random() * 0.7
        s.hopDur = s.hopT
        if (Math.random() < 0.6) {
          s.yaw += (Math.random() - 0.5) * 1.6
          s.hopFrom.copy(s.pos)
          const step = 0.08 + Math.random() * 0.1
          const x = s.pos.x - Math.sin(s.yaw) * step
          const z = s.pos.z - Math.cos(s.yaw) * step
          s.hopTo.set(x, groundY(x, z), z)
        } else {
          s.hopFrom.copy(s.pos)
          s.hopTo.copy(s.pos)
          s.peck = 0.35
        }
      }
      const hk = THREE.MathUtils.clamp((s.hopDur - s.hopT) / 0.22, 0, 1)
      s.pos.lerpVectors(s.hopFrom, s.hopTo, hk)
      s.pos.y += Math.sin(hk * Math.PI) * 0.03
    }

    // ---- sleep / idle pose ----
    const roosting = s.mode === 'perch' && s.perch === s.home && night > 0.4
    s.sleep = THREE.MathUtils.damp(s.sleep, roosting && !awake ? 1 : 0, 3, dt)

    s.lookIn -= dt
    if (s.lookIn <= 0) {
      s.lookIn = 0.3 + Math.random() * 1.4
      s.headYawT = (Math.random() - 0.5) * 1.8
      s.headPitchT = (Math.random() - 0.5) * 0.5
    }
    s.peck = Math.max(0, s.peck - dt)
    const peckPitch = s.peck > 0 ? Math.sin((s.peck / 0.35) * Math.PI) * 1.0 : 0
    s.headYaw = THREE.MathUtils.damp(s.headYaw, s.mode === 'fly' ? 0 : s.headYawT, 12, dt)
    s.headPitch = THREE.MathUtils.damp(s.headPitch, s.mode === 'fly' ? 0 : s.headPitchT, 12, dt)

    // Drinking: dip the beak, then lift the head to let the water run down.
    let dip = 0
    let swallow = 0
    if (s.mode === 'drink') {
      const c = (s.sip % 1.9) / 1.9
      dip = c < 0.25 ? c / 0.25 : c < 0.45 ? 1 : c < 0.6 ? 1 - (c - 0.45) / 0.15 : 0
      swallow = c > 0.6 && c < 0.9 ? Math.sin(((c - 0.6) / 0.3) * Math.PI) : 0
      body.current.rotation.x = -0.6 * dip // birds face -Z, so negative is nose down
    }

    const sl = s.sleep
    head.current.rotation.set(
      THREE.MathUtils.lerp(s.headPitch * (1 - dip) + peckPitch - 0.95 * dip + 0.55 * swallow, 0.55, sl),
      THREE.MathUtils.lerp(s.headYaw * (1 - dip), 2.3, sl), // tuck the head back over the shoulder
      0,
      'YXZ',
    )
    head.current.position.set(0, THREE.MathUtils.lerp(0.048, 0.03, sl), THREE.MathUtils.lerp(-0.058, -0.035, sl))
    eyes.current.scale.y = THREE.MathUtils.lerp(1, 0.12, sl)
    body.current.scale.setScalar(1 + sl * 0.12) // fluffed up
    tail.current.rotation.x = -0.25 + (s.mode === 'perch' && sl < 0.5 ? Math.max(0, Math.sin(t * 2.3 + index)) ** 8 * -0.4 : 0)

    // wings: folded along the sides, or flapping
    const fold = 1 - wing
    wingR.current.rotation.set(0, fold * -1.25, fold * -1.0 + wing * flapAngle)
    wingL.current.rotation.set(0, fold * 1.25, fold * 1.0 - wing * flapAngle)

    root.current.position.copy(s.pos)
    root.current.position.y -= 0.014 * dip // crouch to reach the water
    root.current.rotation.y = s.yaw
  })

  const onTap = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (nightAmount() > 0.4 && s.mode === 'perch') {
      // sleepy bird: opens its eyes and looks around for a moment
      s.headYawT = (Math.random() - 0.5) * 1.6
      s.wakeUntil = s.clock + 2.5
      return
    }
    if (s.mode !== 'fly') {
      const p = freePerch(perches, s.perch, owl)
      flyTo(perches[p].pos, 'perch', p, perches[p].yaw)
    }
  }

  return (
    <group ref={root} scale={BIRD_SCALE}>
      <mesh
        geometry={g.hit}
        position={[0, 0.07, 0]}
        onPointerDown={onTap}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto'
        }}
      >
        <meshBasicMaterial visible={false} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} geometry={g.leg} position={[0.014 * sx, 0, 0.005]}>
          <meshStandardMaterial color="#6b5040" roughness={0.8} />
        </mesh>
      ))}
      <group ref={body} position={[0, 0.07, 0]}>
        <mesh geometry={g.body} castShadow>
          <meshStandardMaterial color={look.back} roughness={0.85} />
        </mesh>
        <mesh geometry={g.breast} position={[0, -0.01, -0.025]}>
          <meshStandardMaterial color={look.breast} roughness={0.9} />
        </mesh>
        <mesh ref={tail} geometry={g.tail} position={[0, 0.012, 0.055]}>
          <meshStandardMaterial color={look.tail ?? look.wing} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
        <group ref={wingR} position={[0.036, 0.022, -0.02]}>
          <mesh geometry={g.wing} castShadow>
            <meshStandardMaterial color={look.wing} roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
        </group>
        <group ref={wingL} position={[-0.036, 0.022, -0.02]}>
          <mesh geometry={g.wing} scale={[-1, 1, 1]} castShadow>
            <meshStandardMaterial color={look.wing} roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
        </group>
        <group ref={head} position={[0, 0.048, -0.058]}>
          <mesh geometry={g.head} castShadow>
            <meshStandardMaterial color={look.head} roughness={0.85} />
          </mesh>
          <mesh geometry={g.beak} position={[0, -0.004, -0.044]}>
            <meshStandardMaterial color={look.beak} roughness={0.6} />
          </mesh>
          <group ref={eyes}>
            {[-1, 1].map((sx) => (
              <mesh key={sx} geometry={g.eye} position={[0.024 * sx, 0.008, -0.016]}>
                <meshStandardMaterial color="#111111" roughness={0.2} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
      <Snooze amount={() => s.sleep} position={[0, 0.16, 0]} size={0.7} />
    </group>
  )
}

// ---------- owl ----------

function Owl() {
  const perch = useMemo(() => owlPerch(allPerches()), [])
  const bodyYaw = useMemo(() => owlYaw(perch), [perch])
  const head = useRef<THREE.Group>(null!)
  const lids = useRef<THREE.Group>(null!)
  const irisMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffc21a', emissive: '#ffb000', emissiveIntensity: 0, roughness: 0.3 }), [])
  const body = useRef<THREE.Group>(null!)
  const st = useMemo(() => ({ awake: 0, yaw: 0, yawT: 0, lookIn: 0, blink: 0, blinkIn: 2, lookAtCam: 0, peekUntil: 0 }), [])
  const sleepRef = useRef(0)

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = clock.elapsedTime
    // owls wake at dusk (sun low) and sleep through the day
    const wantAwake = sunElevation() < 10 || t < st.peekUntil ? 1 : 0
    st.awake = THREE.MathUtils.damp(st.awake, wantAwake, 2, dt)
    sleepRef.current = 1 - st.awake

    st.lookIn -= dt
    if (st.lookIn <= 0) {
      st.lookIn = 1.5 + Math.random() * 3
      st.yawT = (Math.random() - 0.5) * 3.2 // owls can turn their heads a long way
    }
    let target = st.yawT * st.awake
    if (t < st.lookAtCam) {
      const toCam = new THREE.Vector3().subVectors(camera.position, perch.pos)
      // the owl's face points along +z in its own space, and its body is turned bodyYaw
      target = Math.atan2(toCam.x, toCam.z) - bodyYaw
      target = Math.atan2(Math.sin(target), Math.cos(target))
    }
    st.yaw = dampAngle(st.yaw, target, 4, dt)
    head.current.rotation.y = st.yaw
    head.current.rotation.x = (1 - st.awake) * 0.3

    st.blinkIn -= dt
    if (st.blinkIn <= 0) {
      st.blinkIn = 2 + Math.random() * 4
      st.blink = 0.18
    }
    st.blink = Math.max(0, st.blink - dt)
    const open = st.awake * (st.blink > 0 ? 0.1 : 1)
    lids.current.scale.y = THREE.MathUtils.lerp(1, 0.05, open)
    irisMat.emissiveIntensity = 0.5 * nightAmount() * open
    body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.015 // breathing
  })

  const onTap = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    st.lookAtCam = (headClock.current ?? 0) + 3
    if (st.awake < 0.5) st.peekUntil = (headClock.current ?? 0) + 3
  }
  const headClock = useRef(0)
  useFrame(({ clock }) => {
    headClock.current = clock.elapsedTime
  })

  const feather = '#8a6e52'
  const face = '#e2d2b2'
  return (
    <group position={perch.pos} rotation={[0, bodyYaw, 0]} scale={1.25}>
      <mesh
        position={[0, 0.2, 0]}
        onPointerDown={onTap}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto'
        }}
      >
        <sphereGeometry args={[0.22, 8, 6]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <group ref={body}>
        {/* body + speckled lighter belly */}
        <mesh position={[0, 0.13, 0]} scale={[0.1, 0.13, 0.09]} castShadow>
          <sphereGeometry args={[1, 18, 14]} />
          <meshStandardMaterial color={feather} roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.11, 0.045]} scale={[0.075, 0.1, 0.055]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshStandardMaterial color="#d8c4a0" roughness={0.95} />
        </mesh>
        {/* folded wings */}
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[0.075 * sx, 0.13, -0.01]} rotation={[0.15, 0, 0.12 * sx]} scale={[0.035, 0.11, 0.075]} castShadow>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color="#6e5640" roughness={0.95} />
          </mesh>
        ))}
        {/* feet */}
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[0.03 * sx, 0.008, 0.03]} scale={[0.018, 0.01, 0.025]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshStandardMaterial color="#d9a441" roughness={0.6} />
          </mesh>
        ))}
      </group>
      {/* head */}
      <group ref={head} position={[0, 0.29, 0]}>
        <mesh scale={[0.095, 0.08, 0.085]} castShadow>
          <sphereGeometry args={[1, 18, 14]} />
          <meshStandardMaterial color={feather} roughness={0.95} />
        </mesh>
        {/* facial discs */}
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[0.035 * sx, 0, 0.06]} rotation={[0, 0.35 * sx, 0]} scale={[0.04, 0.045, 0.02]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color={face} roughness={0.9} />
          </mesh>
        ))}
        {/* eyes: iris + pupil, with lids that close */}
        {[-1, 1].map((sx) => (
          <group key={sx} position={[0.035 * sx, 0.005, 0.077]}>
            <mesh material={irisMat}>
              <sphereGeometry args={[0.019, 14, 10]} />
            </mesh>
            <mesh position={[0, 0, 0.012]}>
              <sphereGeometry args={[0.009, 10, 8]} />
              <meshStandardMaterial color="#0d0d0d" roughness={0.2} />
            </mesh>
          </group>
        ))}
        <group ref={lids}>
          {[-1, 1].map((sx) => (
            <mesh key={sx} position={[0.035 * sx, 0.005, 0.079]} scale={[0.022, 0.022, 0.016]}>
              <sphereGeometry args={[1, 12, 8]} />
              <meshStandardMaterial color={face} roughness={0.9} />
            </mesh>
          ))}
        </group>
        {/* beak + ear tufts */}
        <mesh position={[0, -0.022, 0.085]} rotation={[Math.PI / 2 + 0.5, 0, 0]}>
          <coneGeometry args={[0.009, 0.026, 8]} />
          <meshStandardMaterial color="#4a3a2a" roughness={0.6} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[0.055 * sx, 0.07, 0.01]} rotation={[0, 0, -0.35 * sx]}>
            <coneGeometry args={[0.016, 0.05, 6]} />
            <meshStandardMaterial color="#6e5640" roughness={0.95} />
          </mesh>
        ))}
      </group>
      <Snooze amount={() => sleepRef.current} position={[0.06, 0.4, 0]} size={1} />
    </group>
  )
}

export function Birds() {
  return (
    <group>
      {LOOKS.map((_, i) => (
        <Bird key={i} index={i} />
      ))}
      <Owl />
    </group>
  )
}
