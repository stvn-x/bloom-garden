// OWNER: Person A. Static props: trees, bridge, lotus, fountain base.
// Built from primitives so nothing can fail to load. Swap in CC0 GLTFs (Quaternius/Kenney)
// later via useGLTF, keeping these as the fallback.

const POND: [number, number, number] = [-2, 0, 4]
const FOUNTAIN: [number, number, number] = [3, 0, -1]

function Tree({ position, scale = 1, hue = '#3f7a35' }: { position: [number, number, number]; scale?: number; hue?: string }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.18, 0.3, 2.2, 8]} />
        <meshStandardMaterial color="#6b4a2b" roughness={1} />
      </mesh>
      <mesh position={[0, 2.8, 0]} castShadow>
        <icosahedronGeometry args={[1.3, 1]} />
        <meshStandardMaterial color={hue} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.7, 2.3, 0.3]} castShadow>
        <icosahedronGeometry args={[0.9, 1]} />
        <meshStandardMaterial color={hue} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[-0.6, 3.3, -0.3]} castShadow>
        <icosahedronGeometry args={[0.85, 1]} />
        <meshStandardMaterial color={hue} roughness={0.9} flatShading />
      </mesh>
    </group>
  )
}

function Bridge() {
  // Arched footbridge spanning the pond along x, centered on the pond.
  const planks = Array.from({ length: 9 }, (_, i) => i)
  return (
    <group position={[POND[0], 0, POND[2]]}>
      {planks.map((i) => {
        const t = i / (planks.length - 1) // 0..1
        const x = (t - 0.5) * 4.4
        const y = 0.35 + Math.sin(t * Math.PI) * 0.45
        const tilt = Math.cos(t * Math.PI) * 0.35
        return (
          <mesh key={i} position={[x, y, 0]} rotation={[0, 0, tilt]} castShadow receiveShadow>
            <boxGeometry args={[0.55, 0.1, 1.2]} />
            <meshStandardMaterial color="#9b7446" roughness={0.9} />
          </mesh>
        )
      })}
      {[-0.62, 0.62].map((z) => (
        <mesh key={z} position={[0, 0.95, z]} castShadow>
          <boxGeometry args={[4.4, 0.06, 0.06]} />
          <meshStandardMaterial color="#7d5a33" roughness={0.9} />
        </mesh>
      ))}
      {[-2, -1, 0, 1, 2].flatMap((x) =>
        [-0.62, 0.62].map((z) => (
          <mesh key={`${x}${z}`} position={[x * 1, 0.62 + Math.sin(((x + 2.2) / 4.4) * Math.PI) * 0.4, z]} castShadow>
            <boxGeometry args={[0.07, 0.6, 0.07]} />
            <meshStandardMaterial color="#7d5a33" roughness={0.9} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Lotus({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <circleGeometry args={[0.42, 20]} />
        <meshStandardMaterial color="#3f8f3a" roughness={0.6} side={2} />
      </mesh>
      {Math.abs(position[0]) % 2 > 1 && (
        <mesh position={[0, 0.1, 0]} castShadow>
          <coneGeometry args={[0.14, 0.22, 8]} />
          <meshStandardMaterial color="#f4a6c8" roughness={0.5} />
        </mesh>
      )}
    </group>
  )
}

function FountainBase() {
  return (
    <group position={FOUNTAIN}>
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.6, 1.8, 0.4, 32]} />
        <meshStandardMaterial color="#b9b6ae" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.35, 1.35, 0.1, 32]} />
        <meshStandardMaterial color="#3d6f8a" roughness={0.2} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.3, 1.0, 16]} />
        <meshStandardMaterial color="#b9b6ae" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.25, 0.18, 24]} />
        <meshStandardMaterial color="#b9b6ae" roughness={0.85} />
      </mesh>
    </group>
  )
}

function Rock({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <mesh position={position} scale={scale} castShadow receiveShadow>
      <dodecahedronGeometry args={[0.5, 0]} />
      <meshStandardMaterial color="#8a8a82" roughness={1} flatShading />
    </mesh>
  )
}

export function Props() {
  const [px, , pz] = POND
  return (
    <group>
      <Tree position={[-8, 0, -5]} scale={1.3} />
      <Tree position={[7, 0, -7]} scale={1.1} hue="#4a8a3a" />
      <Tree position={[-6, 0, 8]} scale={1.0} hue="#376c30" />
      <Tree position={[9, 0, 5]} scale={1.2} />
      <Tree position={[0, 0, -9]} scale={1.4} hue="#4a8a3a" />

      <Bridge />
      <Lotus position={[px - 1.2, 0.06, pz + 1.3]} />
      <Lotus position={[px + 1.4, 0.06, pz + 1.0]} scale={0.8} />
      <Lotus position={[px + 0.5, 0.06, pz - 1.6]} scale={1.1} />
      <Lotus position={[px - 1.6, 0.06, pz - 1.0]} scale={0.7} />

      <FountainBase />

      <Rock position={[px + 3.2, 0.2, pz + 0.5]} scale={0.8} />
      <Rock position={[px - 3.0, 0.15, pz - 0.8]} scale={0.6} />
      <Rock position={[5.5, 0.2, 2.5]} scale={1} />
    </group>
  )
}
