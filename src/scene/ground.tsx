import { useMemo } from 'react'
import * as THREE from 'three'
import { riverGeometry } from './river'
import { groundHeight } from './terrain'

// OWNER: Person A. Terrain.
// Procedural tiled grass texture (no asset download -> can never fail to load).
// Phase 2: swap for a Poly Haven grass texture set.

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

const SIZE = 260

function makeCurvedGround() {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, 220, 220)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)))
  }
  geo.computeVertexNormals()
  return geo
}

export function Ground() {
  const map = useMemo(makeGrassTexture, [])
  const geometry = useMemo(makeCurvedGround, [])
  const bank = useMemo(() => riverGeometry(0.55), [])
  const bed = useMemo(() => riverGeometry(0), [])

  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial map={map} roughness={1} metalness={0} />
      </mesh>

      {/* River bank: muddy strip + dark bed under the water surface */}
      <mesh geometry={bank} position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial color="#5b4a32" roughness={1} />
      </mesh>
      <mesh geometry={bed} position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial color="#2c3b2a" roughness={0.9} />
      </mesh>
    </group>
  )
}
