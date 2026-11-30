import { EffectComposer, Bloom, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

// OWNER: Person A. Post-processing: ambient occlusion + soft bloom + filmic tone mapping.
// EffectComposer takes over tone mapping from the renderer, so ACES is applied here.
export function Post() {
  return (
    <EffectComposer multisampling={0}>
      <N8AO aoRadius={1.2} distanceFalloff={1} intensity={2.2} quality="medium" />
      <Bloom intensity={0.35} luminanceThreshold={0.85} luminanceSmoothing={0.2} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
