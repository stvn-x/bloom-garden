import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { TREE_SPECS } from './trees'
import { distanceToRiver } from './river'
import { dampAngle, groundY, mulberry32, nightAmount, Snooze } from './nature'

// OWNER: Person C (ambient life). Squirrels foraging for acorns under the oaks.
// Day:   bound from acorn to acorn, sit up holding a nut and nibble it, glance around,
//        flick their bushy tails.
// Night: scamper to the foot of their tree, curl up with the tail over them and sleep.
// Tap one: it startles and dashes off (or blinks awake for a moment at night).

const SCALE = 1.6
const FUR = '#9a5a2e'
const BELLY = '#ead6b4'

const OAKS = TREE_SPECS.map((t, i) => ({ ...t, i })).filter((t) => t.kind === 'oak' && !t.backdrop)

// acorns scattered under the oaks (static), on dry ground; oak says whose tree they're under
const ACORNS: (THREE.Vector3 & { oak?: number })[] = (() => {
  const rand = mulberry32(777)
  const list: (THREE.Vector3 & { oak?: number })[] = []
  for (const t of OAKS) {
    for (let k = 0; k < 14; k++) {
      const a = rand() * Math.PI * 2
      const r = (0.8 + rand() * 2.4) * t.scale
      const x = t.x + Math.cos(a) * r
      const z = t.z + Math.sin(a) * r
      if (distanceToRiver(x, z) < 0.6) continue
      list.push(Object.assign(new THREE.Vector3(x, groundY(x, z), z), { oak: t.i }))
    }
  }
  return list
})()

function Acorns() {
  const nut = useRef<THREE.InstancedMesh>(null!)
  const cap = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3(1.6, 1.6, 1.6)
    const rand = mulberry32(9)
    ACORNS.forEach((p, i) => {
      q.setFromEuler(new THREE.Euler(Math.PI / 2 + (rand() - 0.5) * 0.6, rand() * 6, 0))
      m.compose(p.clone().setY(p.y + 0.025), q, s)
      nut.current.setMatrixAt(i, m)
      cap.current.setMatrixAt(i, m)
    })
    nut.current.instanceMatrix.needsUpdate = true
    cap.current.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <group>
      <instancedMesh ref={nut} args={[undefined, undefined, ACORNS.length]} castShadow frustumCulled={false}>
        <sphereGeometry args={[0.016, 10, 8]} />
        <meshStandardMaterial color="#9a6a32" roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={cap} args={[undefined, undefined, ACORNS.length]} frustumCulled={false}>
        <sphereGeometry args={[0.018, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#5c4430" roughness={1} />
      </instancedMesh>
    </group>
  )
}

// tail: a fluffy S-curve of spheres rising behind the back and curling forward
const TAIL: [number, number, number, number][] = [
  [0, 0.0, 0.02, 0.026],
  [0, 0.04, 0.06, 0.034],
  [0, 0.1, 0.085, 0.042],
  [0, 0.16, 0.08, 0.046],
  [0, 0.21, 0.05, 0.044],
  [0, 0.235, 0.01, 0.038],
  [0, 0.235, -0.025, 0.03],
]

type Mode = 'run' | 'eat' | 'look' | 'den' | 'sleep'

function Squirrel({ index }: { index: number }) {
  const oak = OAKS[index % OAKS.length]
  const den = useMemo(() => {
    const a = index * 2.1 + 0.6
    const x = oak.x + Math.cos(a) * 0.55 * oak.scale
    const z = oak.z + Math.sin(a) * 0.55 * oak.scale
    return { pos: new THREE.Vector3(x, groundY(x, z), z), yaw: Math.atan2(Math.cos(a), Math.sin(a)) }
  }, [oak, index])

  // each squirrel forages only under its own oak, so it never has to cross the river
  const mine = useMemo(() => {
    const own = ACORNS.filter((a) => a.oak === oak.i)
    return own.length ? own : ACORNS
  }, [oak])

  const root = useRef<THREE.Group>(null!)
  const pose = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const tail = useRef<THREE.Group>(null!)
  const nut = useRef<THREE.Group>(null!)
  const eyes = useRef<THREE.Group>(null!)

  const s = useMemo(
    () => ({
      mode: 'run' as Mode,
      pos: den.pos.clone(),
      target: new THREE.Vector3(),
      yaw: Math.random() * 6,
      speed: 1.4,
      timer: 0,
      gait: 0,
      upright: 0,
      curl: 0,
      wakeUntil: 0,
      clock: 0,
      lookYaw: 0,
      lookIn: 0,
    }),
    [den],
  )

  const runTo = (p: THREE.Vector3, speed: number, mode: Mode = 'run') => {
    s.target.copy(p)
    s.speed = speed
    s.mode = mode
  }

  useEffect(() => {
    runTo(mine[Math.floor(Math.random() * mine.length)], 1.4)
    return () => void (document.body.style.cursor = 'auto')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = clock.elapsedTime
    s.clock = t
    const night = nightAmount()

    if (night > 0.45 && s.mode !== 'den' && s.mode !== 'sleep') runTo(den.pos, 1.8, 'den')
    if (night < 0.3 && s.mode === 'sleep') {
      s.mode = 'look'
      s.timer = 1.5
    }

    let moving = false
    if (s.mode === 'run' || s.mode === 'den') {
      const to = s.target.clone().sub(s.pos)
      to.y = 0
      const d = to.length()
      if (d < 0.05) {
        if (s.mode === 'den') {
          s.mode = 'sleep'
        } else {
          s.mode = 'eat'
          s.timer = 4 + Math.random() * 4
        }
      } else {
        moving = true
        to.normalize()
        s.yaw = dampAngle(s.yaw, Math.atan2(-to.x, -to.z), 10, dt)
        s.pos.addScaledVector(to, Math.min(d, s.speed * dt))
        s.pos.y = groundY(s.pos.x, s.pos.z)
      }
    } else if (s.mode === 'eat' || s.mode === 'look') {
      s.timer -= dt
      if (s.timer <= 0) {
        if (s.mode === 'eat') {
          s.mode = 'look'
          s.timer = 1 + Math.random() * 1.5
        } else {
          runTo(mine[Math.floor(Math.random() * mine.length)], 1.2 + Math.random() * 0.6)
        }
      }
    } else if (s.mode === 'sleep') {
      s.yaw = dampAngle(s.yaw, den.yaw, 3, dt)
    }

    // ---- pose ----
    const awakeTap = t < s.wakeUntil
    s.upright = THREE.MathUtils.damp(s.upright, s.mode === 'eat' || s.mode === 'look' ? 1 : 0, 8, dt)
    s.curl = THREE.MathUtils.damp(s.curl, s.mode === 'sleep' ? 1 : 0, 3, dt)

    // bounding gait: body rocks and hops while running
    if (moving) s.gait += dt * s.speed * 9
    const hop = moving ? Math.abs(Math.sin(s.gait)) * 0.045 : 0
    const rock = moving ? Math.sin(s.gait * 2) * 0.25 : 0
    pose.current.position.y = hop - s.curl * 0.03
    pose.current.rotation.x = s.upright * 0.95 + rock * (1 - s.upright)

    // head: nibble when eating, glance around when looking, tucked when sleeping
    s.lookIn -= dt
    if (s.lookIn <= 0) {
      s.lookIn = 0.4 + Math.random() * 0.9
      s.lookYaw = (Math.random() - 0.5) * 1.6
    }
    const nibble = s.mode === 'eat' ? Math.sin(t * 22) * 0.12 : 0
    head.current.rotation.set(
      -s.upright * 0.75 + nibble + s.curl * 0.7,
      s.mode === 'look' ? s.lookYaw : 0,
      0,
      'YXZ',
    )
    eyes.current.scale.y = s.curl > 0.5 && !awakeTap ? 0.12 : 1
    nut.current.visible = s.mode === 'eat'

    // tail: streams back while running, flicks when sitting, wraps over the body asleep
    const flick = s.mode === 'look' || s.mode === 'eat' ? Math.max(0, Math.sin(t * 3 + index)) ** 10 * 0.5 : 0
    tail.current.rotation.x = THREE.MathUtils.lerp(moving ? 0.9 + Math.sin(s.gait) * 0.15 : -s.upright * 0.6 - flick, -1.35, s.curl)

    root.current.position.copy(s.pos)
    root.current.rotation.y = s.yaw
  })

  const onTap = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (s.mode === 'sleep') {
      s.wakeUntil = s.clock + 2
      return
    }
    // startled: dash to a far acorn
    const away = mine.reduce((best, p) => (p.distanceToSquared(s.pos) > best.distanceToSquared(s.pos) ? p : best), mine[0])
    runTo(away, 3.2)
  }

  return (
    <group ref={root} scale={SCALE}>
      <mesh
        position={[0, 0.08, 0]}
        onPointerDown={onTap}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto'
        }}
      >
        <sphereGeometry args={[0.16, 8, 6]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      {/* pose pivots at the hind feet so sitting up rotates around the haunches */}
      <group ref={pose} position={[0, 0, 0.05]}>
        <group position={[0, 0, -0.05]}>
          {/* torso + belly */}
          <mesh position={[0, 0.065, -0.02]} scale={[0.05, 0.055, 0.09]} castShadow>
            <sphereGeometry args={[1, 16, 12]} />
            <meshStandardMaterial color={FUR} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.05, -0.04]} scale={[0.038, 0.04, 0.065]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color={BELLY} roughness={0.95} />
          </mesh>
          {/* haunches + feet */}
          {[-1, 1].map((sx) => (
            <group key={sx}>
              <mesh position={[0.038 * sx, 0.04, 0.03]} scale={[0.022, 0.035, 0.045]} castShadow>
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial color={FUR} roughness={0.95} />
              </mesh>
              <mesh position={[0.035 * sx, 0.008, 0.0]} scale={[0.014, 0.008, 0.035]}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshStandardMaterial color="#7a4524" roughness={0.95} />
              </mesh>
              <mesh position={[0.022 * sx, 0.025, -0.085]} scale={[0.011, 0.028, 0.011]}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshStandardMaterial color={FUR} roughness={0.95} />
              </mesh>
            </group>
          ))}
          {/* the nut it's eating */}
          <group ref={nut} position={[0, 0.06, -0.12]} visible={false}>
            <mesh scale={[1, 1.3, 1]}>
              <sphereGeometry args={[0.016, 10, 8]} />
              <meshStandardMaterial color="#9a6a32" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.012, 0]}>
              <sphereGeometry args={[0.018, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color="#5c4430" roughness={1} />
            </mesh>
          </group>
          {/* head */}
          <group ref={head} position={[0, 0.1, -0.1]}>
            <mesh scale={[0.04, 0.038, 0.045]} castShadow>
              <sphereGeometry args={[1, 14, 12]} />
              <meshStandardMaterial color={FUR} roughness={0.95} />
            </mesh>
            <mesh position={[0, -0.01, -0.035]} scale={[0.024, 0.022, 0.026]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color={BELLY} roughness={0.95} />
            </mesh>
            <mesh position={[0, -0.004, -0.06]}>
              <sphereGeometry args={[0.007, 8, 6]} />
              <meshStandardMaterial color="#1a1210" roughness={0.3} />
            </mesh>
            <group ref={eyes}>
              {[-1, 1].map((sx) => (
                <mesh key={sx} position={[0.025 * sx, 0.012, -0.024]}>
                  <sphereGeometry args={[0.0085, 10, 8]} />
                  <meshStandardMaterial color="#0e0a08" roughness={0.15} />
                </mesh>
              ))}
            </group>
            {[-1, 1].map((sx) => (
              <mesh key={sx} position={[0.02 * sx, 0.04, 0.006]} rotation={[0.2, 0, -0.25 * sx]}>
                <coneGeometry args={[0.011, 0.032, 6]} />
                <meshStandardMaterial color={FUR} roughness={0.95} />
              </mesh>
            ))}
          </group>
          {/* bushy tail */}
          <group ref={tail} position={[0, 0.05, 0.07]}>
            {TAIL.map(([x, y, z, r], i) => (
              <mesh key={i} position={[x, y, z]} castShadow>
                <sphereGeometry args={[r, 12, 10]} />
                <meshStandardMaterial color={i > 3 ? '#a86a3a' : FUR} roughness={1} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
      <Snooze amount={() => (s.mode === 'sleep' && s.clock >= s.wakeUntil ? s.curl : 0)} position={[0, 0.2, 0]} size={0.8} />
    </group>
  )
}

export function Squirrels() {
  return (
    <group>
      <Acorns />
      {[0, 1, 2].map((i) => (
        <Squirrel key={i} index={i} />
      ))}
    </group>
  )
}
