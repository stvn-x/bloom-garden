import * as THREE from 'three'
import { BRIDGES, bridgeFrame } from './river'

// Layout of the garden path: a loop round the garden (crossing the river on two
// small footbridges) with two spurs to the central bridge.

export const PATH_WIDTH = 1.1

const [central, south, north] = BRIDGES.map(bridgeFrame)

type P = [number, number]
// Starts and ends square onto a bridge, passing through the points between.
const run = (from: P, fromLead: P, via: P[], toLead: P, to: P) =>
  new THREE.CatmullRomCurve3(
    [from, fromLead, ...via, toLead, to].map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  )

// Where the spurs meet the loop.
const WEST_JOIN: P = [-7, 4]
const EAST_JOIN: P = [8, 3.2]

const CURVES = [
  // east side of the loop: south bridge -> north bridge
  run(south.end(1), south.end(1, 0.9), [[3, 9.1], [6.4, 7], EAST_JOIN, [9.3, -1], [9.4, -5]], north.end(1, 0.9), north.end(1)),
  // west side of the loop: north bridge -> south bridge
  run(north.end(-1), north.end(-1, 0.9), [[-0.6, -12], [-4.8, -10.3], [-8.6, -7.8], [-10.2, -4], [-9.8, 0.4], WEST_JOIN], south.end(-1, 0.9), south.end(-1)),
  // spurs from the central bridge out to the loop
  run(central.end(-1), central.end(-1, 0.8), [], [-5.8, 4.5], WEST_JOIN),
  run(central.end(1), central.end(1, 0.8), [[4.4, 3.4]], [6.2, 3.5], EAST_JOIN),
]

/** Each stretch of path as evenly spaced points, about 0.2 apart. */
export const PATH_RUNS = CURVES.map((c) => c.getSpacedPoints(Math.ceil(c.getLength() / 0.2)))

const SAMPLES = PATH_RUNS.flat()

/** Distance from (x, z) to the path's centre line. */
export function distanceToPath(x: number, z: number) {
  if (Math.abs(x) > 13 || z > 12 || z < -16) return Infinity
  let best = Infinity
  for (const p of SAMPLES) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2)
  return Math.sqrt(best)
}
