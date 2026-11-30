import { useMemo } from 'react'
import * as THREE from 'three'
import { BRIDGES, bridgeFrame, nearestIndex, riverSpot } from './river'
import { Pathway } from './pathway'
import { GardenFurniture } from './garden-furniture'
import { Trees } from './trees'

// OWNER: Person A. Static props: trees, bridge, fountain base.
// Built from primitives so nothing can fail to load. Swap in CC0 GLTFs (Quaternius/Kenney)
// later via useGLTF, keeping these as the fallback.

const FOUNTAIN: [number, number, number] = [3, 0, -1]

// Arched footbridge across the river, square to the flow at the crossing point.
function Bridge({ index }: { index: number }) {
  const { center, angle, length } = useMemo(() => {
    const frame = bridgeFrame(index)
    return {
      center: [frame.x, 0, frame.z] as [number, number, number],
      angle: frame.angle, // turns local x to point across the river
      length: frame.length,
    }
  }, [index])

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
const BANK_ROCKS: [number, number, number, number][] = [
  [-1.5, 6.5, 1.3, 0.8], [-3, 1, -1.35, 0.6], [-2, -3.5, 1.3, 0.7], [-7, 11, -1.3, 0.9],
]

/** Every boulder, as [x, z, scale]. */
export const ROCKS: [number, number, number][] = [
  [5.5, 2.5, 1],
  ...BANK_ROCKS.map(([x, z, side, scale]): [number, number, number] => {
    const [rx, rz] = riverSpot(nearestIndex(x, z), side)
    return [rx, rz, scale]
  }),
]

export function Props() {
  return (
    <group>
      {/* natural oaks + pines with branches and perches (see trees.tsx) */}
      <Trees />

      {BRIDGES.map((index) => (
        <Bridge key={index} index={index} />
      ))}
      <Pathway />
      <GardenFurniture />
      <FountainBase />

      <Rock position={[5.5, 0.2, 2.5]} scale={1} />
      {BANK_ROCKS.map(([x, z, side, scale], i) => {
        const [rx, rz] = riverSpot(nearestIndex(x, z), side)
        return <Rock key={i} position={[rx, 0.15, rz]} scale={scale} />
      })}
    </group>
  )
}
