import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Scene } from './scene/scene'
import { FirstPerson } from './scene/first-person'
import { usePlayer } from './state/player'
import { Hud } from './ui/hud'
import { TimeSwitcher } from './ui/time-switcher'

// OWNER: Person A. Frozen after setup — do not add feature code here.
// Each feature lives in its own file under src/scene (see README).
export function App() {
  const walking = usePlayer((s) => s.walking)
  return (
    <>
      <Hud />
      <TimeSwitcher />
      <Canvas shadows camera={{ position: [7, 5, 9], fov: 50 }} dpr={[1, 2]}>
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
        {/* Walk mode (Person B) swaps the orbit camera for a first-person one */}
        {walking ? (
          <FirstPerson />
        ) : (
          <OrbitControls
            enablePan={false}
            minDistance={4}
            maxDistance={22}
            maxPolarAngle={Math.PI / 2.1}
            target={[0, 1, 0]}
          />
        )}
      </Canvas>
    </>
  )
}
