import { SceneEnvironment } from './environment'
import { Ground } from './ground'
import { Props } from './props'
import { Foliage } from './foliage'
import { Water } from './water'
import { Fountain } from './fountain'
import { Leaves } from './leaves'
import { Butterflies } from './butterflies'
import { PlantGrower } from './plant-grower'
import { Post } from './post'
import { SkyDecor } from './sky'
import { Fireflies } from './fireflies'
import { Weather } from './weather'

// OWNER: Person A (composition). Add a component here only when a new file is agreed.
export function Scene() {
  return (
    <group>
      {/* Person A */}
      <SceneEnvironment />
      <Ground />
      <Props />
      <Foliage />
      <SkyDecor />
      <Fireflies />
      <Weather />
      {/* Person B */}
      <Water />
      <Fountain />
      <Leaves />
      <Butterflies />
      <PlantGrower />
      <Post />
    </group>
  )
}
