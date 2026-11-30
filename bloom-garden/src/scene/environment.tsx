import { Environment, Sky, SoftShadows } from '@react-three/drei'

// OWNER: Person A. HDRI lighting, sky, sun + soft shadows.
// Phase 2: swap the preset HDRI for a downloaded Poly Haven HDR and tune exposure.
export function SceneEnvironment() {
  return (
    <>
      <SoftShadows size={25} samples={10} focus={0.9} />
      <Sky sunPosition={[12, 9, 6]} turbidity={6} rayleigh={1} />
      <Environment preset="park" />
      <hemisphereLight args={['#bfe3ff', '#4a5a36', 0.5]} />
      <directionalLight
        castShadow
        position={[12, 14, 6]}
        intensity={1.7}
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
