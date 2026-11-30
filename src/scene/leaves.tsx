import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { distanceToRiver } from './river'
import { crownPoint } from './trees'

// OWNER: Person C (ambient life). Candy-coloured petals, leaves and the odd little heart
// that let go from the oak crowns, tumble down on the breeze, settle on the grass for a
// moment, shrink away, and later drop from a tree again.

const FLOOR = 0.03
// Don't settle in the fountain basin or on the river — just respawn instead.
const NO_REST: [number, number, number][] = [
  [3, -1, 1.8],
]

function makePetalGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.13, 0.05, 0.11, 0.23, 0, 0.3)
  s.bezierCurveTo(-0.11, 0.23, -0.13, 0.05, 0, 0)
  const g = new THREE.ShapeGeometry(s, 8)
  g.translate(0, -0.15, 0)
  return g
}

function makeHeartGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, -0.12)
  s.bezierCurveTo(-0.05, -0.07, -0.16, -0.02, -0.16, 0.06)
  s.bezierCurveTo(-0.16, 0.13, -0.08, 0.16, 0, 0.09)
  s.bezierCurveTo(0.08, 0.16, 0.16, 0.13, 0.16, 0.06)
  s.bezierCurveTo(0.16, -0.02, 0.05, -0.07, 0, -0.12)
  return new THREE.ShapeGeometry(s, 10)
}

type Faller = {
  x: number
  y: number
  z: number
  speed: number
  swayAmp: number
  swayFreq: number
  phase: number
  rx: number
  ry: number
  rz: number
  sx: number
  sy: number
  sz: number
  size: number
  rest: number
  wait: number // hidden among the leaves until this runs out
  age: number // since letting go
}

const crown = new THREE.Vector3()

function respawn(f: Faller, delay: number) {
  crownPoint(crown)
  f.x = crown.x
  f.y = crown.y
  f.z = crown.z
  f.speed = 0.3 + Math.random() * 0.35
  f.swayAmp = 0.25 + Math.random() * 0.5
  f.swayFreq = 0.6 + Math.random() * 0.9
  f.phase = Math.random() * Math.PI * 2
  f.rx = Math.random() * Math.PI * 2
  f.ry = Math.random() * Math.PI * 2
  f.rz = Math.random() * Math.PI * 2
  f.sx = (Math.random() - 0.5) * 3
  f.sy = (Math.random() - 0.5) * 2
  f.sz = (Math.random() - 0.5) * 3
  f.rest = 0
  f.wait = delay
  f.age = 0
}

// Person A's ground is a small planet: flat inside r=14, then curves down (see ground.tsx).
function groundY(x: number, z: number) {
  const over = Math.max(0, Math.hypot(x, z) - 14)
  return -(over * over) / 100
}

function canRest(x: number, z: number) {
  for (const [cx, cz, r] of NO_REST) {
    if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return false
  }
  return distanceToRiver(x, z) > 0.1
}

function Fallers({
  geometry,
  count,
  colors,
  sizeRange,
}: {
  geometry: THREE.BufferGeometry
  count: number
  colors: string[]
  sizeRange: [number, number]
}) {
  const ref = useRef<THREE.InstancedMesh>(null!)

  const items = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const f = { size: sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]) } as Faller
        respawn(f, 0)
        // start with some already part of the way down, the rest still to drop
        if (Math.random() < 0.5) {
          f.y *= Math.random()
          f.age = 1
        } else f.wait = Math.random() * 8
        return f
      }),
    [count, sizeRange],
  )

  useLayoutEffect(() => {
    const c = new THREE.Color()
    items.forEach((_, i) => ref.current.setColorAt(i, c.set(colors[i % colors.length])))
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [items, colors])

  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }),
    [],
  )

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime
    const dt = Math.min(delta, 0.05)
    const { m, q, e, p, s } = tmp
    for (let i = 0; i < items.length; i++) {
      const f = items[i]
      let scale = f.size
      if (f.wait > 0) {
        f.wait -= dt
        ref.current.setMatrixAt(i, m.makeScale(0, 0, 0))
        continue
      }
      f.age += dt
      scale *= Math.min(1, f.age * 2) // ease in as it lets go
      if (f.rest > 0) {
        // lying flat on the grass, then shrink away and respawn up top
        f.rest -= dt
        if (f.rest < 0.6) scale *= Math.max(f.rest, 0) / 0.6
        if (f.rest <= 0) respawn(f, Math.random() * 6)
        e.set(-Math.PI / 2, 0, f.rz)
      } else {
        f.y -= f.speed * dt
        f.x += (0.22 + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp) * dt // breeze
        f.z += (-0.18 + Math.cos(t * f.swayFreq * 0.7 + f.phase) * f.swayAmp * 0.6) * dt
        f.rx += f.sx * dt
        f.ry += f.sy * dt
        f.rz += f.sz * dt
        const floor = groundY(f.x, f.z) + FLOOR
        if (f.y <= floor) {
          f.y = floor
          if (canRest(f.x, f.z)) {
            f.rest = 2 + Math.random() * 3
          } else {
            respawn(f, Math.random() * 6)
          }
        }
        e.set(f.rx, f.ry, f.rz)
      }
      q.setFromEuler(e)
      ref.current.setMatrixAt(i, m.compose(p.set(f.x, f.y, f.z), q, s.setScalar(scale)))
    }
    ref.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={ref} args={[geometry, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.6} emissive="#ffffff" emissiveIntensity={0.08} />
    </instancedMesh>
  )
}

const PETAL_COLORS = ['#ff9ecf', '#ffc2e0', '#ffb3c7', '#ffd84d', '#ff9f43', '#9be15d', '#c79bff', '#ffffff']
const HEART_COLORS = ['#ff5c8a', '#ff8fb1', '#ff3d6e', '#ffb6c9']
const PETAL_SIZE: [number, number] = [0.45, 0.8]
const HEART_SIZE: [number, number] = [0.45, 0.7]

export function Leaves() {
  const petal = useMemo(makePetalGeometry, [])
  const heart = useMemo(makeHeartGeometry, [])
  return (
    <group>
      <Fallers geometry={petal} count={170} colors={PETAL_COLORS} sizeRange={PETAL_SIZE} />
      <Fallers geometry={heart} count={18} colors={HEART_COLORS} sizeRange={HEART_SIZE} />
    </group>
  )
}
