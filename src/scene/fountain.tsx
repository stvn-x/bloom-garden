import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { FOUNTAIN, useGarden } from '../state/store'

// OWNER: Person B. Fountain particle spray: one Points draw call, simulated on
// the CPU. Hover strengthens it, click makes it burst.

const COUNT = 700
const RATE = 220 // spawns per second at intensity 1
const GRAVITY = 9.8
const IDLE = 1
const HOVER = 1.6
const BURST = 2.6
const BURST_SECONDS = 1.5
const PARKED = -10

// Soft round droplet, drawn in code so nothing has to load.
function makeDropTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.8)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  return new THREE.CanvasTexture(canvas)
}

export function Fountain() {
  const texture = useMemo(makeDropTexture, [])
  const sim = useMemo(() => {
    const positions = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) positions[i * 3 + 1] = PARKED
    return { positions, velocities: new Float32Array(COUNT * 3), alive: new Uint8Array(COUNT) }
  }, [])
  const attribute = useRef<THREE.BufferAttribute>(null)
  const intensity = useRef(IDLE)
  const hovered = useRef(false)
  const burst = useRef(0)
  const pending = useRef(0) // fractional spawns carried between frames
  const cursor = useRef(0)

  const emit = (level: number) => {
    const { positions, velocities, alive } = sim
    for (let tries = 0; tries < COUNT; tries++) {
      const i = cursor.current
      cursor.current = (i + 1) % COUNT
      if (alive[i]) continue

      const angle = Math.random() * Math.PI * 2
      const spread = (0.35 + Math.random() * 0.75) * (1 + (level - 1) * 0.17)
      const lift = (3.2 + Math.random() * 0.8) * (1 + (level - 1) * 0.25)
      positions[i * 3] = FOUNTAIN.x + (Math.random() - 0.5) * 0.08
      positions[i * 3 + 1] = FOUNTAIN.spoutY
      positions[i * 3 + 2] = FOUNTAIN.z + (Math.random() - 0.5) * 0.08
      velocities[i * 3] = Math.cos(angle) * spread
      velocities[i * 3 + 1] = lift
      velocities[i * 3 + 2] = Math.sin(angle) * spread
      alive[i] = 1
      return
    }
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30)
    const { positions, velocities, alive } = sim

    burst.current = Math.max(0, burst.current - dt / BURST_SECONDS)
    const base = hovered.current ? HOVER : IDLE
    const target = base + (BURST - base) * burst.current
    intensity.current += (target - intensity.current) * (1 - Math.pow(0.92, dt * 60))

    pending.current += RATE * intensity.current * dt
    while (pending.current >= 1) {
      emit(intensity.current)
      pending.current -= 1
    }

    const drag = Math.pow(0.995, dt * 60)
    for (let i = 0; i < COUNT; i++) {
      if (!alive[i]) continue
      const x = i * 3
      velocities[x + 1] -= GRAVITY * dt
      for (let k = 0; k < 3; k++) {
        velocities[x + k] *= drag
        positions[x + k] += velocities[x + k] * dt
      }
      const y = positions[x + 1]
      const inBasin =
        Math.hypot(positions[x] - FOUNTAIN.x, positions[x + 2] - FOUNTAIN.z) <= FOUNTAIN.basinR
      if (velocities[x + 1] < 0 && (y < 0 || (inBasin && y <= FOUNTAIN.basinY))) {
        alive[i] = 0
        positions[x + 1] = PARKED
      }
    }
    if (attribute.current) attribute.current.needsUpdate = true
  })

  const setCursor = (value: string) => {
    if (!useGarden.getState().plantMode) document.body.style.cursor = value
  }

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.button === 0) burst.current = 1
  }

  return (
    <group>
      <points frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute
            ref={attribute}
            attach="attributes-position"
            array={sim.positions}
            count={COUNT}
            itemSize={3}
            usage={THREE.DynamicDrawUsage}
          />
        </bufferGeometry>
        <pointsMaterial
          map={texture}
          color="#d6eeff"
          size={0.09}
          sizeAttenuation
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </points>

      {/* Invisible hover/click target around the fountain */}
      <mesh
        position={[FOUNTAIN.x, 1.1, FOUNTAIN.z]}
        visible={false}
        userData={{ noOcclude: true }}
        onPointerOver={() => {
          hovered.current = true
          setCursor('pointer')
        }}
        onPointerOut={() => {
          hovered.current = false
          setCursor('')
        }}
        onPointerDown={onPointerDown}
      >
        <cylinderGeometry args={[1.8, 1.8, 2.2, 24]} />
        <meshBasicMaterial />
      </mesh>
    </group>
  )
}
