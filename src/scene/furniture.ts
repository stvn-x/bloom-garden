// Where the benches and bird fountains stand, shared with the grass, planting
// rules, lamps and birds.

// [x, z, facing x, facing z]: beside the path, looking into the garden
export const BENCHES: [number, number, number, number][] = [
  [-5.8, -11.0, 0.46, 0.89],
  [-11.4, -2.4, 1.0, 0],
  [-8.1, 4.4, 0.72, -0.69],
  [10.5, -1.7, -0.99, -0.13],
  [8.6, -9.0, -0.82, 0.57],
  [2.8, 10.3, -0.19, -0.98],
]

export const BIRD_FOUNTAINS: [number, number][] = [
  [4.5, 1.2],
  [-5.6, 0.6],
  [-3, -7.5],
]

export const BOWL = { rimY: 0.78, rim: 0.31, waterY: 0.763 }

// Three places round each bowl where a bird can stand and drink, facing the water.
export const DRINK_SPOTS = BIRD_FOUNTAINS.flatMap(([x, z], fountain) =>
  [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + fountain + 0.4
    return {
      x: x + Math.cos(a) * BOWL.rim,
      z: z + Math.sin(a) * BOWL.rim,
      yaw: Math.atan2(Math.cos(a), Math.sin(a)), // birds face -Z
    }
  }),
)

export function blockedByFurniture(x: number, z: number, pad: number) {
  if (BIRD_FOUNTAINS.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 0.35 + pad)) return true
  return BENCHES.some(([bx, bz, fx, fz]) => {
    const dx = x - bx
    const dz = z - bz
    return Math.abs(dx * fz - dz * fx) < 0.82 + pad && Math.abs(dx * fx + dz * fz) < 0.34 + pad
  })
}
