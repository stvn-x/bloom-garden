// OWNER: Person A. Static props: trees, bridge, lotus, fountain base.
// Load CC0 GLTF (Quaternius / Kenney nature) with useGLTF and place them.
// The placeholder box below just proves lighting + shadows work — delete it when real props land.
export function Props() {
  return (
    <mesh position={[0, 1, 0]} castShadow>
      <boxGeometry args={[1, 2, 1]} />
      <meshStandardMaterial color="#8a6b45" />
    </mesh>
  )
}
