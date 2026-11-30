// OWNER: Person A. Terrain.
// Phase 2: replace the flat material with a tiled grass texture (Poly Haven) + a low-poly terrain mesh.
export function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[60, 60]} />
      <meshStandardMaterial color="#6f8a3f" roughness={1} />
    </mesh>
  )
}
