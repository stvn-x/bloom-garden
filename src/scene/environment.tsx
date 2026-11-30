import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { Environment, Sky, SoftShadows } from '@react-three/drei'

// OWNER: Person A. HDRI lighting, sky, sun + soft shadows.
// Phase 2: swap the preset HDRI for a downloaded Poly Haven HDR and tune exposure.
export function SceneEnvironment() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const prev = gl.toneMappingExposure
    gl.toneMapping = THREE.ACESFilmicToneMapping
    gl.toneMappingExposure = 0.95
    return () => {
      gl.toneMappingExposure = prev
    }
  }, [gl])

  return (
    <>
      <fog attach="fog" args={['#cfe6f2', 28, 62]} />
      <SoftShadows size={25} samples={10} focus={0.9} />
      <Sky sunPosition={[12, 9, 6]} turbidity={5} rayleigh={1.2} />
      <Environment preset="park" environmentIntensity={0.7} />
      <hemisphereLight args={['#bfe3ff', '#4a5a36', 0.4]} />
      <directionalLight
        castShadow
        position={[12, 14, 6]}
        color="#fff3d6"
        intensity={1.9}
        shadow-bias={-0.0004}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
      />
    </>
  )
}
