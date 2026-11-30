import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BRIDGES, RIVER, distanceToRiver, riverSpot } from './river'

// OWNER: Person B. Water lilies on the river. The pad list is shared with the
// frogs, which land on pads and push them down.

export const PAD_Y = 0.062

export type Pad = {
  x: number
  z: number
  radius: number
  turn: number
  flower: string | null
  occupant: number | null // frog sitting on or heading for this pad
  dip: number // how far a landing has pushed it down (decays)
  dipAge: number
}

function seededRandom(seed: number) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

// Each bridge's footprint: long across the river, narrow along it.
export function clearOfBridge(x: number, z: number) {
  return BRIDGES.every((index) => {
    const bridge = RIVER[index]
    const dx = x - bridge.x
    const dz = z - bridge.z
    const across = Math.abs(dx * bridge.nx + dz * bridge.nz)
    const along = Math.abs(dx * bridge.nz - dz * bridge.nx)
    return across > 2.9 || along > 1.15
  })
}

function makePads(): Pad[] {
  const rand = seededRandom(20261130)
  // Only the stretch near the middle of the garden.
  const indices = RIVER.flatMap((p, i) => (Math.hypot(p.x, p.z) < 12.5 ? [i] : []))
  const pads: Pad[] = []
  for (let tries = 0; tries < 3000 && pads.length < 26; tries++) {
    const index = indices[Math.floor(rand() * indices.length)]
    const radius = 0.26 + rand() * 0.16
    const [x, z] = riverSpot(index, rand() * 1.6 - 0.8)
    if (distanceToRiver(x, z) > -(radius + 0.08) || !clearOfBridge(x, z)) continue
    if (pads.some((p) => Math.hypot(x - p.x, z - p.z) < radius + p.radius + 0.12)) continue
    const flower = pads.length % 3 === 0 ? (pads.length % 2 ? '#fdf6f8' : '#f48fb1') : null
    pads.push({ x, z, radius, turn: rand() * Math.PI * 2, flower, occupant: null, dip: 0, dipAge: 0 })
  }
  return pads
}

export const PADS = makePads()

// Round leaf with the characteristic wedge cut out.
const padGeo = new THREE.CircleGeometry(1, 32, 0.22, Math.PI * 2 - 0.44).rotateX(-Math.PI / 2)

function makePadTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  g.addColorStop(0, '#7cb342')
  g.addColorStop(0.75, '#3f8f3a')
  g.addColorStop(1, '#2e6b2c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = 'rgba(190,220,130,0.55)'
  ctx.lineWidth = 1.2
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(64, 64)
    ctx.quadraticCurveTo(64 + Math.cos(a + 0.15) * 32, 64 + Math.sin(a + 0.15) * 32, 64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// Pointed, cupped petal growing along +Z from the origin.
function makePetalGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 4, 6)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const across = pos.getX(i) // -0.5..0.5
    const along = pos.getY(i) + 0.5 // 0..1
    const width = Math.sin(Math.PI * Math.min(0.95, along * 0.85 + 0.08))
    pos.setXYZ(i, across * width * 0.42, along * along * 0.28 + across * across * 0.25, along)
  }
  geo.computeVertexNormals()
  return geo
}
const petalGeo = makePetalGeometry()

// [petal count, length, lift angle]
const LAYERS: [number, number, number][] = [
  [10, 0.2, 0.12],
  [8, 0.17, 0.55],
  [6, 0.13, 1.0],
]

function Flower({ color }: { color: string }) {
  return (
    <group position={[0, 0.015, 0]}>
      {LAYERS.flatMap(([count, length, lift], layer) =>
        Array.from({ length: count }, (_, i) => (
          <group key={`${layer}-${i}`} rotation={[0, (i / count) * Math.PI * 2 + layer * 0.3, 0]}>
            <mesh geometry={petalGeo} rotation={[-lift, 0, 0]} scale={length} castShadow dispose={null}>
              <meshStandardMaterial color={color} roughness={0.55} side={THREE.DoubleSide} />
            </mesh>
          </group>
        )),
      )}
      <mesh position={[0, 0.04, 0]} scale={[1, 0.7, 1]}>
        <sphereGeometry args={[0.04, 10, 8]} />
        <meshStandardMaterial color="#ffca28" roughness={0.7} />
      </mesh>
    </group>
  )
}

// Current height of a pad, including bobbing and the dip from a landing.
export function padHeight(pad: Pad, time: number) {
  const bob = Math.sin(time * 1.4 + pad.turn) * 0.004
  return PAD_Y + bob - pad.dip * Math.exp(-pad.dipAge * 3.5) * Math.cos(pad.dipAge * 14)
}

export function Lilies() {
  const texture = useMemo(makePadTexture, [])
  const groups = useRef<(THREE.Group | null)[]>([])

  useFrame(({ clock }, delta) => {
    PADS.forEach((pad, i) => {
      pad.dipAge += Math.min(delta, 1 / 30)
      const group = groups.current[i]
      if (!group) return
      group.position.y = padHeight(pad, clock.elapsedTime)
      group.rotation.y = pad.turn + Math.sin(clock.elapsedTime * 0.35 + i) * 0.08
    })
  })

  return (
    <group>
      {PADS.map((pad, i) => (
        <group key={i} ref={(g) => (groups.current[i] = g)} position={[pad.x, PAD_Y, pad.z]}>
          <mesh geometry={padGeo} scale={pad.radius} receiveShadow dispose={null}>
            <meshStandardMaterial map={texture} roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
          {pad.flower && (
            // Set toward the rim so there's still room for a frog.
            <group position={[-pad.radius * 0.6, 0, 0]}>
              <Flower color={pad.flower} />
            </group>
          )}
        </group>
      ))}
    </group>
  )
}
