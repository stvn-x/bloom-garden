import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { skyState, makeGlowTexture } from './sky-state'

// OWNER: Person A. Fireflies: glowing drifting motes that fade in at dusk.

const COUNT = 70

export function Fireflies() {
  const tex = useMemo(makeGlowTexture, [])
  const matRef = useRef<THREE.PointsMaterial>(null)
  const geoRef = useRef<THREE.BufferGeometry>(null)

  const { positions, colors, seeds } = useMemo(() => {
    const positions = new Float32Array(COUNT * 3)
    const colors = new Float32Array(COUNT * 3)
    const seeds = Array.from({ length: COUNT }, () => ({
      cx: (Math.random() - 0.5) * 24,
      cz: (Math.random() - 0.5) * 24,
      cy: 0.5 + Math.random() * 2.6,
      rx: 0.6 + Math.random() * 1.6,
      rz: 0.6 + Math.random() * 1.6,
      sp: 0.2 + Math.random() * 0.5,
      ph: Math.random() * Math.PI * 2,
      blink: 0.8 + Math.random() * 1.6,
    }))
    return { positions, colors, seeds }
  }, [])

  useFrame(({ clock }) => {
    const mat = matRef.current
    const geo = geoRef.current
    if (!mat || !geo) return
    // out at dusk, dawn and night; fade away in daylight
    const a = skyState.fireflies
    mat.visible = a > 0.02
    if (!mat.visible) return
    mat.opacity = a

    const time = clock.elapsedTime
    for (let i = 0; i < COUNT; i++) {
      const s = seeds[i]
      const a = time * s.sp + s.ph
      positions[i * 3] = s.cx + Math.cos(a) * s.rx
      positions[i * 3 + 1] = s.cy + Math.sin(a * 1.7) * 0.35
      positions[i * 3 + 2] = s.cz + Math.sin(a * 0.9) * s.rz
      // blink: smooth on/off pulses in warm yellow-green
      const b = Math.pow(Math.max(0, Math.sin(time * s.blink + s.ph * 3)), 2)
      colors[i * 3] = 1.0 * b
      colors[i * 3 + 1] = 0.95 * b
      colors[i * 3 + 2] = 0.45 * b
    }
    geo.attributes.position.needsUpdate = true
    geo.attributes.color.needsUpdate = true
  })

  return (
    <points frustumCulled={false}>
      <bufferGeometry ref={geoRef}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={matRef}
        map={tex}
        size={0.5}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  )
}
