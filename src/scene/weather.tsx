import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { skyState } from './sky-state'

// OWNER: Person A. Weather particles: rain streaks and snowflakes.
// Fully GPU-animated (the vertex shader wraps every particle around the camera), so it costs
// no CPU per frame. Intensity fades in/out smoothly via skyState.rain / skyState.snow.

const BOX = 36 // horizontal size of the volume that follows the camera
const HEIGHT = 24
const RAIN_COUNT = 3200
const SNOW_COUNT = 3000

const rainVertex = /* glsl */ `
  attribute float aEnd;
  attribute float aSeed;
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uCenter;
  void main() {
    vec3 p = position;
    float speed = 16.0 + aSeed * 8.0;
    p.y = mod(p.y - uTime * speed, ${HEIGHT.toFixed(1)});
    p.xz = uCenter.xz + mod(p.xz - uCenter.xz + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
    // streak trails upward and slightly into the wind
    p += aEnd * vec3(0.22, 1.0, 0.06) * (0.7 + aSeed * 0.5);
    if (aSeed > uIntensity) p = vec3(0.0, -1000.0, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const rainFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  void main() {
    gl_FragColor = vec4(uColor, uAlpha);
  }
`

function Rain() {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const obj = useRef<THREE.LineSegments>(null)
  const camera = useThree((s) => s.camera)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Color() },
      uAlpha: { value: 0.4 },
    }),
    [],
  )
  const geo = useMemo(() => {
    const pos = new Float32Array(RAIN_COUNT * 2 * 3)
    const end = new Float32Array(RAIN_COUNT * 2)
    const seed = new Float32Array(RAIN_COUNT * 2)
    for (let i = 0; i < RAIN_COUNT; i++) {
      const x = Math.random() * BOX
      const y = Math.random() * HEIGHT
      const z = Math.random() * BOX
      const sd = Math.random()
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k
        pos.set([x, y, z], j * 3)
        end[j] = k
        seed[j] = sd
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [])

  useFrame(({ clock }) => {
    const o = obj.current
    const m = mat.current
    if (!o || !m) return
    const on = skyState.rain > 0.01
    o.visible = on
    if (!on) return
    m.uniforms.uTime.value = clock.elapsedTime
    m.uniforms.uIntensity.value = skyState.rain
    m.uniforms.uCenter.value.copy(camera.position)
    // pale blue-grey streaks, dimmer at night
    m.uniforms.uColor.value
      .copy(skyState.grey)
      .lerp(new THREE.Color('#dbe9ff'), 0.55)
      .multiplyScalar(0.25 + 0.75 * skyState.dayness)
    m.uniforms.uAlpha.value = 0.55 * skyState.rain
  })

  return (
    <lineSegments ref={obj} geometry={geo} frustumCulled={false} visible={false}>
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={rainVertex}
        fragmentShader={rainFragment}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        fog={false}
      />
    </lineSegments>
  )
}

const snowVertex = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uCenter;
  uniform float uScale;
  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * (1.1 + aSeed * 1.2), ${HEIGHT.toFixed(1)});
    p.x += sin(uTime * 0.7 + aSeed * 40.0) * 0.7;
    p.z += cos(uTime * 0.55 + aSeed * 30.0) * 0.7;
    p.xz = uCenter.xz + mod(p.xz - uCenter.xz + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float on = step(aSeed, uIntensity);
    gl_PointSize = on * (0.045 + aSeed * 0.07) * uScale / max(-mv.z, 0.5); // world-size flakes
    gl_Position = projectionMatrix * mv;
  }
`

const snowFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.12, d);
    gl_FragColor = vec4(uColor, a * uAlpha);
  }
`

function Snow() {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const obj = useRef<THREE.Points>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uScale: { value: 300 },
      uColor: { value: new THREE.Color() },
      uAlpha: { value: 0.9 },
    }),
    [],
  )
  const geo = useMemo(() => {
    const pos = new Float32Array(SNOW_COUNT * 3)
    const seed = new Float32Array(SNOW_COUNT)
    for (let i = 0; i < SNOW_COUNT; i++) {
      pos.set([Math.random() * BOX, Math.random() * HEIGHT, Math.random() * BOX], i * 3)
      seed[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [])

  useFrame(({ clock }) => {
    const o = obj.current
    const m = mat.current
    if (!o || !m) return
    const on = skyState.snow > 0.01
    o.visible = on
    if (!on) return
    m.uniforms.uTime.value = clock.elapsedTime
    m.uniforms.uIntensity.value = skyState.snow
    m.uniforms.uCenter.value.copy(camera.position)
    // point size in pixels scales with the canvas height so flakes look the same at any resolution
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 50
    m.uniforms.uScale.value = (size.height * dpr * 0.5) / Math.tan(THREE.MathUtils.degToRad(fov) / 2)
    m.uniforms.uColor.value.set('#ffffff').lerp(skyState.grey, 0.15).multiplyScalar(0.35 + 0.65 * skyState.dayness)
    m.uniforms.uAlpha.value = 0.9
  })

  return (
    <points ref={obj} geometry={geo} frustumCulled={false} visible={false}>
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={snowVertex}
        fragmentShader={snowFragment}
        transparent
        depthWrite={false}
        fog={false}
      />
    </points>
  )
}

export function Weather() {
  return (
    <>
      <Rain />
      <Snow />
    </>
  )
}
