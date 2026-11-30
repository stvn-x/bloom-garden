import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { skyState } from './sky-state'
import { riverGeometry } from './river'
import { groundHeight } from './terrain'

// OWNER: Person A. Terrain.
// Procedural tiled grass texture (no asset download -> can never fail to load).
// Phase 2: swap for a Poly Haven grass texture set.

function makeGrassTexture() {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#557f2b'
  ctx.fillRect(0, 0, size, size)

  // draw with wrapped copies so the texture tiles seamlessly
  const wrapped = (x: number, y: number, reach: number, draw: (x: number, y: number) => void) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox
        const py = y + oy
        if (px > -reach && px < size + reach && py > -reach && py < size + reach) draw(px, py)
      }
    }
  }

  // Soft light and dark patches underneath
  for (let i = 0; i < 200; i++) {
    const r = 30 + Math.random() * 100
    const light = Math.random() > 0.5
    wrapped(Math.random() * size, Math.random() * size, r, (x, y) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, light ? 'rgba(150,190,80,0.3)' : 'rgba(30,65,20,0.32)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    })
  }

  // Thousands of crisp, pointed blades
  for (let i = 0; i < 16000; i++) {
    const len = 9 + Math.random() * 20
    const lean = (Math.random() - 0.5) * 12
    const half = 1 + Math.random() * 1.3
    ctx.fillStyle = `hsl(${74 + Math.random() * 40}, ${45 + Math.random() * 30}%, ${16 + Math.random() * 42}%)`
    wrapped(Math.random() * size, Math.random() * size, 32, (x, y) => {
      ctx.beginPath()
      ctx.moveTo(x - half, y)
      ctx.lineTo(x + lean, y - len)
      ctx.lineTo(x + half, y)
      ctx.fill()
    })
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(96, 96)
  tex.anisotropy = 16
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
  const grass = useRef<THREE.MeshStandardMaterial>(null)
  const snowMat = useRef<THREE.MeshStandardMaterial>(null)
  const snowMesh = useRef<THREE.Mesh>(null)
  const bank = useMemo(() => riverGeometry(0.55), [])
  const bed = useMemo(() => riverGeometry(0), [])

  useFrame(() => {
    const wet = skyState.rain
    if (grass.current) {
      grass.current.color.setScalar(1 - 0.35 * wet)
      grass.current.roughness = 1 - 0.3 * wet
    }
    const snow = skyState.snow
    if (snowMesh.current) snowMesh.current.visible = snow > 0.01
    if (snowMat.current) {
      snowMat.current.opacity = snow * 0.92
      // tint with the light so the snow is blue-grey at night, warm at sunset
      snowMat.current.color.set('#ffffff').lerp(skyState.light, 0.18).multiplyScalar(0.75 + 0.25 * skyState.dayness)
    }
  })

  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial ref={grass} map={map} roughness={1} metalness={0} />
      </mesh>
      <mesh ref={snowMesh} geometry={geometry} position={[0, 0.005, 0]} receiveShadow visible={false}>
        <meshStandardMaterial
          ref={snowMat}
          color="#ffffff"
          roughness={0.95}
          transparent
          opacity={0}
          depthWrite={false}
        />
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
