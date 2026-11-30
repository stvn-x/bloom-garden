import { useMemo } from 'react'
import * as THREE from 'three'
import { BRIDGE_INDEX, RIVER, nearestIndex, riverSpot } from './river'

// OWNER: Person A. Static props: trees, bridge, lotus, fountain base.
// Built from primitives so nothing can fail to load. Swap in CC0 GLTFs (Quaternius/Kenney)
// later via useGLTF, keeping these as the fallback.

const FOUNTAIN: [number, number, number] = [3, 0, -1]

function Tree({ position, scale = 1, hue = '#3f7a35' }: { position: [number, number, number]; scale?: number; hue?: string }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.18, 0.3, 2.2, 8]} />
        <meshStandardMaterial color="#6b4a2b" roughness={1} />
      </mesh>
      <mesh position={[0, 2.8, 0]} castShadow>
        <icosahedronGeometry args={[1.3, 1]} />
        <meshStandardMaterial color={hue} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.7, 2.3, 0.3]} castShadow>
        <icosahedronGeometry args={[0.9, 1]} />
        <meshStandardMaterial color={hue} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[-0.6, 3.3, -0.3]} castShadow>
        <icosahedronGeometry args={[0.85, 1]} />
        <meshStandardMaterial color={hue} roughness={0.9} flatShading />
      </mesh>
    </group>
  )
}

// Arched footbridge across the river, square to the flow at the crossing point.
function Bridge() {
  const { center, angle, length } = useMemo(() => {
    const p = RIVER[BRIDGE_INDEX]
    const shift = (p.left - p.right) / 2
    return {
      center: [p.x + p.nx * shift, 0, p.z + p.nz * shift] as [number, number, number],
      angle: Math.atan2(-p.nz, p.nx), // turns local x to point across the river
      length: p.left + p.right + 1.8, // reaches past both banks
    }
  }, [])

  const rise = 0.7
  const deckY = (t: number) => 0.1 + Math.sin(t * Math.PI) * rise
  const planks = Math.ceil(length / 0.45)
  const rail = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        Array.from({ length: 13 }, (_, i) => {
          const t = i / 12
          return new THREE.Vector3((t - 0.5) * length, deckY(t) + 0.6, 0)
        }),
      ),
    [length],
  )

  return (
    <group position={center} rotation={[0, angle, 0]}>
      {Array.from({ length: planks }, (_, i) => {
        const t = (i + 0.5) / planks
        const tilt = Math.atan((Math.cos(t * Math.PI) * Math.PI * rise) / length)
        return (
          <mesh key={i} position={[(t - 0.5) * length, deckY(t), 0]} rotation={[0, 0, tilt]} castShadow receiveShadow>
            <boxGeometry args={[length / planks + 0.07, 0.1, 1.2]} />
            <meshStandardMaterial color="#9b7446" roughness={0.9} />
          </mesh>
        )
      })}
      {[-0.62, 0.62].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh castShadow>
            <tubeGeometry args={[rail, 32, 0.04, 6]} />
            <meshStandardMaterial color="#7d5a33" roughness={0.9} />
          </mesh>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <mesh key={t} position={[(t - 0.5) * length, deckY(t) + 0.3, 0]} castShadow>
              <boxGeometry args={[0.08, 0.62, 0.08]} />
              <meshStandardMaterial color="#7d5a33" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function Lotus({ position, scale = 1, flower = false }: { position: [number, number, number]; scale?: number; flower?: boolean }) {
  return (
    <group position={position} scale={scale}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <circleGeometry args={[0.42, 20]} />
        <meshStandardMaterial color="#3f8f3a" roughness={0.6} side={2} />
      </mesh>
      {flower && (
        <mesh position={[0, 0.1, 0]} castShadow>
          <coneGeometry args={[0.14, 0.22, 8]} />
          <meshStandardMaterial color="#f4a6c8" roughness={0.5} />
        </mesh>
      )}
    </group>
  )
}

function FountainBase() {
  return (
    <group position={FOUNTAIN}>
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.6, 1.8, 0.4, 32]} />
        <meshStandardMaterial color="#b9b6ae" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.35, 1.35, 0.1, 32]} />
        <meshStandardMaterial color="#3d6f8a" roughness={0.2} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.3, 1.0, 16]} />
        <meshStandardMaterial color="#b9b6ae" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.25, 0.18, 24]} />
        <meshStandardMaterial color="#b9b6ae" roughness={0.85} />
      </mesh>
    </group>
  )
}

function Rock({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <mesh position={position} scale={scale} castShadow receiveShadow>
      <dodecahedronGeometry args={[0.5, 0]} />
      <meshStandardMaterial color="#8a8a82" roughness={1} flatShading />
    </mesh>
  )
}

// [near x, near z, position across the river (-1..1 is water), scale]
const LOTUS: [number, number, number, number][] = [
  [-2.5, 7.5, 0.4, 1], [-1.2, 5.5, -0.5, 0.8], [-2.8, 1.2, 0.45, 1.1],
  [-3, -1.5, -0.4, 0.7], [0.5, -5, 0.3, 0.9], [-9, 11.8, -0.3, 1],
]
const BANK_ROCKS: [number, number, number, number][] = [
  [-1.5, 6.5, 1.3, 0.8], [-3, 1, -1.35, 0.6], [-2, -3.5, 1.3, 0.7], [-7, 11, -1.3, 0.9],
]

export function Props() {
  return (
    <group>
      <Tree position={[-8, 0, -5]} scale={1.3} />
      <Tree position={[7, 0, -7]} scale={1.1} hue="#4a8a3a" />
      <Tree position={[-6, 0, 8]} scale={1.0} hue="#376c30" />
      <Tree position={[9, 0, 5]} scale={1.2} />
      <Tree position={[0, 0, -9]} scale={1.4} hue="#4a8a3a" />

      <Bridge />
      {LOTUS.map(([x, z, across, scale], i) => {
        const [lx, lz] = riverSpot(nearestIndex(x, z), across)
        return <Lotus key={i} position={[lx, 0.06, lz]} scale={scale} flower={i % 2 === 0} />
      })}

      <FountainBase />

      <Rock position={[5.5, 0.2, 2.5]} scale={1} />
      {BANK_ROCKS.map(([x, z, side, scale], i) => {
        const [rx, rz] = riverSpot(nearestIndex(x, z), side)
        return <Rock key={i} position={[rx, 0.15, rz]} scale={scale} />
      })}
    </group>
  )
}
