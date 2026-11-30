import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { skyState } from './sky-state'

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
  const grass = useRef<THREE.MeshStandardMaterial>(null)
  const snowMat = useRef<THREE.MeshStandardMaterial>(null)
  const snowMesh = useRef<THREE.Mesh>(null)

  // Snow cover: same curved surface, just above the grass, with a hole for the pond.
  const onSnowCompile = useMemo(
    () => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>\nif (length(vWorldPos.xz - vec2(${POND[0].toFixed(1)}, ${POND[2].toFixed(1)})) < 3.6) discard;`,
        )
    },
    [],
  )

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
      <mesh ref={snowMesh} geometry={geometry} position={[0, 0.03, 0]} receiveShadow visible={false}>
        <meshStandardMaterial
          ref={snowMat}
          color="#ffffff"
          roughness={0.95}
          transparent
          opacity={0}
          depthWrite={false}
          onBeforeCompile={onSnowCompile}
        />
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
