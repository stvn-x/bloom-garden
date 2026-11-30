import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundY, mulberry32 } from './nature'

// OWNER: Person C (ambient life), rendered from Person A's props.tsx.
// Natural procedural trees built like real ones:
//   oak  - flared, bent trunk -> limbs -> branches -> twigs, with leaf sprigs at the twig tips
//   pine - tall trunk with whorls of drooping branches covered in needle sprigs
// All wood of a tree is merged into one mesh and all its leaves into one instanced mesh,
// so each tree is two draw calls. Textures are drawn in code, so nothing can fail to load.
// Branches also expose "perches" (world positions on top of a branch) for birds and the owl.

// `backdrop` trees are the woodland around the garden: lighter to draw, and the
// birds and squirrels don't live in them.
export type TreeSpec = { x: number; z: number; scale: number; kind: 'oak' | 'pine'; hue?: string; backdrop?: boolean }

export const TREE_SPECS: TreeSpec[] = [
  { x: -8, z: -5, scale: 1.3, kind: 'oak' },
  { x: 7, z: -7, scale: 1.1, kind: 'pine' },
  { x: -6, z: 8, scale: 1.0, kind: 'pine' },
  { x: 9, z: 5, scale: 1.2, kind: 'oak' },
  { x: 0, z: -9, scale: 1.4, kind: 'oak', hue: '#4f8a3a' },
  // woodland ring; kept sparse and distant on the side the camera starts from
  ...backdrop([
    [-13, -9, 1.1, 'oak'], [-5, -14, 1.0, 'pine'], [-11, -15, 1.2, 'pine'], [-16, -1, 1.15, 'oak'],
    [-14, 4, 0.9, 'pine'], [14, -2, 1.0, 'pine'], [15, 5, 1.1, 'oak'], [-1, -16, 1.2, 'oak'],
    [-3, 16, 1.0, 'oak'], [14, -8, 0.95, 'oak'],
    [-23, -8, 1.4, 'pine'], [-19, -19, 1.5, 'oak'], [-8, -24, 1.3, 'pine'], [6, -25, 1.4, 'oak'],
    [23, -11, 1.3, 'pine'], [25, 3, 1.5, 'oak'], [21, 17, 1.2, 'pine'], [3, 27, 1.3, 'pine'],
    [-12, 23, 1.4, 'oak'], [-25, 6, 1.3, 'oak'],
  ]),
]

function backdrop(list: [number, number, number, TreeSpec['kind']][]): TreeSpec[] {
  return list.map(([x, z, scale, kind]) => ({ x, z, scale, kind, backdrop: true }))
}

export type Perch = {
  pos: THREE.Vector3 // world position on top of the branch
  yaw: number // facing across the branch (forward is -z)
  radius: number // branch thickness there (world units)
  tree: number
  level: number // 1 = big limb, 2 = branch
}

// ---------- shared textures & materials ----------

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function drawLeaf(ctx: CanvasRenderingContext2D, len: number, width: number, color: string, vein: string) {
  // pointed oval leaf from (0,0) along +y
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(width, len * 0.25, width * 0.9, len * 0.75, 0, len)
  ctx.bezierCurveTo(-width * 0.9, len * 0.75, -width, len * 0.25, 0, 0)
  ctx.fill()
  // light/dark halves read as a slight fold
  ctx.fillStyle = 'rgba(0,0,0,0.12)'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(width, len * 0.25, width * 0.9, len * 0.75, 0, len)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = vein
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, len * 0.95)
  ctx.stroke()
}

let assets: ReturnType<typeof makeAssets> | null = null
function getAssets() {
  return (assets ??= makeAssets())
}

function makeAssets() {
  const rand = mulberry32(31)

  const bark = canvasTexture(128, 256, (ctx) => {
    ctx.fillStyle = '#5b4636'
    ctx.fillRect(0, 0, 128, 256)
    for (let i = 0; i < 260; i++) {
      const x = rand() * 128
      const dark = rand() > 0.4
      ctx.strokeStyle = dark ? `rgba(28,18,10,${0.25 + rand() * 0.4})` : `rgba(150,128,105,${0.15 + rand() * 0.25})`
      ctx.lineWidth = 1 + rand() * 3
      ctx.beginPath()
      let y = rand() * 256
      ctx.moveTo(x, y)
      const len = 30 + rand() * 120
      for (let k = 0; k < 6; k++) {
        y += len / 6
        ctx.lineTo(x + (rand() - 0.5) * 6, y)
      }
      ctx.stroke()
    }
  })
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping
  bark.repeat.set(2, 2)

  // Leaf sprigs: a thin twig with leaves alternating along it, several sprigs per card.
  const leaves = canvasTexture(256, 256, (ctx) => {
    for (let sprig = 0; sprig < 5; sprig++) {
      ctx.save()
      ctx.translate(128 + (rand() - 0.5) * 70, 128 + (rand() - 0.5) * 70)
      ctx.rotate(rand() * Math.PI * 2)
      const len = 70 + rand() * 40
      ctx.strokeStyle = '#4a3a22'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(0, -len / 2)
      ctx.lineTo(0, len / 2)
      ctx.stroke()
      const n = 9
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        ctx.save()
        ctx.translate(0, -len / 2 + t * len)
        const side = i % 2 ? 1 : -1
        ctx.rotate(side * (0.7 + rand() * 0.4) + Math.PI)
        const l = 26 + rand() * 12 - t * 6
        const h = 85 + rand() * 30
        const s = 38 + rand() * 22
        const li = 26 + rand() * 20
        drawLeaf(ctx, l, l * 0.32, `hsl(${h}, ${s}%, ${li}%)`, `hsla(${h}, 30%, ${li + 18}%, 0.6)`)
        ctx.restore()
      }
      // the tip leaf
      ctx.save()
      ctx.translate(0, len / 2)
      drawLeaf(ctx, 30, 10, `hsl(${95 + rand() * 20}, 50%, ${34 + rand() * 12}%)`, 'rgba(200,230,160,0.5)')
      ctx.restore()
      ctx.restore()
    }
  })

  const needles = canvasTexture(256, 256, (ctx) => {
    for (let sprig = 0; sprig < 6; sprig++) {
      const x0 = 50 + rand() * 156
      const y0 = 50 + rand() * 156
      const a0 = rand() * Math.PI * 2
      const half = 45 + rand() * 25
      ctx.strokeStyle = '#4a3828'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x0 - Math.cos(a0) * half, y0 - Math.sin(a0) * half)
      ctx.lineTo(x0 + Math.cos(a0) * half, y0 + Math.sin(a0) * half)
      ctx.stroke()
      for (let i = 0; i < 70; i++) {
        const t = rand() * 2 - 1
        const bx = x0 + Math.cos(a0) * t * half
        const by = y0 + Math.sin(a0) * t * half
        const a = a0 + (rand() > 0.5 ? 1 : -1) * (0.75 + rand() * 0.35)
        const len = 12 + rand() * 10
        ctx.strokeStyle = `hsl(${125 + rand() * 25}, ${28 + rand() * 20}%, ${20 + rand() * 18}%)`
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(bx, by)
        ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len)
        ctx.stroke()
      }
    }
  })

  return {
    card: new THREE.PlaneGeometry(1, 1),
    oakWood: new THREE.MeshStandardMaterial({ map: bark, color: '#a38d78', roughness: 1 }),
    pineWood: new THREE.MeshStandardMaterial({ map: bark, color: '#8a705c', roughness: 1 }),
    leafMat: new THREE.MeshStandardMaterial({ map: leaves, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }),
    needleMat: new THREE.MeshStandardMaterial({ map: needles, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }),
  }
}

// ---------- geometry helpers ----------

const UP = new THREE.Vector3(0, 1, 0)

function makeTrunk(rand: () => number, h: number, rTop: number, rBase: number, bendAmt: number) {
  const bx = rand() * 10
  const bz = rand() * 10
  const bend = (t: number) => [Math.sin(t * 2.2 + bx) * bendAmt * t, Math.cos(t * 1.7 + bz) * bendAmt * 0.8 * t] as const
  const g = new THREE.CylinderGeometry(rTop, rBase, h, 16, 12, true)
  g.translate(0, h / 2, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const t = y / h
    const flare = 1 + (Math.max(0, 0.2 - t) / 0.2) ** 2 * 0.7 // root flare
    const ridges = 1 + 0.05 * Math.sin(Math.atan2(z, x) * 6 + y * 2.5)
    const [ox, oz] = bend(t)
    p.setXYZ(i, x * flare * ridges + ox, y, z * flare * ridges + oz)
  }
  g.computeVertexNormals()
  return { geometry: g, bend }
}

function branchSegment(start: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number) {
  const g = new THREE.CylinderGeometry(r1, r0, len, r0 > 0.05 ? 8 : 5, 1, true)
  g.translate(0, len / 2, 0)
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir)
  g.applyMatrix4(new THREE.Matrix4().compose(start, q, new THREE.Vector3(1, 1, 1)))
  return g
}

function bendAway(dir: THREE.Vector3, angle: number, rand: () => number, lift: number) {
  const axis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(dir)
  if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0)
  axis.normalize()
  const d = dir.clone().applyAxisAngle(axis, angle)
  d.y += lift
  return d.normalize()
}

type LocalPerch = { pos: THREE.Vector3; yaw: number; radius: number; level: number }

function addPerches(out: LocalPerch[], start: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, level: number, rand: () => number) {
  if (Math.abs(dir.y) > 0.65 || r0 < 0.028) return
  for (const t of [0.35 + rand() * 0.1, 0.6 + rand() * 0.1]) {
    const r = r0 + (r1 - r0) * t
    const pos = start.clone().addScaledVector(dir, len * t)
    pos.y += r * 0.9
    // stand across the branch: forward is perpendicular to the branch's horizontal direction
    const side = rand() > 0.5 ? 1 : -1
    const fx = -dir.z * side
    const fz = dir.x * side
    out.push({ pos, yaw: Math.atan2(-fx, -fz), radius: r, level })
  }
}

function scatterCards(
  mesh: THREE.InstancedMesh,
  start: number,
  centers: THREE.Vector3[],
  perCluster: number,
  spread: number,
  canopyCenter: THREE.Vector3,
  rand: () => number,
  tint: THREE.Color,
  size: [number, number],
) {
  const dummy = new THREE.Object3D()
  const off = new THREE.Vector3()
  const out = new THREE.Vector3()
  const c = new THREE.Color()
  let i = start
  for (const center of centers) {
    for (let k = 0; k < perCluster; k++) {
      do off.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1)
      while (off.lengthSq() > 1)
      dummy.position.copy(center).addScaledVector(off, spread)
      out.subVectors(dummy.position, canopyCenter).normalize()
      // mostly face outward (lit like a real crown), with some randomness
      const n = out.clone().multiplyScalar(0.75).add(new THREE.Vector3(rand() - 0.5, rand() - 0.3, rand() - 0.5).multiplyScalar(0.8)).normalize()
      dummy.lookAt(dummy.position.x + n.x, dummy.position.y + n.y, dummy.position.z + n.z)
      dummy.rotateZ(rand() * Math.PI * 2)
      dummy.scale.setScalar(size[0] + rand() * (size[1] - size[0]))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      c.copy(tint).offsetHSL((rand() - 0.5) * 0.05, (rand() - 0.5) * 0.1, (rand() - 0.5) * 0.1 + out.y * 0.07)
      mesh.setColorAt(i, c)
      i++
    }
  }
  return i
}

// ---------- oak ----------

function buildOak(rand: () => number, hue: string, light: boolean) {
  const a = getAssets()
  const H = 2.2 + rand() * 0.4
  const trunk = makeTrunk(rand, H, 0.15, 0.3, 0.12)
  const wood: THREE.BufferGeometry[] = [trunk.geometry]
  const clusters: THREE.Vector3[] = []
  const perches: LocalPerch[] = []

  const grow = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, level: number) => {
    const r1 = Math.max(r0 * 0.55, 0.008)
    wood.push(branchSegment(start, dir, len, r0, r1))
    addPerches(perches, start, dir, len, r0, r1, level, rand)
    const end = start.clone().addScaledVector(dir, len)
    clusters.push(end)
    if (level === 3) return
    const n = level === 1 ? 3 : 2 + (rand() < 0.45 ? 1 : 0)
    for (let k = 0; k < n; k++) {
      const t = level === 1 ? 0.35 + ((k + rand() * 0.5) / n) * 0.6 : 0.4 + rand() * 0.55
      const s = start.clone().addScaledVector(dir, len * t)
      const nd = bendAway(dir, 0.5 + rand() * 0.5, rand, level === 2 ? 0.05 : 0.18)
      grow(s, nd, len * (0.5 + rand() * 0.2), (r0 + (r1 - r0) * t) * 0.72, level + 1)
    }
  }

  // main limbs from the upper trunk, plus a leader that continues the trunk
  const limbs = 5 + Math.floor(rand() * 2)
  for (let i = 0; i < limbs; i++) {
    const az = (i / limbs) * Math.PI * 2 + rand() * 0.5
    const elev = 0.35 + rand() * 0.5
    const t0 = 0.55 + rand() * 0.3
    const [ox, oz] = trunk.bend(t0)
    const dir = new THREE.Vector3(Math.cos(elev) * Math.cos(az), Math.sin(elev), Math.cos(elev) * Math.sin(az))
    grow(new THREE.Vector3(ox, H * t0, oz), dir, 1.25 + rand() * 0.45, 0.11, 1)
  }
  const [tx, tz] = trunk.bend(1)
  grow(new THREE.Vector3(tx, H, tz), new THREE.Vector3((rand() - 0.5) * 0.4, 1, (rand() - 0.5) * 0.4).normalize(), 1.1, 0.12, 1)

  const woodMesh = new THREE.Mesh(mergeGeometries(wood)!, a.oakWood)
  wood.forEach((g) => g.dispose())
  woodMesh.castShadow = woodMesh.receiveShadow = true

  const canopyCenter = clusters.reduce((s, c) => s.add(c), new THREE.Vector3()).divideScalar(clusters.length)
  canopyCenter.y -= 0.4
  const per = light ? 8 : 20
  const cards = new THREE.InstancedMesh(a.card, a.leafMat, clusters.length * per)
  const tint = new THREE.Color(hue).offsetHSL(0, -0.05, 0.42)
  cards.count = scatterCards(cards, 0, clusters, per, 0.42, canopyCenter, rand, tint, light ? [0.65, 0.95] : [0.4, 0.62])
  cards.castShadow = cards.receiveShadow = true

  return { parts: [woodMesh, cards], perches }
}

// ---------- pine ----------

function buildPine(rand: () => number, light: boolean) {
  const a = getAssets()
  const H = 4.6 + rand() * 0.6
  const trunk = makeTrunk(rand, H, 0.06, 0.24, 0.04)
  const wood: THREE.BufferGeometry[] = [trunk.geometry]
  const perches: LocalPerch[] = []
  const sprigs: { pos: THREE.Vector3; dir: THREE.Vector3; size: number }[] = []

  const tiers = 10
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1)
    const y = 1.0 + t * (H - 1.1)
    const R = 1.75 * Math.pow(1 - t, 0.9) + 0.22
    const [ox, oz] = trunk.bend(y / H)
    const n = 5 + Math.floor(rand() * 3)
    for (let b = 0; b < n; b++) {
      const az = (b / n) * Math.PI * 2 + rand() * 0.6 + k * 0.7
      const droop = -0.28 + t * 0.35 + (rand() - 0.5) * 0.1
      const dir = new THREE.Vector3(Math.cos(az), droop, Math.sin(az)).normalize()
      const len = R * (0.85 + rand() * 0.3)
      const start = new THREE.Vector3(ox, y, oz)
      const r0 = 0.045 * (1 - t) + 0.014
      wood.push(branchSegment(start, dir, len, r0, 0.008))
      if (k >= 1 && k <= 5) addPerches(perches, start, dir, len, r0, 0.008, 1, rand)
      const m = Math.round(len * (light ? 6 : 13)) + (light ? 2 : 3)
      for (let j = 0; j < m; j++) {
        const s = 0.12 + (j / m) * 0.9
        const pos = start.clone().addScaledVector(dir, len * s)
        pos.x += (rand() - 0.5) * 0.18
        pos.z += (rand() - 0.5) * 0.18
        pos.y += (rand() - 0.5) * 0.08 - s * 0.05
        sprigs.push({ pos, dir, size: (0.38 + rand() * 0.2) * (1 - s * 0.25) * (light ? 1.45 : 1) })
      }
    }
  }
  // crown tip
  const [tx, tz] = trunk.bend(1)
  for (let j = 0; j < 22; j++) {
    const pos = new THREE.Vector3(tx + (rand() - 0.5) * 0.25, H - 0.2 + rand() * 0.7, tz + (rand() - 0.5) * 0.25)
    sprigs.push({ pos, dir: new THREE.Vector3(rand() - 0.5, 0.5, rand() - 0.5).normalize(), size: 0.3 + rand() * 0.15 })
  }

  const woodMesh = new THREE.Mesh(mergeGeometries(wood)!, a.pineWood)
  wood.forEach((g) => g.dispose())
  woodMesh.castShadow = woodMesh.receiveShadow = true

  const cards = new THREE.InstancedMesh(a.card, a.needleMat, sprigs.length)
  const dummy = new THREE.Object3D()
  const c = new THREE.Color()
  const tint = new THREE.Color('#a9c98f')
  sprigs.forEach(({ pos, dir, size }, i) => {
    const n = new THREE.Vector3(dir.x * 0.5 + (rand() - 0.5) * 0.4, 0.9, dir.z * 0.5 + (rand() - 0.5) * 0.4).normalize()
    dummy.position.copy(pos)
    dummy.lookAt(pos.x + n.x, pos.y + n.y, pos.z + n.z)
    dummy.rotateZ(rand() * Math.PI * 2)
    dummy.scale.setScalar(size)
    dummy.updateMatrix()
    cards.setMatrixAt(i, dummy.matrix)
    cards.setColorAt(i, c.copy(tint).offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.12))
  })
  cards.castShadow = cards.receiveShadow = true

  return { parts: [woodMesh, cards], perches }
}

// ---------- cache + public API ----------

type Built = { group: THREE.Group; perches: Perch[] }
const built = new Map<number, Built>()

export function getTree(index: number): Built {
  const hit = built.get(index)
  if (hit) return hit
  const spec = TREE_SPECS[index]
  const rand = mulberry32(Math.round(spec.x * 131 + spec.z * 977) + 17)
  const light = !!spec.backdrop
  const { parts, perches } = spec.kind === 'pine' ? buildPine(rand, light) : buildOak(rand, spec.hue ?? '#3f7a35', light)
  // beyond the sun's shadow area there is nothing to gain from casting shadows
  if (Math.hypot(spec.x, spec.z) > 18) parts.forEach((p) => (p.castShadow = p.receiveShadow = false))
  const group = new THREE.Group()
  const base = new THREE.Vector3(spec.x, groundY(spec.x, spec.z), spec.z)
  group.position.copy(base)
  group.scale.setScalar(spec.scale)
  group.add(...parts)
  const result: Built = {
    group,
    perches: (light ? [] : perches).map((p) => ({
      pos: p.pos.clone().multiplyScalar(spec.scale).add(base),
      yaw: p.yaw,
      radius: p.radius * spec.scale,
      tree: index,
      level: p.level,
    })),
  }
  built.set(index, result)
  return result
}

let perchList: Perch[] | null = null
/** Every perch on every tree, in world space. */
export function allPerches() {
  return (perchList ??= TREE_SPECS.flatMap((_, i) => getTree(i).perches))
}

// Oaks near enough to the garden for their falling leaves to be seen.
const SHEDDING = TREE_SPECS.flatMap((t, i) => (t.kind === 'oak' && Math.hypot(t.x, t.z) < 19 ? [i] : []))
const crownMatrix = new THREE.Matrix4()

/** A random spot among the leaves of one of the oaks, in world space. */
export function crownPoint(out: THREE.Vector3) {
  const { group } = getTree(SHEDDING[Math.floor(Math.random() * SHEDDING.length)])
  const crown = group.children[1] as THREE.InstancedMesh
  crown.getMatrixAt(Math.floor(Math.random() * crown.count), crownMatrix)
  return out.setFromMatrixPosition(crownMatrix).multiplyScalar(group.scale.x).add(group.position)
}

const youngOaks: THREE.Group[] = []

/** An oak for planting. The caller positions and scales it; geometry is shared. */
export function makeYoungOak(id: number) {
  const kind = id % 3
  if (!youngOaks[kind]) {
    const group = new THREE.Group()
    group.add(...buildOak(mulberry32(400 + kind * 53), '#5a9a3c', true).parts)
    youngOaks[kind] = group
  }
  return youngOaks[kind].clone()
}

function TreeView({ index }: { index: number }) {
  const tree = useMemo(() => getTree(index), [index])
  return <primitive object={tree.group} />
}

export function Trees() {
  return (
    <group>
      {TREE_SPECS.map((_, i) => (
        <TreeView key={i} index={i} />
      ))}
    </group>
  )
}
