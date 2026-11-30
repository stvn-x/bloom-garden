import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { dampAngle, flowerSpots, groundY, nightAmount } from './nature'
import { Birds } from './birds'
import { Squirrels } from './squirrels'

// OWNER: Person C (ambient life). Realistic butterflies (real species, painted wing textures)
// with a natural fluttery flight. They land on flowers and slowly open/close their wings,
// and they're out in every time-of-day mode: by night they rest on a flower, wings folded.
// Tap one and it flutters away from the camera.
//
// Butterflies() also mounts the birds, owl and squirrels so the frozen scene.tsx needn't change.

// ---------- wing textures (right wing pair; root on the left, forewing on top) ----------

type Species = { name: string; size: number; tail?: boolean; paint: (ctx: CanvasRenderingContext2D, fore: Path2D, hind: Path2D) => void }

const P = (x: number, y: number) => ({ x, y })
function bez(p0: { x: number; y: number }, p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }, t: number) {
  const u = 1 - t
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  }
}
// forewing outer margin and hindwing margin, used to place border dots
const FORE_EDGE = [P(236, 22), P(250, 60), P(225, 110), P(190, 128)] as const
const HIND_EDGE = [P(190, 170), P(200, 215), P(150, 248), P(95, 240)] as const

function wingPaths(tail: boolean) {
  const fore = new Path2D()
  fore.moveTo(6, 122)
  fore.bezierCurveTo(60, 60, 150, 10, 236, 22)
  fore.bezierCurveTo(250, 60, 225, 110, 190, 128)
  fore.bezierCurveTo(130, 140, 60, 135, 6, 128)
  fore.closePath()
  const hind = new Path2D()
  hind.moveTo(6, 132)
  hind.bezierCurveTo(80, 125, 170, 140, 190, 170)
  hind.bezierCurveTo(200, 215, 150, 248, 95, 240)
  if (tail) {
    hind.lineTo(104, 252)
    hind.lineTo(96, 255)
    hind.lineTo(84, 238)
  }
  hind.bezierCurveTo(50, 232, 20, 180, 6, 136)
  hind.closePath()
  return { fore, hind }
}

function veins(ctx: CanvasRenderingContext2D, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  const fore = [P(236, 26), P(232, 55), P(225, 85), P(205, 112), P(150, 132)]
  const hind = [P(190, 175), P(185, 210), P(160, 238), P(120, 242), P(70, 225)]
  for (const end of [...fore, ...hind]) {
    ctx.beginPath()
    ctx.moveTo(14, 130)
    ctx.quadraticCurveTo((14 + end.x) / 2, (130 + end.y) / 2 - 8, end.x, end.y)
    ctx.stroke()
  }
}

function edgeDots(ctx: CanvasRenderingContext2D, edge: readonly { x: number; y: number }[], n: number, r: number, color: string, inset: number) {
  ctx.fillStyle = color
  for (let i = 1; i < n; i++) {
    const p = bez(edge[0], edge[1], edge[2], edge[3], i / n)
    const dx = 100 - p.x
    const dy = 128 - p.y
    const d = Math.hypot(dx, dy)
    ctx.beginPath()
    ctx.arc(p.x + (dx / d) * inset, p.y + (dy / d) * inset, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function fillWings(ctx: CanvasRenderingContext2D, fore: Path2D, hind: Path2D, paint: () => void) {
  ctx.save()
  ctx.clip(fore)
  paint()
  ctx.restore()
  ctx.save()
  ctx.clip(hind)
  paint()
  ctx.restore()
}

function border(ctx: CanvasRenderingContext2D, path: Path2D, color: string, width: number) {
  ctx.save()
  ctx.clip(path)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke(path)
  ctx.restore()
}

const SPECIES: Species[] = [
  {
    name: 'monarch',
    size: 1,
    paint(ctx, fore, hind) {
      fillWings(ctx, fore, hind, () => {
        const g = ctx.createRadialGradient(90, 128, 10, 90, 128, 170)
        g.addColorStop(0, '#f29a35')
        g.addColorStop(1, '#d9620f')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 256, 256)
        veins(ctx, '#1a1208', 3.5)
      })
      border(ctx, fore, '#14100c', 24)
      border(ctx, hind, '#14100c', 22)
      edgeDots(ctx, FORE_EDGE, 9, 2.6, '#fff8ea', 5)
      edgeDots(ctx, HIND_EDGE, 10, 2.4, '#fff8ea', 5)
      ctx.fillStyle = '#ffd9a6'
      for (const [x, y] of [[205, 45], [214, 58], [196, 60], [222, 72]]) ctx.fillRect(x, y, 5, 4)
    },
  },
  {
    name: 'morpho',
    size: 1.15,
    paint(ctx, fore, hind) {
      fillWings(ctx, fore, hind, () => {
        ctx.fillStyle = '#0b2a6e'
        ctx.fillRect(0, 0, 256, 256)
        const g = ctx.createRadialGradient(95, 128, 5, 95, 128, 150)
        g.addColorStop(0, '#7fd3ff')
        g.addColorStop(0.55, '#2b8cf0')
        g.addColorStop(1, 'rgba(20,70,190,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 256, 256)
      })
      border(ctx, fore, '#1b140e', 34)
      border(ctx, hind, '#1b140e', 26)
      edgeDots(ctx, FORE_EDGE, 6, 3, '#e9eef7', 9)
      edgeDots(ctx, HIND_EDGE, 6, 2.5, '#e9eef7', 8)
    },
  },
  {
    name: 'swallowtail',
    size: 1.1,
    tail: true,
    paint(ctx, fore, hind) {
      fillWings(ctx, fore, hind, () => {
        ctx.fillStyle = '#f2d34a'
        ctx.fillRect(0, 0, 256, 256)
        ctx.strokeStyle = '#17120c'
        ctx.lineCap = 'round'
        for (const [x0, w] of [[40, 12], [78, 9], [112, 12], [150, 8], [185, 10]]) {
          ctx.lineWidth = w
          ctx.beginPath()
          ctx.moveTo(x0, 30)
          ctx.lineTo(x0 - 18, 140)
          ctx.stroke()
        }
        veins(ctx, '#17120c', 2)
      })
      border(ctx, fore, '#17120c', 30)
      border(ctx, hind, '#17120c', 40)
      edgeDots(ctx, FORE_EDGE, 7, 3, '#f5dd6a', 7)
      edgeDots(ctx, HIND_EDGE, 6, 4.5, '#5aa7e8', 13)
      ctx.fillStyle = '#e8702a'
      ctx.beginPath()
      ctx.arc(110, 228, 6, 0, Math.PI * 2)
      ctx.fill()
    },
  },
  {
    name: 'cabbage white',
    size: 0.75,
    paint(ctx, fore, hind) {
      fillWings(ctx, fore, hind, () => {
        ctx.fillStyle = '#f4f2e8'
        ctx.fillRect(0, 0, 256, 256)
        const tip = ctx.createRadialGradient(240, 22, 0, 240, 22, 60)
        tip.addColorStop(0, '#3b3b3b')
        tip.addColorStop(1, 'rgba(59,59,59,0)')
        ctx.fillStyle = tip
        ctx.fillRect(0, 0, 256, 256)
        const root = ctx.createRadialGradient(6, 130, 0, 6, 130, 60)
        root.addColorStop(0, 'rgba(120,120,110,0.6)')
        root.addColorStop(1, 'rgba(120,120,110,0)')
        ctx.fillStyle = root
        ctx.fillRect(0, 0, 256, 256)
        ctx.fillStyle = '#2a2a2a'
        ctx.beginPath()
        ctx.arc(170, 82, 8, 0, Math.PI * 2)
        ctx.fill()
      })
    },
  },
  {
    name: 'red admiral',
    size: 0.9,
    paint(ctx, fore, hind) {
      fillWings(ctx, fore, hind, () => {
        ctx.fillStyle = '#1c1511'
        ctx.fillRect(0, 0, 256, 256)
      })
      ctx.save()
      ctx.clip(fore)
      ctx.strokeStyle = '#e1471b'
      ctx.lineWidth = 22
      ctx.beginPath()
      ctx.moveTo(120, 18)
      ctx.quadraticCurveTo(175, 70, 150, 132)
      ctx.stroke()
      ctx.restore()
      ctx.save()
      ctx.clip(hind)
      ctx.strokeStyle = '#e1471b'
      ctx.lineWidth = 30
      ctx.stroke(hind)
      ctx.strokeStyle = '#1c1511'
      ctx.lineWidth = 8
      ctx.stroke(hind)
      ctx.restore()
      ctx.fillStyle = '#f4f1ea'
      for (const [x, y, r] of [[212, 36, 6], [226, 52, 4], [200, 58, 5], [232, 70, 3.5]]) {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    },
  },
  {
    name: 'painted lady',
    size: 0.85,
    paint(ctx, fore, hind) {
      fillWings(ctx, fore, hind, () => {
        const g = ctx.createRadialGradient(80, 128, 10, 80, 128, 170)
        g.addColorStop(0, '#f6a45c')
        g.addColorStop(1, '#e07a35')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 256, 256)
        ctx.fillStyle = '#1d1510'
        for (const [x, y, rx, ry, a] of [[170, 50, 40, 26, 0.5], [130, 95, 18, 26, -0.3], [205, 100, 14, 10, 0]]) {
          ctx.beginPath()
          ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2)
          ctx.fill()
        }
        for (let i = 0; i < 5; i++) {
          const p = bez(HIND_EDGE[0], HIND_EDGE[1], HIND_EDGE[2], HIND_EDGE[3], (i + 0.7) / 6)
          ctx.beginPath()
          ctx.arc(p.x - 14, p.y - 10, 5, 0, Math.PI * 2)
          ctx.fill()
        }
      })
      border(ctx, fore, '#1d1510', 14)
      border(ctx, hind, '#1d1510', 10)
      edgeDots(ctx, FORE_EDGE, 6, 4, '#fbf4ea', 11)
    },
  },
]

function makeWingTexture(s: Species) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const { fore, hind } = wingPaths(!!s.tail)
  s.paint(ctx, fore, hind)
  // furry dark wing root
  for (const path of [fore, hind]) {
    ctx.save()
    ctx.clip(path)
    const g = ctx.createRadialGradient(6, 130, 0, 6, 130, 38)
    g.addColorStop(0, 'rgba(40,28,20,0.85)')
    g.addColorStop(1, 'rgba(40,28,20,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
    ctx.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

let shared: ReturnType<typeof buildShared> | null = null
function buildShared() {
  const wing = new THREE.PlaneGeometry(1, 1)
  wing.translate(0.5, 0, 0)
  wing.rotateX(-Math.PI / 2) // flat, root at x=0, forewing toward -z (forward)
  const body = new THREE.CapsuleGeometry(0.011, 0.07, 4, 8)
  body.rotateX(Math.PI / 2)
  const head = new THREE.SphereGeometry(0.013, 10, 8)
  const eye = new THREE.SphereGeometry(0.006, 6, 5)
  const antenna = new THREE.CylinderGeometry(0.0015, 0.0015, 0.07, 3)
  antenna.translate(0, 0.035, 0)
  const club = new THREE.SphereGeometry(0.004, 6, 4)
  const hit = new THREE.SphereGeometry(0.16, 8, 6)
  const mats = SPECIES.map(
    (s) =>
      new THREE.MeshStandardMaterial({
        map: makeWingTexture(s),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.65,
      }),
  )
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#2a211b', roughness: 0.9 })
  return { wing, body, head, eye, antenna, club, hit, mats, bodyMat }
}
function getShared() {
  return (shared ??= buildShared())
}

// ---------- behaviour ----------

const WING = 0.2 // wing length
const HOMES: [number, number][] = [
  [2.5, -4.5],
  [-5.5, 0.5],
  [5.5, 3.5],
  [-2, -6.5],
  [7, -3],
  [-6.5, 5.5],
  [1, 8],
  [-9, -1.5],
  [10, 0],
]

function pickLanding(near: THREE.Vector3, out: THREE.Vector3) {
  if (flowerSpots.length) {
    let best: THREE.Vector3 | null = null
    let bestD = Infinity
    for (let k = 0; k < 12; k++) {
      const f = flowerSpots[Math.floor(Math.random() * flowerSpots.length)]
      const d = f.distanceToSquared(near)
      if (d < bestD) {
        bestD = d
        best = f
      }
    }
    if (best && bestD < 64) return out.copy(best)
  }
  const x = near.x + (Math.random() - 0.5) * 3
  const z = near.z + (Math.random() - 0.5) * 3
  return out.set(x, groundY(x, z) + 0.15, z)
}

type Mode = 'fly' | 'land' | 'rest' | 'flee'

function Butterfly({ index }: { index: number }) {
  const species = SPECIES[index % SPECIES.length]
  const mat = getShared().mats[index % SPECIES.length]
  const g = getShared()
  const [hx, hz] = HOMES[index % HOMES.length]
  const camera = useThree((s) => s.camera)

  const root = useRef<THREE.Group>(null!)
  const right = useRef<THREE.Group>(null!)
  const left = useRef<THREE.Group>(null!)

  const s = useMemo(
    () => ({
      mode: 'fly' as Mode,
      pos: new THREE.Vector3(hx, groundY(hx, hz) + 0.8, hz),
      vel: new THREE.Vector3(),
      target: new THREE.Vector3(hx, 0.8, hz),
      spot: new THREE.Vector3(),
      jitterIn: 0,
      timer: 4 + Math.random() * 8,
      glide: 0,
      flap: Math.random() * 10,
      yaw: Math.random() * Math.PI * 2,
      restYaw: 0,
      phase: Math.random() * 100,
    }),
    [hx, hz],
  )

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = clock.elapsedTime
    const night = nightAmount()
    let wingAngle = 0.4

    if (s.mode === 'fly' || s.mode === 'flee') {
      s.timer -= dt
      if (s.mode === 'flee' && s.timer <= 0) {
        s.mode = 'fly'
        s.timer = 3 + Math.random() * 5
      }
      if (s.mode === 'fly') {
        // wander around home in lazy loops, with little random jinks
        s.jitterIn -= dt
        if (s.jitterIn <= 0) {
          s.jitterIn = 0.25 + Math.random() * 0.5
          s.target.set(
            hx + Math.sin(t * 0.3 + s.phase) * 3 + (Math.random() - 0.5) * 1.5,
            0.45 + Math.random() * 1.2,
            hz + Math.cos(t * 0.23 + s.phase) * 3 + (Math.random() - 0.5) * 1.5,
          )
          s.target.y += groundY(s.target.x, s.target.z)
          if (Math.random() < 0.15) s.glide = 0.25 + Math.random() * 0.35
        }
        const desired = s.target.clone().sub(s.pos).clampLength(0, 1.1)
        s.vel.lerp(desired, 1 - Math.exp(-2.2 * dt))
        // time to rest on a flower (always at night)
        if (s.timer <= 0 || night > 0.5) {
          pickLanding(s.pos, s.spot)
          s.mode = 'land'
        }
      } else {
        s.vel.multiplyScalar(1 - 0.6 * dt)
      }
      s.pos.addScaledVector(s.vel, dt)
      const floor = groundY(s.pos.x, s.pos.z) + 0.2
      if (s.pos.y < floor) s.pos.y = floor
      s.pos.x = THREE.MathUtils.clamp(s.pos.x, -16, 16)
      s.pos.z = THREE.MathUtils.clamp(s.pos.z, -16, 16)

      s.glide -= dt
      const rate = s.mode === 'flee' ? 32 : 19
      if (s.glide > 0 && s.mode === 'fly') {
        wingAngle = 0.12 + Math.sin(t * 3) * 0.05
      } else {
        s.flap += dt * rate
        const sn = Math.sin(s.flap)
        wingAngle = 0.45 + sn * 0.85
        // each down-stroke lifts the body a touch: the typical bobbing butterfly flight
        s.pos.y += -Math.cos(s.flap) * 0.012
      }
    } else if (s.mode === 'land') {
      const to = s.spot.clone().sub(s.pos)
      const d = to.length()
      s.vel.lerp(to.clampLength(0, Math.max(0.25, Math.min(1, d * 1.5))), 1 - Math.exp(-4 * dt))
      s.pos.addScaledVector(s.vel, dt)
      s.flap += dt * 17
      wingAngle = 0.45 + Math.sin(s.flap) * 0.8
      if (d < 0.04) {
        s.pos.copy(s.spot)
        s.vel.set(0, 0, 0)
        s.mode = 'rest'
        s.timer = 3 + Math.random() * 6
        s.restYaw = Math.random() * Math.PI * 2
      }
    } else if (s.mode === 'rest') {
      s.timer -= dt
      // slow open/close basking; folded upright and still while sleeping at night
      const bask = Math.sin(t * 1.2 + s.phase) * 0.5 + 0.5
      wingAngle = THREE.MathUtils.lerp(0.3 + (1 - bask) * 1.0, 1.42, night)
      if (s.timer <= 0 && night < 0.5) {
        s.mode = 'fly'
        s.timer = 6 + Math.random() * 9
        s.vel.set((Math.random() - 0.5) * 0.6, 0.7, (Math.random() - 0.5) * 0.6)
      }
    }

    root.current.position.copy(s.pos)
    if (s.mode === 'rest') {
      s.yaw = dampAngle(s.yaw, s.restYaw, 3, dt)
      root.current.rotation.set(0, s.yaw, 0)
    } else {
      if (s.vel.x * s.vel.x + s.vel.z * s.vel.z > 0.002) s.yaw = dampAngle(s.yaw, Math.atan2(-s.vel.x, -s.vel.z), 5, dt)
      root.current.rotation.set(-0.25 - s.vel.y * 0.2, s.yaw, 0, 'YXZ')
    }
    right.current.rotation.z = wingAngle
    left.current.rotation.z = -wingAngle
  })

  useEffect(() => () => void (document.body.style.cursor = 'auto'), [])

  const onTap = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const away = s.pos.clone().sub(camera.position)
    away.y = 0
    if (away.lengthSq() < 1e-4) away.set(Math.random() - 0.5, 0, Math.random() - 0.5)
    away.normalize()
    s.vel.copy(away).multiplyScalar(3.2)
    s.vel.y = 1.8
    s.mode = 'flee'
    s.timer = 1.6
  }

  return (
    <group ref={root} scale={species.size}>
      <mesh
        geometry={g.hit}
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
      <group ref={right}>
        <mesh geometry={g.wing} material={mat} scale={WING} castShadow />
      </group>
      <group ref={left}>
        <mesh geometry={g.wing} material={mat} scale={[-WING, WING, WING]} castShadow />
      </group>
      <mesh geometry={g.body} material={g.bodyMat} position={[0, -0.004, 0.005]} />
      <mesh geometry={g.head} material={g.bodyMat} position={[0, 0, -0.048]} />
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <mesh geometry={g.eye} material={g.bodyMat} position={[0.008 * sx, 0.004, -0.054]} />
          <group position={[0.005 * sx, 0.008, -0.055]} rotation={[-1.0, 0, -0.35 * sx]}>
            <mesh geometry={g.antenna} material={g.bodyMat} />
            <mesh geometry={g.club} material={g.bodyMat} position={[0, 0.07, 0]} />
          </group>
        </group>
      ))}
    </group>
  )
}

export function Butterflies() {
  return (
    <group>
      {HOMES.map((_, i) => (
        <Butterfly key={i} index={i} />
      ))}
      <Birds />
      <Squirrels />
    </group>
  )
}
