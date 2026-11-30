import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { PADS, padHeight } from './lilies'
import { flowerSpots, nightAmount } from './nature'
import { RIVER, riverSpot } from './river'

// Bees working the flowers and dragonflies hunting over the water. Sizes are
// kept close to life (garden units are metres); the bees are about twice life
// size, because a 1.5 cm bee would be smaller than a pixel.

const random = (min: number, max: number) => min + Math.random() * (max - min)
const raycastNone = () => null

// ================= bees =================
const BEES = 36
const BEE_LENGTH = 0.045

type Bee = { p: THREE.Vector3; target: THREE.Vector3; wait: number; heading: number; phase: number }

// Striped body, one unit long along +Z.
function beeGeometry() {
  const geo = new THREE.SphereGeometry(0.5, 14, 10).rotateX(Math.PI / 2).scale(0.55, 0.55, 1)
  const pos = geo.attributes.position
  const colors: number[] = []
  const yellow = new THREE.Color('#f6b400')
  const black = new THREE.Color('#151006')
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    const c = z > 0.24 ? black : Math.floor((z + 0.5) * 6.5) % 2 ? black : yellow
    colors.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geo
}

function nextFlower(from: THREE.Vector3, out: THREE.Vector3) {
  if (!flowerSpots.length) return out.set(random(-6, 6), 0.4, random(-6, 6))
  // the nearest of a few random picks, so bees work one patch before moving on
  let best = flowerSpots[Math.floor(Math.random() * flowerSpots.length)]
  for (let i = 0; i < 7; i++) {
    const f = flowerSpots[Math.floor(Math.random() * flowerSpots.length)]
    if (f.distanceTo(from) < best.distanceTo(from) && f.distanceTo(from) > 0.15) best = f
  }
  return out.copy(best)
}

function Bees() {
  const bodies = useRef<THREE.InstancedMesh>(null)
  const wings = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(beeGeometry, [])
  const wingGeometry = useMemo(() => new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2).scale(0.75, 1, 0.34).translate(0.38, 0, 0), [])
  const bees = useRef<Bee[]>([])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const wing = useMemo(() => new THREE.Object3D(), [])
  const step = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }, delta) => {
    if (!bodies.current || !wings.current) return
    const dt = Math.min(delta, 1 / 20)
    const time = clock.elapsedTime
    // flower positions are only known once the meadow has been planted
    if (!bees.current.length) {
      bees.current = Array.from({ length: BEES }, () => {
        const target = nextFlower(new THREE.Vector3(random(-8, 8), 0.4, random(-8, 8)), new THREE.Vector3())
        return { p: target.clone().add(new THREE.Vector3(0, random(0.1, 0.5), 0)), target, wait: random(0, 3), heading: 0, phase: random(0, 6.28) }
      })
    }
    const home = nightAmount() // bees go in for the night

    bees.current.forEach((bee, i) => {
      step.subVectors(bee.target, bee.p)
      const distance = step.length()
      let flying = true
      if (distance < 0.03) {
        flying = false
        bee.wait -= dt
        if (bee.wait <= 0) {
          nextFlower(bee.p, bee.target)
          bee.wait = random(1, 3.5)
        }
      } else {
        step.multiplyScalar(Math.min(distance, 0.7 * dt) / distance)
        bee.p.add(step)
        // zig-zag, calming down on approach
        const wobble = Math.min(1, distance * 2) * dt
        bee.p.x += Math.sin(time * 9 + bee.phase) * 0.35 * wobble
        bee.p.z += Math.cos(time * 7.3 + bee.phase * 2) * 0.35 * wobble
        bee.p.y += Math.sin(time * 11 + bee.phase) * 0.25 * wobble + Math.min(distance, 1) * 0.12 * dt
        bee.heading = Math.atan2(bee.target.x - bee.p.x, bee.target.z - bee.p.z)
      }

      const size = BEE_LENGTH * (1 - home)
      dummy.position.copy(bee.p)
      dummy.rotation.set(flying ? -0.2 : 0.25, bee.heading, 0, 'YXZ')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      bodies.current!.setMatrixAt(i, dummy.matrix)

      const flap = flying ? Math.sin(time * 95 + bee.phase) * 0.9 + 0.2 : 0.15
      ;[1, -1].forEach((side, k) => {
        wing.position.set(0, 0.24, 0.05)
        wing.rotation.set(0, side > 0 ? 0.35 : Math.PI - 0.35, flap, 'YXZ')
        wing.scale.setScalar(1)
        wing.updateMatrix()
        wing.matrix.premultiply(dummy.matrix)
        wings.current!.setMatrixAt(i * 2 + k, wing.matrix)
      })
    })
    bodies.current.instanceMatrix.needsUpdate = true
    wings.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={bodies} args={[geometry, undefined, BEES]} frustumCulled={false} raycast={raycastNone}>
        <meshStandardMaterial vertexColors roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={wings} args={[wingGeometry, undefined, BEES * 2]} frustumCulled={false} raycast={raycastNone}>
        <meshBasicMaterial color="#eef6ff" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
      </instancedMesh>
    </group>
  )
}

// ================= dragonflies =================
const DRAGONFLIES = 8
const COLORS = ['#1e8fd5', '#2fae6b', '#d1452f', '#3dd0c8']
const WATER = RIVER.flatMap((p, i) => (Math.hypot(p.x, p.z) < 11 ? [i] : []))

type Dragonfly = {
  mode: 'hover' | 'dart' | 'perch'
  p: THREE.Vector3
  from: THREE.Vector3
  to: THREE.Vector3
  t: number
  duration: number
  heading: number
  phase: number
  pad: number
}

function wingTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 32
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'rgba(215,235,255,0.45)'
  ctx.beginPath()
  ctx.ellipse(64, 16, 63, 13, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(40,60,80,0.75)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.beginPath()
  for (let x = 6; x < 120; x += 11) {
    ctx.moveTo(x, 16)
    ctx.lineTo(x + 8, 4)
    ctx.moveTo(x, 16)
    ctx.lineTo(x + 8, 28)
  }
  ctx.moveTo(2, 16)
  ctx.lineTo(124, 16)
  ctx.stroke()
  ctx.fillStyle = '#26323d'
  ctx.fillRect(100, 5, 10, 4) // the dark wing spot
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// A spot to fly to: over the water, or sometimes onto a free lily pad.
function pickSpot(d: Dragonfly, near: THREE.Vector3) {
  if (Math.random() < 0.2) {
    const pad = Math.floor(Math.random() * PADS.length)
    const { x, z } = PADS[pad]
    if (PADS[pad].occupant === null && Math.hypot(x - near.x, z - near.z) < 4) {
      d.pad = pad
      return d.to.set(x, 0.09, z)
    }
  }
  d.pad = -1
  for (let i = 0; i < 20; i++) {
    const [x, z] = riverSpot(WATER[Math.floor(Math.random() * WATER.length)], random(-1.4, 1.4))
    const gap = Math.hypot(x - near.x, z - near.z)
    if (gap > 0.5 && gap < 3.5) return d.to.set(x, random(0.28, 0.9), z)
  }
  return d.to.set(near.x + random(-1, 1), random(0.3, 0.8), near.z + random(-1, 1))
}

function Dragonflies() {
  const roots = useRef<(THREE.Group | null)[]>([])
  const wingRefs = useRef<(THREE.Group | null)[]>([])
  const texture = useMemo(wingTexture, [])
  const flies = useMemo<Dragonfly[]>(
    () =>
      Array.from({ length: DRAGONFLIES }, (_, i) => {
        const [x, z] = riverSpot(WATER[Math.floor(((i + 0.5) / DRAGONFLIES) * WATER.length)], random(-0.8, 0.8))
        const p = new THREE.Vector3(x, random(0.3, 0.8), z)
        return { mode: 'hover', p, from: p.clone(), to: p.clone(), t: 0, duration: random(0.3, 2), heading: random(0, 6.28), phase: random(0, 6.28), pad: -1 }
      }),
    [],
  )

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const time = clock.elapsedTime
    const night = nightAmount() > 0.5
    flies.forEach((d, i) => {
      const root = roots.current[i]
      if (!root) return
      d.t += dt
      if (d.mode === 'dart') {
        const u = Math.min(1, d.t / d.duration)
        d.p.lerpVectors(d.from, d.to, u * u * (3 - 2 * u))
        if (u >= 1) {
          d.mode = d.pad >= 0 ? 'perch' : 'hover'
          d.t = 0
          d.duration = d.mode === 'perch' ? random(2.5, 6) : random(0.5, 2.2)
        }
      } else if (d.t > d.duration && !(night && d.mode === 'perch')) {
        // sudden dash to the next spot; at night it looks for a pad to sleep on
        d.from.copy(d.p)
        pickSpot(d, d.p)
        if (night) {
          const pad = PADS.findIndex((q) => q.occupant === null && Math.hypot(q.x - d.p.x, q.z - d.p.z) < 5)
          if (pad >= 0) {
            d.pad = pad
            d.to.set(PADS[pad].x, 0.09, PADS[pad].z)
          }
        }
        d.mode = 'dart'
        d.t = 0
        d.duration = Math.max(0.25, d.from.distanceTo(d.to) / 2.8)
        d.heading = Math.atan2(d.to.x - d.from.x, d.to.z - d.from.z)
      }

      const perched = d.mode === 'perch'
      const y = perched && d.pad >= 0 ? padHeight(PADS[d.pad], time) + 0.025 : d.p.y
      const jitter = d.mode === 'hover' ? 0.012 : 0
      root.position.set(d.p.x + Math.sin(time * 13 + d.phase) * jitter, y + Math.sin(time * 8 + d.phase) * jitter, d.p.z)
      root.rotation.set(d.mode === 'dart' ? 0.12 : 0, d.heading, 0, 'YXZ')
      // wings: [front right, front left, back right, back left]
      for (let w = 0; w < 4; w++) {
        const wing = wingRefs.current[i * 4 + w]
        if (!wing) continue
        const side = w % 2 ? -1 : 1
        wing.rotation.z = perched ? side * -0.05 : side * Math.sin(time * 60 + (w > 1 ? 2.2 : 0) + d.phase) * 0.55
      }
    })
  })

  return (
    <group>
      {flies.map((_, i) => {
        const color = COLORS[i % COLORS.length]
        const body = <meshStandardMaterial color={color} metalness={0.6} roughness={0.3} emissive={color} emissiveIntensity={0.12} />
        return (
          // about 13 cm long with a 17 cm wingspan; +Z is forward
          <group key={i} ref={(g) => (roots.current[i] = g)}>
            <mesh position={[0, 0, -0.04]} rotation={[Math.PI / 2, 0, 0]} raycast={raycastNone} castShadow>
              <cylinderGeometry args={[0.007, 0.003, 0.085, 7]} />
              {body}
            </mesh>
            <mesh position={[0, 0.002, 0.014]} scale={[0.012, 0.012, 0.022]} raycast={raycastNone}>
              <sphereGeometry args={[1, 10, 8]} />
              {body}
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * 0.0085, 0.005, 0.039]} raycast={raycastNone}>
                <sphereGeometry args={[0.0095, 8, 6]} />
                <meshStandardMaterial color="#14323a" metalness={0.5} roughness={0.15} />
              </mesh>
            ))}
            {[0, 1, 2, 3].map((w) => {
              const side = w % 2 ? -1 : 1
              const back = w > 1
              return (
                <group key={w} ref={(g) => (wingRefs.current[i * 4 + w] = g)} position={[0, 0.011, back ? 0.006 : 0.022]}>
                  <mesh position={[side * 0.043, 0, 0]} rotation={[-Math.PI / 2, 0, side * (back ? 0.14 : -0.06)]} raycast={raycastNone}>
                    <planeGeometry args={[0.085, back ? 0.023 : 0.019]} />
                    <meshBasicMaterial map={texture} transparent side={THREE.DoubleSide} depthWrite={false} />
                  </mesh>
                </group>
              )
            })}
          </group>
        )
      })}
    </group>
  )
}

export function Insects() {
  return (
    <group>
      <Bees />
      <Dragonflies />
    </group>
  )
}
