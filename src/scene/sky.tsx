import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  skyState,
  makeBeamTexture,
  makeCloudTexture,
  makeGlowTexture,
  makeMoonTexture,
  makeSunDiscTexture,
  makeSunRaysTexture,
} from './sky-state'

// OWNER: Person A. Sky decor: sun disc + halo + rays, moon, clean clouds, light shafts, stars.
// Everything reads the shared time-of-day state, so it all changes together.

const CLOUD_COUNT = 14
const STAR_COUNT = 180
const SUN_DISTANCE = 90

const smooth = THREE.MathUtils.smoothstep

function Clouds() {
  const tex = useMemo(makeCloudTexture, [])
  const refs = useRef<(THREE.Sprite | null)[]>([])
  const data = useMemo(
    () =>
      Array.from({ length: CLOUD_COUNT }, (_, i) => ({
        a: (i / CLOUD_COUNT) * Math.PI * 2 + Math.random() * 0.3,
        r: 75 + Math.random() * 30,
        y: 10 + Math.random() * 14,
        s: 30 + Math.random() * 24,
        speed: 0.004 + Math.random() * 0.004,
        op: 0.85 + Math.random() * 0.15,
      })),
    [],
  )

  useFrame((_, dt) => {
    data.forEach((c, i) => {
      const sp = refs.current[i]
      if (!sp) return
      c.a += c.speed * Math.min(dt, 0.1)
      sp.position.set(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r)
      const m = sp.material as THREE.SpriteMaterial
      m.color.copy(skyState.cloud)
      m.opacity = c.op
    })
  })

  return (
    <group>
      {data.map((c, i) => (
        <sprite key={i} ref={(el) => (refs.current[i] = el)} scale={[c.s, c.s, 1]}>
          <spriteMaterial map={tex} transparent depthWrite={false} fog={false} />
        </sprite>
      ))}
    </group>
  )
}

function Sun() {
  const disc = useMemo(makeSunDiscTexture, [])
  const glow = useMemo(makeGlowTexture, [])
  const rays = useMemo(makeSunRaysTexture, [])
  const group = useRef<THREE.Group>(null)
  const discRef = useRef<THREE.Sprite>(null)
  const glowRef = useRef<THREE.Sprite>(null)
  const raysRef = useRef<THREE.Sprite>(null)
  const tmp = useMemo(() => new THREE.Color(), [])

  useFrame((_, dt) => {
    const g = group.current
    if (!g) return
    const vis = smooth(skyState.elev, -4, 1.5) // fade out as it dips below the horizon
    g.visible = vis > 0.001
    g.position.copy(skyState.sunDir).multiplyScalar(SUN_DISTANCE)
    const low = skyState.low

    const d = discRef.current
    if (d) {
      const m = d.material as THREE.SpriteMaterial
      m.color.set('#fffdf0').lerp(skyState.glow, low * 0.6)
      m.opacity = vis
      d.scale.setScalar(7 + 6 * low)
    }
    const gl = glowRef.current
    if (gl) {
      const m = gl.material as THREE.SpriteMaterial
      m.color.copy(tmp.copy(skyState.glow))
      m.opacity = (0.55 + 0.35 * low) * vis
      gl.scale.setScalar(36 + 34 * low)
    }
    const r = raysRef.current
    if (r) {
      const m = r.material as THREE.SpriteMaterial
      m.color.copy(skyState.glow)
      m.opacity = (0.3 + 0.3 * low) * vis
      m.rotation += Math.min(dt, 0.1) * 0.03
      r.scale.setScalar(84 + 40 * low)
    }
  })

  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false } as const
  return (
    <group ref={group}>
      <sprite ref={glowRef}>
        <spriteMaterial map={glow} {...add} />
      </sprite>
      <sprite ref={raysRef}>
        <spriteMaterial map={rays} {...add} />
      </sprite>
      <sprite ref={discRef}>
        <spriteMaterial map={disc} {...add} />
      </sprite>
    </group>
  )
}

function Moon() {
  const moon = useMemo(makeMoonTexture, [])
  const glow = useMemo(makeGlowTexture, [])
  const group = useRef<THREE.Group>(null)
  const moonRef = useRef<THREE.Sprite>(null)
  const glowRef = useRef<THREE.Sprite>(null)

  useFrame(() => {
    const g = group.current
    if (!g) return
    const vis = smooth(-skyState.elev, -4, 6)
    g.visible = vis > 0.001
    g.position.copy(skyState.moonDir).multiplyScalar(SUN_DISTANCE)
    if (moonRef.current) (moonRef.current.material as THREE.SpriteMaterial).opacity = vis
    if (glowRef.current) (glowRef.current.material as THREE.SpriteMaterial).opacity = 0.6 * vis
  })

  return (
    <group ref={group}>
      <sprite ref={glowRef} scale={[34, 34, 1]}>
        <spriteMaterial
          map={glow}
          color="#9db4ff"
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          fog={false}
        />
      </sprite>
      <sprite ref={moonRef} scale={[9, 9, 1]}>
        <spriteMaterial map={moon} transparent depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

// Slanted light shafts falling through the garden along the sun direction.
const BEAMS: { x: number; z: number; w: number; h: number }[] = [
  { x: -8, z: -5, w: 2.6, h: 16 },
  { x: -4, z: -1, w: 1.8, h: 14 },
  { x: 2, z: -6, w: 3, h: 17 },
  { x: 6, z: 1, w: 2.2, h: 15 },
  { x: -1, z: 6, w: 2, h: 14 },
  { x: 8, z: -8, w: 2.8, h: 16 },
]

function Beams() {
  const tex = useMemo(makeBeamTexture, [])
  const group = useRef<THREE.Group>(null)
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const q = useMemo(() => new THREE.Quaternion(), [])

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    // shafts fade out as the sun gets low (they'd otherwise lie almost flat) and at night
    const elevFade = THREE.MathUtils.clamp((skyState.sunDir.y - 0.08) / 0.45, 0, 1)
    g.visible = elevFade > 0.001
    if (!g.visible) return
    q.setFromUnitVectors(up, skyState.sunDir)
    g.children.forEach((child, i) => {
      const b = BEAMS[i]
      child.quaternion.copy(q)
      child.position.set(b.x, 0, b.z).addScaledVector(skyState.sunDir, b.h / 2)
      const shimmer = 0.75 + Math.sin(clock.elapsedTime * 0.6 + i * 1.7) * 0.25
      for (let k = 0; k < 2; k++) {
        const m = mats.current[i * 2 + k]
        if (!m) continue
        m.opacity = 0.13 * shimmer * elevFade
        m.color.copy(skyState.light)
      }
    })
  })

  return (
    <group ref={group}>
      {BEAMS.map((b, i) => (
        <group key={i}>
          {/* two crossed planes so a shaft reads from any angle */}
          {[0, Math.PI / 2].map((r, k) => (
            <mesh key={r} rotation={[0, r, 0]} renderOrder={5}>
              <planeGeometry args={[b.w, b.h]} />
              <meshBasicMaterial
                ref={(el) => {
                  mats.current[i * 2 + k] = el
                }}
                map={tex}
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                fog={false}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function Stars() {
  const tex = useMemo(makeGlowTexture, [])
  const matRef = useRef<THREE.PointsMaterial>(null)
  const positions = useMemo(() => {
    const a = new Float32Array(STAR_COUNT * 3)
    for (let i = 0; i < STAR_COUNT; i++) {
      const az = Math.random() * Math.PI * 2
      const el = THREE.MathUtils.degToRad(10 + Math.random() * 75)
      const r = 150
      a[i * 3] = Math.cos(el) * Math.cos(az) * r
      a[i * 3 + 1] = Math.sin(el) * r
      a[i * 3 + 2] = Math.cos(el) * Math.sin(az) * r
    }
    return a
  }, [])

  useFrame(({ clock }) => {
    const m = matRef.current
    if (!m) return
    m.visible = skyState.stars > 0.01
    m.opacity = skyState.stars * (0.85 + Math.sin(clock.elapsedTime * 2) * 0.1)
  })

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={matRef}
        map={tex}
        size={3.2}
        sizeAttenuation={false}
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        fog={false}
        color="#fff6e0"
      />
    </points>
  )
}

export function SkyDecor() {
  return (
    <>
      <Clouds />
      <Sun />
      <Moon />
      <Beams />
      <Stars />
    </>
  )
}
