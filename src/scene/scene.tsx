import { SceneEnvironment } from './environment'
import { Ground } from './ground'
import { Props } from './props'
import { Foliage } from './foliage'
import { Water } from './water'
import { Fountain } from './fountain'
import { Leaves } from './leaves'
import { Butterflies } from './butterflies'
import { PlantGrower } from './plant-grower'

// OWNER: Person A (composition). Add a component here only when a new file is agreed.
export function Scene() {
  return (
    <group>
      {/* Person A */}
      <SceneEnvironment />
      <Ground />
      <Props />
      <Foliage />
      {/* Person B */}
      <Water />
      <Fountain />
      <Leaves />
      <Butterflies />
      <PlantGrower />
    </group>
  )
}
