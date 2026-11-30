import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BENCHES, blockedByFurniture } from './furniture'
import { PATH_RUNS, PATH_WIDTH, distanceToPath } from './path'
import { BRIDGES, bridgeFrame, distanceToRiver } from './river'
import { skyState } from './sky-state'
import { TREE_SPECS } from './trees'

// Stone path round the garden, with lamps that come on at dusk and stay lit
// through the night.

// ---------- stones ----------
function stoneTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#6d604b'
  ctx.fillRect(0, 0, size, size)
  const tones = ['#b9b2a2', '#a59d8c', '#c7bfab', '#98917f', '#b3a48a']
  const cell = size / 4
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col < 4; col++) {
      const x = col * cell + (row % 2) * (cell / 2) + cell / 2
      const y = row * cell + cell / 2
      ctx.fillStyle = tones[Math.floor(Math.random() * tones.length)]
      // irregular flagstone, repeated one tile over so the edges match up
      const corners = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2
        const r = cell * (0.42 + Math.random() * 0.1)
        return [Math.cos(a) * r, Math.sin(a) * r * 0.92]
      })
      for (const ox of [0, size]) {
        ctx.beginPath()
        corners.forEach(([dx, dy], i) => (i ? ctx.lineTo(x + ox + dx, y + dy) : ctx.moveTo(x + ox + dx, y + dy)))
        ctx.fill()
      }
    }
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,250,235,0.22)' : 'rgba(40,32,22,0.25)'
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.anisotropy = 16
  return texture
}

function ribbon(points: THREE.Vector3[], y: number) {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let travelled = 0
  points.forEach((p, i) => {
    if (i) travelled += p.distanceTo(points[i - 1])
    const t = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize()
    const nx = -t.z * (PATH_WIDTH / 2)
    const nz = t.x * (PATH_WIDTH / 2)
    positions.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz)
    uvs.push(travelled / PATH_WIDTH, 0, travelled / PATH_WIDTH, 1)
    if (i === points.length - 1) return
    const a = i * 2
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// ---------- lamp placement ----------
function clearForLamp(x: number, z: number) {
  if (distanceToRiver(x, z) < 0.7 || distanceToPath(x, z) < 0.68) return false
  if (blockedByFurniture(x, z, 0.3)) return false
  // don't stand in front of a bench and spoil the view
  const inView = BENCHES.some(([bx, bz, fx, fz]) => {
    const front = (x - bx) * fx + (z - bz) * fz
    return front > 0 && front < 2.6 && Math.abs((x - bx) * fz - (z - bz) * fx) < 1.4
  })
  if (inView) return false
  if (Math.hypot(x - 3, z + 1) < 2.3 || Math.hypot(x - 5.5, z - 2.5) < 0.8) return false
  return TREE_SPECS.every((t) => Math.hypot(x - t.x, z - t.z) > 0.4 + 0.35 * t.scale)
}

function placeLamps() {
  const lamps: [number, number][] = []
  const add = (x: number, z: number) => {
    if (clearForLamp(x, z) && lamps.every(([a, b]) => Math.hypot(x - a, z - b) > 1.8)) lamps.push([x, z])
  }
  // a pair at both ends of every bridge
  for (const index of BRIDGES) {
    const bridge = bridgeFrame(index)
    for (const end of [1, -1] as const) {
      const [x, z] = bridge.end(end, 0.15)
      for (const side of [1, -1]) {
        const px = x - bridge.nz * side * 0.82
        const pz = z + bridge.nx * side * 0.82
        if (clearForLamp(px, pz)) lamps.push([px, pz])
      }
    }
  }
  // then along the path, alternating sides
  let side = 1
  for (const points of PATH_RUNS) {
    for (let i = 7; i < points.length - 3; i += 16) {
      const t = points[i + 1].clone().sub(points[i - 1]).normalize()
      add(points[i].x - t.z * side * 0.8, points[i].z + t.x * side * 0.8)
      side = -side
    }
  }
  return lamps
}

/** Every lamp post, as [x, z]. */
export const LAMPS = placeLamps()

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,226,160,1)')
  g.addColorStop(0.35, 'rgba(255,190,100,0.4)')
  g.addColorStop(1, 'rgba(255,170,80,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b)

// 0 by day, 1 from dusk until just before dawn.
function lampAmount() {
  const hour = skyState.hour
  return hour >= 12 ? smooth(15.8, 17, hour) : 1 - smooth(5, 5.9, hour)
}

const LAMP_HEIGHT = 1.28

function Lamps() {
  const lamps = LAMPS
  const refs = useRef<(THREE.InstancedMesh | null)[]>([])
  const glass = useRef<THREE.MeshStandardMaterial>(null)
  const halo = useRef<THREE.Points>(null)
  const haloMaterial = useRef<THREE.PointsMaterial>(null)
  const pools = useRef<THREE.InstancedMesh>(null)
  const poolMaterial = useRef<THREE.MeshBasicMaterial>(null)
  const lights = useRef<(THREE.PointLight | null)[]>([])
  const glow = useMemo(glowTexture, [])
  const halos = useMemo(() => new Float32Array(lamps.flatMap(([x, z]) => [x, LAMP_HEIGHT, z])), [lamps])

  // A few real lights beside the bridges; the rest glow without lighting cost.
  const lit = useMemo(
    () =>
      [
        ...BRIDGES.map((i) => bridgeFrame(i).end(1)),
        bridgeFrame(BRIDGES[0]).end(-1),
      ].map(([x, z]) => [...lamps].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0]),
    [lamps],
  )

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const heights = [0.04, 0.64, LAMP_HEIGHT, 1.42]
    lamps.forEach(([x, z], i) => {
      dummy.rotation.set(0, 0, 0)
      refs.current.forEach((mesh, part) => {
        dummy.position.set(x, heights[part], z)
        dummy.updateMatrix()
        mesh!.setMatrixAt(i, dummy.matrix)
      })
      dummy.position.set(x, 0.035 + (i % 3) * 0.002, z)
      dummy.rotation.set(-Math.PI / 2, 0, 0)
      dummy.updateMatrix()
      pools.current!.setMatrixAt(i, dummy.matrix)
    })
    for (const mesh of [...refs.current, pools.current]) mesh!.instanceMatrix.needsUpdate = true
  }, [lamps])

  useFrame(({ clock }) => {
    const on = lampAmount()
    const flicker = 1 + Math.sin(clock.elapsedTime * 7) * 0.02
    if (glass.current) glass.current.emissiveIntensity = 0.05 + on * 2.6 * flicker
    if (haloMaterial.current) haloMaterial.current.opacity = on * 0.75
    if (poolMaterial.current) poolMaterial.current.opacity = on * 0.5
    if (halo.current) halo.current.visible = on > 0.01
    if (pools.current) pools.current.visible = on > 0.01
    // lights stay mounted and only change strength, so shaders aren't rebuilt
    lights.current.forEach((light) => light && (light.intensity = on * 5 * flicker))
  })

  const n = lamps.length
  const part = (i: number) => (mesh: THREE.InstancedMesh | null) => {
    refs.current[i] = mesh
  }
  return (
    <group>
      <instancedMesh ref={part(0)} args={[undefined, undefined, n]} castShadow frustumCulled={false}>
        <cylinderGeometry args={[0.07, 0.1, 0.08, 10]} />
        <meshStandardMaterial color="#23262a" metalness={0.6} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={part(1)} args={[undefined, undefined, n]} castShadow frustumCulled={false}>
        <cylinderGeometry args={[0.025, 0.035, 1.14, 8]} />
        <meshStandardMaterial color="#23262a" metalness={0.6} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={part(2)} args={[undefined, undefined, n]} frustumCulled={false}>
        <boxGeometry args={[0.15, 0.19, 0.15]} />
        <meshStandardMaterial ref={glass} color="#f3e6c8" emissive="#ffb547" roughness={0.25} />
      </instancedMesh>
      <instancedMesh ref={part(3)} args={[undefined, undefined, n]} castShadow frustumCulled={false}>
        <coneGeometry args={[0.15, 0.11, 4]} />
        <meshStandardMaterial color="#23262a" metalness={0.6} roughness={0.45} />
      </instancedMesh>

      <points ref={halo} frustumCulled={false} raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" array={halos} count={n} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial ref={haloMaterial} map={glow} size={0.95} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <instancedMesh ref={pools} args={[undefined, undefined, n]} frustumCulled={false} raycast={() => null}>
        <planeGeometry args={[2.4, 2.4]} />
        <meshBasicMaterial ref={poolMaterial} map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </instancedMesh>

      {lit.map(([x, z], i) => (
        <pointLight key={i} ref={(l) => (lights.current[i] = l)} position={[x, LAMP_HEIGHT, z]} color="#ffbf66" distance={6} decay={2} intensity={0} />
      ))}
    </group>
  )
}

export function Pathway() {
  const texture = useMemo(stoneTexture, [])
  // slightly different heights so overlapping junctions don't flicker
  const runs = useMemo(() => PATH_RUNS.map((points, i) => ribbon(points, 0.02 + i * 0.003)), [])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: texture, bumpMap: texture, bumpScale: 3, roughness: 0.95 }), [texture])

  useFrame(() => {
    material.color.setScalar(1 + skyState.snow * 0.9 - skyState.rain * 0.3)
  })

  return (
    <group>
      {runs.map((geometry, i) => (
        <mesh key={i} geometry={geometry} material={material} receiveShadow />
      ))}
      <Lamps />
    </group>
  )
}
