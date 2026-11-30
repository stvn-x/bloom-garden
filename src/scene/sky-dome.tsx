import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { skyState } from './sky-state'

// OWNER: Person A. Gradient sky dome: blue zenith -> warm horizon, with a sun glow lobe.
// Colors come from the time-of-day palette every frame.

const vertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uSunDir;
  uniform float uGlowAmt;
  uniform vec3 uGrey;
  uniform float uOvercast;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, 0.0, 1.0);
    // warm only in the lowest band; blue (mid -> zenith) above it
    vec3 mid = mix(uZenith, uHorizon, 0.1);
    vec3 col = mix(uHorizon, mid, smoothstep(0.0, 0.14, h));
    col = mix(col, uZenith, smoothstep(0.08, 0.5, h));

    float s = max(dot(d, uSunDir), 0.0);
    float band = pow(1.0 - h, 4.0);
    col += uGlow * (pow(s, 10.0) * 0.3 + pow(s, 48.0) * 0.6) * uGlowAmt * (0.3 + 0.7 * band);
    col += uGlow * pow(s, 2.0) * band * 0.3 * uGlowAmt;

    // bad weather washes the sky toward a flat grey
    col = mix(col, uGrey * (0.8 + 0.4 * h), uOvercast * 0.85);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

export function SkyDome() {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uGlowAmt: { value: 1 },
      uGrey: { value: new THREE.Color() },
      uOvercast: { value: 0 },
    }),
    [],
  )

  useFrame(() => {
    uniforms.uZenith.value.copy(skyState.zenith)
    uniforms.uHorizon.value.copy(skyState.horizon)
    uniforms.uGlow.value.copy(skyState.glow)
    uniforms.uSunDir.value.copy(skyState.sunDir)
    uniforms.uGrey.value.copy(skyState.grey)
    uniforms.uOvercast.value = skyState.overcast
    // glow strongest with the sun near the horizon, gone once it is well below
    const above = THREE.MathUtils.smoothstep(skyState.elev, -12, 0)
    uniforms.uGlowAmt.value = (0.55 + 0.6 * skyState.low) * above
  })

  return (
    <mesh renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[400, 48, 24]} />
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  )
}
