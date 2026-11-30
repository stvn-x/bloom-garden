import { Suspense, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, SoftShadows } from '@react-three/drei'
import { useGarden } from '../state/store'
import { MODE_HOUR, skyState, updateSky, useTimeOfDay } from './sky-state'
import { SkyDome } from './sky-dome'

// OWNER: Person A. Sky, sun/moon light, fog, HDRI and the day/dusk/dawn/night cycle.
// Switching mode animates `hour` forward to the target, so the sun/moon/sky move naturally.

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export function SceneEnvironment() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  const sunRef = useRef<THREE.DirectionalLight>(null)
  const hemiRef = useRef<THREE.HemisphereLight>(null)
  const fogRef = useRef<THREE.Fog>(null)
  const tr = useRef({
    mode: useTimeOfDay.getState().mode,
    from: skyState.hour,
    total: 0,
    elapsed: 0,
    dur: 1,
  })

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping
  }, [gl])

  // Keep the old "Toggle dusk" HUD button working: it flips between day and dusk.
  useEffect(
    () =>
      useGarden.subscribe((s, prev) => {
        if (s.dusk !== prev.dusk) useTimeOfDay.getState().setMode(s.dusk ? 'dusk' : 'day')
      }),
    [],
  )

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1)
    const t = tr.current
    const mode = useTimeOfDay.getState().mode

    if (mode !== t.mode) {
      t.mode = mode
      t.from = skyState.hour
      t.total = (((MODE_HOUR[mode] - t.from) % 24) + 24) % 24
      t.elapsed = 0
      t.dur = THREE.MathUtils.clamp(t.total * 0.4, 2.2, 6)
    }
    if (t.total > 0.001) {
      t.elapsed = Math.min(t.dur, t.elapsed + dt)
      const done = t.elapsed >= t.dur
      updateSky(done ? MODE_HOUR[mode] : t.from + t.total * easeInOut(t.elapsed / t.dur))
      if (done) t.total = 0
    } else {
      updateSky(MODE_HOUR[mode])
    }

    // Directional light: the sun above the horizon, the moon below it.
    const sun = sunRef.current
    if (sun) {
      const dir = skyState.elev >= 0 ? skyState.sunDir : skyState.moonDir
      sun.position.copy(dir).multiplyScalar(26)
      sun.color.copy(skyState.light)
      sun.intensity = skyState.sunLightI + skyState.moonLightI
    }

    const hemi = hemiRef.current
    if (hemi) {
      hemi.color.copy(skyState.hemiSky)
      hemi.groundColor.copy(skyState.hemiGround)
      hemi.intensity = skyState.hemiI
    }

    const fog = fogRef.current
    if (fog) fog.color.copy(skyState.fog)
    scene.environmentIntensity = skyState.env
    gl.toneMappingExposure = skyState.exposure
  })

  return (
    <>
      <fog ref={fogRef} attach="fog" args={['#6f7cc0', 40, 150]} />
      <SoftShadows size={25} samples={10} focus={0.9} />
      <SkyDome />
      {/* own Suspense: the HDRI downloads in the background instead of blanking the scene */}
      <Suspense fallback={null}>
        <Environment preset="park" />
      </Suspense>
      <hemisphereLight ref={hemiRef} args={['#bfe3ff', '#4a5a36', 0.4]} />
      <directionalLight
        ref={sunRef}
        castShadow
        position={[12, 14, 6]}
        color="#fff3d6"
        intensity={1.9}
        shadow-bias={-0.0004}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
      />
    </>
  )
}
