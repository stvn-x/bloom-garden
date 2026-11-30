import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { skyState, makeMilkyWayTexture, makeStreakTexture } from './sky-state'

// OWNER: Person A. Night sky: twinkling star field, Milky Way band, shooting stars.
// The star dome slowly turns with the orbit (time of day), and everything fades with skyState.stars.

const STAR_COUNT = 520
const STAR_RADIUS = 160

const vertex = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aTint;
  uniform float uTime;
  uniform float uPx;
  varying vec3 vTint;
  varying float vTwinkle;
  void main() {
    vTint = aTint;
    vTwinkle = 0.65 + 0.35 * sin(uTime * (1.2 + aPhase * 0.3) + aPhase * 20.0);
    gl_PointSize = aSize * uPx * (0.8 + 0.4 * vTwinkle);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform float uAlpha;
  varying vec3 vTint;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vTint, a * uAlpha * vTwinkle);
  }
`

function StarField() {
  const px = useThree((s) => s.gl.getPixelRatio())
  const mat = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uAlpha: { value: 0 }, uPx: { value: px } }),
    [px],
  )

  const geo = useMemo(() => {
    const pos = new Float32Array(STAR_COUNT * 3)
    const size = new Float32Array(STAR_COUNT)
    const phase = new Float32Array(STAR_COUNT)
    const tint = new Float32Array(STAR_COUNT * 3)
    const c = new THREE.Color()
    for (let i = 0; i < STAR_COUNT; i++) {
      // uniform over the upper sphere (a little below the horizon too, the ground hides it)
      const y = Math.random() * 1.05 - 0.05
      const r = Math.sqrt(1 - y * y)
      const a = Math.random() * Math.PI * 2
      pos.set([Math.cos(a) * r * STAR_RADIUS, y * STAR_RADIUS, Math.sin(a) * r * STAR_RADIUS], i * 3)
      const bright = Math.random() > 0.93
      size[i] = bright ? 12 + Math.random() * 8 : 3.5 + Math.random() * 4
      phase[i] = Math.random() * 6.28
      c.setHSL([0.6, 0.12, 0.08][Math.floor(Math.random() * 3)], 0.6, 0.85)
      tint.set([c.r, c.g, c.b], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3))
    return g
  }, [])

  useFrame(({ clock }) => {
    const m = mat.current
    if (!m) return
    m.visible = skyState.stars > 0.01
    m.uniforms.uTime.value = clock.elapsedTime
    m.uniforms.uAlpha.value = skyState.stars
  })

  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        fog={false}
      />
    </points>
  )
}

function MilkyWay() {
  const tex = useMemo(makeMilkyWayTexture, [])
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = mesh.current
    if (!m) return
    const a = skyState.stars * 0.5
    m.visible = a > 0.01
    ;(m.material as THREE.MeshBasicMaterial).opacity = a
  })
  // placed once, facing the planet; the parent group turns it with the sky
  const q = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(-110, 62, -80).normalize().multiplyScalar(STAR_RADIUS - 6)
    o.lookAt(0, 0, 0)
    o.rotateZ(0.6)
    return { position: o.position.clone(), quaternion: o.quaternion.clone() }
  }, [])
  return (
    <mesh ref={mesh} position={q.position} quaternion={q.quaternion} frustumCulled={false}>
      <planeGeometry args={[300, 75]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  )
}

/** An occasional streak across the night sky. */
function ShootingStars() {
  const tex = useMemo(makeStreakTexture, [])
  const group = useRef<THREE.Group>(null)
  const streak = useRef<THREE.Mesh>(null)
  const s = useRef({ nextAt: 4, t: -1, dur: 0.9, angle: 0, travel: 70 })

  useFrame(({ clock }, dtRaw) => {
    const g = group.current
    const m = streak.current
    if (!g || !m) return
    const st = s.current
    const now = clock.elapsedTime
    const visibleSky = skyState.stars > 0.6

    if (st.t < 0 && visibleSky && now > st.nextAt) {
      // spawn somewhere in the upper sky, flying along a random direction
      const az = Math.random() * Math.PI * 2
      const el = THREE.MathUtils.degToRad(30 + Math.random() * 40)
      g.position.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(STAR_RADIUS - 12)
      g.lookAt(0, 0, 0)
      st.angle = Math.random() * Math.PI * 2
      st.t = 0
    }
    if (st.t >= 0) {
      st.t += Math.min(dtRaw, 0.1)
      const k = st.t / st.dur
      if (k >= 1) {
        st.t = -1
        st.nextAt = now + 6 + Math.random() * 9
        m.visible = false
        return
      }
      m.visible = true
      const d = (k - 0.5) * st.travel
      m.position.set(Math.cos(st.angle) * d, Math.sin(st.angle) * d, 0)
      m.rotation.z = st.angle
      ;(m.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * skyState.stars
    } else {
      m.visible = false
    }
  })

  return (
    <group ref={group}>
      <mesh ref={streak} visible={false} frustumCulled={false}>
        <planeGeometry args={[18, 0.9]} />
        <meshBasicMaterial
          map={tex}
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
          fog={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

export function NightSky() {
  const sky = useRef<THREE.Group>(null)
  // the whole star dome turns with the orbit: 15 degrees per hour about a tilted axis
  const axis = useMemo(() => new THREE.Vector3(0.25, 1, 0.15).normalize(), [])
  useFrame(() => {
    sky.current?.quaternion.setFromAxisAngle(axis, -skyState.hour * THREE.MathUtils.degToRad(15))
  })
  return (
    <>
      <group ref={sky}>
        <StarField />
        <MilkyWay />
      </group>
      <ShootingStars />
    </>
  )
}
