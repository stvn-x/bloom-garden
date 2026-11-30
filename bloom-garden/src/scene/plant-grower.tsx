import { useGarden } from '../state/store'

// OWNER: Person B. Reads planted seeds from the store and grows each one.
// On "Plant seed" a seed is added; animate scale + branches/leaves over a few seconds.
// Phase 1: a simple recursive/animated plant. Phase 2: nicer GLTF or L-system.
export function PlantGrower() {
  const seeds = useGarden((s) => s.seeds)
  return (
    <group>
      {seeds.map((seed) => (
        // TODO (Person B): replace with an animated growing plant at seed.position
        <mesh key={seed.id} position={seed.position} castShadow>
          <coneGeometry args={[0.15, 0.4, 6]} />
          <meshStandardMaterial color="#6aa84f" />
        </mesh>
      ))}
    </group>
  )
}
