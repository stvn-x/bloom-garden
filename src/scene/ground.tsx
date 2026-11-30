import { useMemo } from 'react'
import * as THREE from 'three'

// OWNER: Person A. Terrain.
// Procedural tiled grass texture (no asset download -> can never fail to load).
// Phase 2: swap for a Poly Haven grass texture set.

const POND: [number, number, number] = [-2, 0, 4]

function makeGrassTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#6f9a3c'
  ctx.fillRect(0, 0, size, size)

  // Soft mottled patches
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const r = 8 + Math.random() * 26
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const light = Math.random() > 0.5
    g.addColorStop(0, light ? 'rgba(150,190,80,0.35)' : 'rgba(40,80,30,0.3)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    // draw wrapped so the texture tiles seamlessly
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.save()
        ctx.translate(ox, oy)
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
        ctx.restore()
      }
    }
  }

  // Fine blade strokes
  for (let i = 0; i < 2500; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const len = 3 + Math.random() * 5
    ctx.strokeStyle = `hsla(${80 + Math.random() * 30}, 55%, ${28 + Math.random() * 28}%, 0.55)`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y - len)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(96, 96)
  tex.anisotropy = 8
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// The world is a small planet: flat inside FLAT_RADIUS (everything is placed there), then it
// curves away like the Earth so the horizon dips and the garden reads as rounded.
const SIZE = 260
const FLAT_RADIUS = 14
const PLANET_RADIUS = 50

function makeCurvedGround() {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, 220, 220)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const d = Math.hypot(pos.getX(i), pos.getZ(i))
    const over = Math.max(0, d - FLAT_RADIUS)
    pos.setY(i, -(over * over) / (2 * PLANET_RADIUS))
  }
  geo.computeVertexNormals()
  return geo
}

export function Ground() {
  const map = useMemo(makeGrassTexture, [])
  const geometry = useMemo(makeCurvedGround, [])

  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial map={map} roughness={1} metalness={0} />
      </mesh>

      {/* Pond bank: muddy ring + dark bed under the water plane (Person B's water sits above) */}
      <mesh position={[POND[0], 0.004, POND[2]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[3.5, 48]} />
        <meshStandardMaterial color="#5b4a32" roughness={1} />
      </mesh>
      <mesh position={[POND[0], 0.008, POND[2]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[3, 48]} />
        <meshStandardMaterial color="#2c3b2a" roughness={0.9} />
      </mesh>
    </group>
  )
}
