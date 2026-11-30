import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { MeshReflectorMaterial } from '@react-three/drei'
import { useGarden } from '../state/store'
import { Frogs } from './frogs'
import { Insects } from './insects'
import { KoiSchool, type Disturbance } from './koi'
import { Pebbles } from './pebbles'
import { onSplash } from './splash-bus'
import { Lilies } from './lilies'
import { FLAT_REACH, OUTER_REACHES, RIVER, distanceToRiver, riverGeometry, riverSpot } from './river'

// OWNER: Person B. River surface + click ripple.
// Mounts the water lilies, frogs, koi and insects too, so scene.tsx stays untouched.

// Stretch of river near the garden where drops land on their own.
const NEAR = RIVER.flatMap((p, i) => (Math.hypot(p.x, p.z) < 13 ? [i] : []))

// Flip to true if the reflection pass costs too much on the demo laptop.
const LOW_SPEC = false

const INSET = -0.02 // just inside the river bed, so edges don't z-fight
const SURFACE_Y = 0.04
const POOL = 30
const LIFE = 1.6

type Ripple = { x: number; z: number; start: number; maxR: number; strength: number }

export function Water() {
  const scene = useThree((s) => s.scene)
  const surface = useRef<THREE.Mesh>(null)
  const rings = useRef<(THREE.Mesh | null)[]>([])
  const ripples = useRef<(Ripple | null)[]>(Array(POOL).fill(null))
  const next = useRef(0)
  const time = useRef(0)
  const lastBurst = useRef(-1)
  const nextDrop = useRef(3)
  const disturbance = useRef<Disturbance>({ x: 0, z: 0, id: 0 }) // last click, for the koi
  const raycaster = useRef(new THREE.Raycaster())
  const geometry = useMemo(() => riverGeometry(INSET, FLAT_REACH), [])
  const outer = useMemo(() => OUTER_REACHES.map((reach) => riverGeometry(INSET, reach)), [])

  // Thrown pebbles: rings spread from where they hit, and the koi scatter.
  useEffect(
    () =>
      onSplash(({ x, z, strength, water }) => {
        if (water !== 'river') return
        if (strength < 0.35) spawn(x, z, 0, 0.45)
        else [0, 0.14, 0.3].forEach((delay, i) => spawn(x, z, delay, strength * (1.1 - i * 0.25)))
        disturbance.current = { x, z, id: disturbance.current.id + 1 }
      }),
    [],
  )

  const spawn = (x: number, z: number, delay = 0, strength = 1) => {
    // Shrink near the edge so rings never spill onto the bank.
    const room = INSET - distanceToRiver(x, z)
    const maxR = Math.max(0.05, Math.min(1.8 * strength, room))
    ripples.current[next.current] = { x, z, start: time.current + delay, maxR, strength }
    next.current = (next.current + 1) % POOL
  }

  useFrame((_, delta) => {
    time.current += Math.min(delta, 1 / 30)

    // Occasional drop on its own so the river feels alive.
    if (time.current > nextDrop.current) {
      const index = NEAR[Math.floor(Math.random() * NEAR.length)]
      const [x, z] = riverSpot(index, Math.random() * 1.2 - 0.6)
      spawn(x, z, 0, 0.35)
      nextDrop.current = time.current + 0.8 + Math.random() * 1.4
    }

    ripples.current.forEach((ripple, i) => {
      const ring = rings.current[i]
      if (!ring) return
      const p = ripple ? (time.current - ripple.start) / LIFE : -1
      ring.visible = !!ripple && p >= 0 && p < 1
      if (!ripple || !ring.visible) return
      const radius = 0.05 + (ripple.maxR - 0.05) * (1 - (1 - p) ** 3)
      ring.position.set(ripple.x, SURFACE_Y + 0.005, ripple.z)
      ring.scale.set(radius, radius, 1)
      ;(ring.material as THREE.MeshBasicMaterial).opacity =
        0.55 * (1 - p * p) * Math.min(1, ripple.strength + 0.3)
    })
  })

  // Person A's bridge and lotus pads have no handlers, so r3f lets clicks pass
  // through them. Check ourselves that the water is really what was clicked.
  const isOccluded = (e: ThreeEvent<PointerEvent>) => {
    raycaster.current.set(e.ray.origin, e.ray.direction)
    raycaster.current.camera = e.camera
    const hit = raycaster.current.intersectObjects(scene.children, true).find(({ object }) => {
      if (!(object instanceof THREE.Mesh) || object.userData.noOcclude) return false
      for (let o: THREE.Object3D | null = object; o; o = o.parent) {
        if (!o.visible) return false
      }
      return true
    })
    return !!hit && hit.object !== surface.current
  }

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.button !== 0 || isOccluded(e)) return
    if (time.current - lastBurst.current < 0.12) return
    lastBurst.current = time.current
    disturbance.current = { x: e.point.x, z: e.point.z, id: disturbance.current.id + 1 }
    for (let i = 0; i < 3; i++) spawn(e.point.x, e.point.z, i * 0.18, 1 - i * 0.2)
  }

  const setCursor = (cursor: string) => {
    if (!useGarden.getState().plantMode) document.body.style.cursor = cursor
  }

  return (
    <group>
      <mesh
        ref={surface}
        geometry={geometry}
        position={[0, SURFACE_Y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onPointerDown={onPointerDown}
        onPointerOver={() => setCursor('pointer')}
        onPointerOut={() => setCursor('')}
      >
        {LOW_SPEC ? (
          <meshPhysicalMaterial
            color="#3a6e78"
            roughness={0.08}
            metalness={0.1}
            envMapIntensity={1.2}
            transparent
            opacity={0.9}
          />
        ) : (
          <MeshReflectorMaterial
            resolution={512}
            mirror={0.6}
            mixStrength={2}
            mixBlur={1}
            blur={[300, 80]}
            roughness={0.25}
            metalness={0.3}
            color="#4f8f9a"
          />
        )}
      </mesh>

      {/* Curved ends: no reflection pass, tinted to sit close to the reflective stretch */}
      {outer.map((g, i) => (
        <mesh key={i} geometry={g} position={[0, SURFACE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <meshStandardMaterial color="#4f8f9a" roughness={0.25} metalness={0.3} />
        </mesh>
      ))}

      <Lilies />
      <Frogs splash={spawn} />
      <KoiSchool disturbance={disturbance} />
      <Insects />
      <Pebbles />

      {Array.from({ length: POOL }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => (rings.current[i] = m)}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
          renderOrder={2}
          userData={{ noOcclude: true }}
        >
          <ringGeometry args={[0.92, 1, 48]} />
          <meshBasicMaterial color="#e8f6ff" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
