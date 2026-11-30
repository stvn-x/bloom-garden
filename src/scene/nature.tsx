import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { skyState } from './sky-state'

// OWNER: Person C (ambient life). Small shared helpers for the living things:
// seeded random, the curved ground height, a day/night factor and the sleepy "z z z".

export function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Person A's ground is a small planet: flat inside r=14, then curves down (see ground.tsx).
export function groundY(x: number, z: number) {
  const over = Math.max(0, Math.hypot(x, z) - 14)
  return -(over * over) / 100
}

export const smoothstep = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** 0 while the sun is up, 1 once it is properly below the horizon. */
export function nightAmount() {
  return 1 - smoothstep(-6, 0, skyState.elev)
}

/** Sun elevation in degrees (for animals that wake at dusk, like the owl). */
export function sunElevation() {
  return skyState.elev
}

/** Frame-rate independent turn toward an angle, the short way round. */
export function dampAngle(current: number, target: number, lambda: number, dt: number) {
  const d = Math.atan2(Math.sin(target - current), Math.cos(target - current))
  return current + d * (1 - Math.exp(-lambda * dt))
}

/** Flower heads butterflies can land on (filled in by foliage.tsx). */
export const flowerSpots: THREE.Vector3[] = []

let zTexture: THREE.Texture | null = null
function getZTexture() {
  if (zTexture) return zTexture
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  ctx.font = 'bold 50px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 7
  ctx.strokeStyle = '#34407a'
  ctx.strokeText('z', 32, 34)
  ctx.fillStyle = '#ffffff'
  ctx.fillText('z', 32, 34)
  zTexture = new THREE.CanvasTexture(c)
  zTexture.colorSpace = THREE.SRGBColorSpace
  return zTexture
}

/** Little "z z z" floating up from a sleeping animal. `amount()` returns 0..1. */
export function Snooze({
  amount,
  position = [0, 0, 0],
  size = 1,
}: {
  amount: () => number
  position?: [number, number, number]
  size?: number
}) {
  const group = useRef<THREE.Group>(null!)
  const sprites = useRef<THREE.Sprite[]>([])
  const mats = useMemo(
    () =>
      [0, 1, 2].map(
        () => new THREE.SpriteMaterial({ map: getZTexture(), transparent: true, depthWrite: false, opacity: 0 }),
      ),
    [],
  )

  useFrame(({ clock }) => {
    const a = amount()
    group.current.visible = a > 0.02
    if (!group.current.visible) return
    const t = clock.elapsedTime
    sprites.current.forEach((s, i) => {
      const k = (t * 0.4 + i / 3) % 1
      s.position.set((k * 0.12 + Math.sin(k * 6) * 0.025) * size, k * 0.32 * size, 0)
      s.scale.setScalar((0.05 + k * 0.07) * size)
      mats[i].opacity = a * Math.sin(k * Math.PI)
    })
  })

  return (
    <group ref={group} position={position}>
      {mats.map((m, i) => (
        <sprite
          key={i}
          material={m}
          ref={(el) => {
            if (el) sprites.current[i] = el
          }}
        />
      ))}
    </group>
  )
}
