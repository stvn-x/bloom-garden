import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Scene } from './scene/scene'
import { Hud } from './ui/hud'
import { TimeSwitcher } from './ui/time-switcher'

// OWNER: Person A. Frozen after setup — do not add feature code here.
// Each feature lives in its own file under src/scene (see README).
export function App() {
  return (
    <>
      <Hud />
      <TimeSwitcher />
      <Canvas shadows camera={{ position: [7, 5, 9], fov: 50 }} dpr={[1, 2]}>
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
        <OrbitControls
          enablePan={false}
          minDistance={4}
          maxDistance={22}
          maxPolarAngle={Math.PI / 2.1}
          target={[0, 1, 0]}
        />
      </Canvas>
    </>
  )
}
