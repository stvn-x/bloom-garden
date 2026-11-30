import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BENCHES, BIRD_FOUNTAINS, BOWL } from './furniture'

// Wooden benches for visitors and small drinking fountains for the birds.

function woodTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#9a6a3a'
  ctx.fillRect(0, 0, 256, 64)
  for (let i = 0; i < 150; i++) {
    const y = Math.random() * 64
    ctx.strokeStyle = ['#6b4522', '#b9884f', '#7f5530'][i % 3]
    ctx.globalAlpha = 0.35 + Math.random() * 0.55
    ctx.lineWidth = 0.5 + Math.random() * 1.6
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(85, y + (Math.random() - 0.5) * 6, 170, y + (Math.random() - 0.5) * 6, 256, y)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

// A park bench about 1.5 m wide; it faces +Z.
function Bench({ wood, iron }: { wood: THREE.Material; iron: THREE.Material }) {
  const slat = (key: string, y: number, z: number, tilt = 0, depth = 0.085) => (
    <mesh key={key} position={[0, y, z]} rotation={[tilt, 0, 0]} material={wood} castShadow receiveShadow>
      <boxGeometry args={[1.5, 0.032, depth]} />
    </mesh>
  )
  const bar = (position: [number, number, number], size: [number, number, number], tilt = 0, material = iron) => (
    <mesh position={position} rotation={[tilt, 0, 0]} material={material} castShadow>
      <boxGeometry args={size} />
    </mesh>
  )
  return (
    <group>
      {[-0.17, -0.07, 0.03, 0.13, 0.23].map((z) => slat(`seat${z}`, 0.45, z))}
      {/* backrest: upright slats, leaning back a little */}
      {[0.62, 0.74, 0.86].map((y) => slat(`back${y}`, y, -0.235 - (y - 0.62) * 0.22, Math.PI / 2 - 0.22, 0.09))}
      {[-0.68, 0.68].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {bar([0, 0.32, 0.22], [0.05, 0.64, 0.05])}
          {bar([0, 0.23, -0.21], [0.05, 0.46, 0.05])}
          {bar([0, 0.67, -0.26], [0.05, 0.48, 0.045], -0.22)}
          {bar([0, 0.41, 0], [0.05, 0.05, 0.46])}
          {bar([0, 0.655, 0.0], [0.075, 0.035, 0.5], 0, wood)}
        </group>
      ))}
    </group>
  )
}

// Turned stone pedestal and a shallow bowl with a wide rim to stand on.
const profile = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 36)
const pedestal = profile([[0.001, 0], [0.22, 0], [0.22, 0.06], [0.13, 0.1], [0.07, 0.18], [0.1, 0.34], [0.06, 0.52], [0.065, 0.62], [0.12, 0.67]])
const bowl = profile([[0.06, 0.65], [0.2, 0.68], [0.31, 0.73], [0.35, 0.765], [0.345, BOWL.rimY], [0.28, BOWL.rimY], [0.25, 0.745], [0.14, 0.715], [0.001, 0.705]])

const DROPS = 70
const SPOUT_Y = 0.865

// A gentle bubbling spout, so the water is always fresh.
function Trickle() {
  const attribute = useRef<THREE.BufferAttribute>(null)
  const sim = useMemo(() => {
    const positions = new Float32Array(DROPS * 3)
    const velocities = new Float32Array(DROPS * 3)
    for (let i = 0; i < DROPS; i++) positions[i * 3 + 1] = -5 - Math.random() * 3 // staggered start
    return { positions, velocities }
  }, [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30)
    const { positions, velocities } = sim
    for (let i = 0; i < DROPS; i++) {
      const x = i * 3
      if (positions[x + 1] < BOWL.waterY) {
        if (positions[x + 1] < -4) {
          positions[x + 1] += dt * 4
          if (positions[x + 1] < -4) continue
        }
        const a = Math.random() * Math.PI * 2
        const out = 0.08 + Math.random() * 0.1
        positions[x] = 0
        positions[x + 1] = SPOUT_Y
        positions[x + 2] = 0
        velocities[x] = Math.cos(a) * out
        velocities[x + 1] = 0.3 + Math.random() * 0.25
        velocities[x + 2] = Math.sin(a) * out
      }
      velocities[x + 1] -= 2.4 * dt
      for (let k = 0; k < 3; k++) positions[x + k] += velocities[x + k] * dt
    }
    if (attribute.current) attribute.current.needsUpdate = true
  })

  return (
    <points frustumCulled={false} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute ref={attribute} attach="attributes-position" array={sim.positions} count={DROPS} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#dff3ff" size={0.016} transparent opacity={0.9} depthWrite={false} />
    </points>
  )
}

function BirdFountain({ stone }: { stone: THREE.Material }) {
  const rings = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    rings.current.forEach((ring, i) => {
      if (!ring) return
      const p = (clock.elapsedTime * 0.6 + i / 3) % 1
      ring.scale.setScalar(0.04 + p * 0.22)
      ;(ring.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - p)
    })
  })
  return (
    <group>
      <mesh geometry={pedestal} material={stone} castShadow receiveShadow />
      <mesh geometry={bowl} material={stone} castShadow receiveShadow />
      <mesh position={[0, BOWL.waterY, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.278, 36]} />
        <meshStandardMaterial color="#4f9fc0" roughness={0.08} metalness={0.25} transparent opacity={0.88} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => (rings.current[i] = m)} position={[0, BOWL.waterY + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[0.9, 1, 32]} />
          <meshBasicMaterial color="#eaf8ff" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={[0, 0.79, 0]} material={stone} castShadow>
        <cylinderGeometry args={[0.018, 0.035, 0.15, 12]} />
      </mesh>
      <Trickle />
    </group>
  )
}

export function GardenFurniture() {
  const { wood, iron, stone } = useMemo(
    () => ({
      wood: new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.75 }),
      iron: new THREE.MeshStandardMaterial({ color: '#2a2f2c', metalness: 0.65, roughness: 0.45 }),
      stone: new THREE.MeshStandardMaterial({ color: '#c9c4b6', roughness: 0.85, side: THREE.DoubleSide }),
    }),
    [],
  )
  return (
    <group>
      {BENCHES.map(([x, z, fx, fz], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, Math.atan2(fx, fz), 0]}>
          <Bench wood={wood} iron={iron} />
        </group>
      ))}
      {BIRD_FOUNTAINS.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <BirdFountain stone={stone} />
        </group>
      ))}
    </group>
  )
}
