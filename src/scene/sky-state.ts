import * as THREE from 'three'
import { create } from 'zustand'

// OWNER: Person A. Time-of-day engine.
// A single `hour` (0..24) drives the sun/moon arc and a palette blend. Switching mode just
// animates `hour` forward to the mode's target, so every transition follows the natural cycle.

export type TimeMode = 'dawn' | 'day' | 'dusk' | 'night'

export const MODE_HOUR: Record<TimeMode, number> = {
  dawn: 6.6,
  day: 12,
  dusk: 17.4,
  night: 0,
}

export const useTimeOfDay = create<{ mode: TimeMode; setMode: (m: TimeMode) => void }>((set) => ({
  mode: 'dusk', // the garden starts at sunset
  setMode: (mode) => set({ mode }),
}))

const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// ---- Palettes ---------------------------------------------------------------

type PaletteDef = {
  zenith: string
  horizon: string
  glow: string
  fog: string
  hemiSky: string
  hemiGround: string
  light: string
  cloud: string
  env: number
  exposure: number
  hemiI: number
}

const NIGHT: PaletteDef = {
  zenith: '#070c2e', horizon: '#1d2c63', glow: '#4a5fb0', fog: '#18265a',
  hemiSky: '#3a52a8', hemiGround: '#10142a', light: '#8fa8ff', cloud: '#56669a',
  env: 0.08, exposure: 1.0, hemiI: 0.45,
}
const TWILIGHT_MORN: PaletteDef = {
  zenith: '#16206a', horizon: '#7a5a96', glow: '#c0709a', fog: '#4a4a86',
  hemiSky: '#5a68b8', hemiGround: '#1c1c34', light: '#b49ae0', cloud: '#9a86b8',
  env: 0.14, exposure: 1.0, hemiI: 0.45,
}
const DAWN: PaletteDef = {
  zenith: '#3f78d8', horizon: '#ffb488', glow: '#ff9866', fog: '#aab0d4',
  hemiSky: '#9ab8f0', hemiGround: '#5a5048', light: '#ffb88e', cloud: '#ffc8ae',
  env: 0.32, exposure: 0.95, hemiI: 0.5,
}
const DAY: PaletteDef = {
  zenith: '#1f6fe0', horizon: '#a8d4ff', glow: '#fff2cc', fog: '#bcdcf6',
  hemiSky: '#bfe3ff', hemiGround: '#4a5a36', light: '#fff3d6', cloud: '#ffffff',
  env: 0.7, exposure: 0.95, hemiI: 0.4,
}
// Sunset: blue upper sky, warm band at the horizon, blue-violet haze in the fog.
const DUSK: PaletteDef = {
  zenith: '#1d3a9e', horizon: '#ff8a5c', glow: '#ff7a3a', fog: '#6f7cc0',
  hemiSky: '#7c8ee0', hemiGround: '#3a3050', light: '#ff9455', cloud: '#ffae92',
  env: 0.3, exposure: 0.95, hemiI: 0.55,
}
const TWILIGHT_EVE: PaletteDef = {
  zenith: '#121a58', horizon: '#6a4a8e', glow: '#b8588a', fog: '#3a3e86',
  hemiSky: '#5060b8', hemiGround: '#1c1a34', light: '#9c8ad8', cloud: '#8672ac',
  env: 0.14, exposure: 1.0, hemiI: 0.48,
}

const KEYS: { h: number; p: PaletteDef }[] = [
  { h: 0, p: NIGHT },
  { h: 5.2, p: TWILIGHT_MORN },
  { h: 6.6, p: DAWN },
  { h: 12, p: DAY },
  { h: 17.4, p: DUSK },
  { h: 19.2, p: TWILIGHT_EVE },
  { h: 24, p: NIGHT },
]

const COLOR_FIELDS = ['zenith', 'horizon', 'glow', 'fog', 'hemiSky', 'hemiGround', 'light', 'cloud'] as const
const parsed = new Map<PaletteDef, Record<(typeof COLOR_FIELDS)[number], THREE.Color>>()
for (const k of KEYS) {
  if (parsed.has(k.p)) continue
  const o = {} as Record<(typeof COLOR_FIELDS)[number], THREE.Color>
  for (const f of COLOR_FIELDS) o[f] = new THREE.Color(k.p[f])
  parsed.set(k.p, o)
}

// ---- Shared, non-reactive sky state (mutated every frame) -------------------

export const skyState = {
  hour: MODE_HOUR[useTimeOfDay.getState().mode],
  elev: 0, // sun elevation, degrees
  sunDir: new THREE.Vector3(),
  moonDir: new THREE.Vector3(),
  zenith: new THREE.Color(),
  horizon: new THREE.Color(),
  glow: new THREE.Color(),
  fog: new THREE.Color(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  light: new THREE.Color(),
  cloud: new THREE.Color(),
  env: 0.5,
  exposure: 1,
  hemiI: 0.4,
  sunLightI: 0,
  moonLightI: 0,
  stars: 0,
  fireflies: 0,
  low: 0, // 0 = sun high, 1 = sun at the horizon (warm, big, glowy)
}

const MAX_ELEV = 55 // degrees at noon

export function sunDirection(hour: number, out = new THREE.Vector3()) {
  const e = THREE.MathUtils.degToRad(MAX_ELEV * Math.sin((Math.PI * (hour - 6)) / 12))
  // rises behind the default camera (+x,+z) and sets in front of it (-x,-z)
  const a = THREE.MathUtils.degToRad(40 + (hour - 6) * 15)
  return out.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a))
}

export function updateSky(hourIn: number) {
  const hour = ((hourIn % 24) + 24) % 24
  skyState.hour = hour

  let i = 0
  while (i < KEYS.length - 2 && hour >= KEYS[i + 1].h) i++
  const k0 = KEYS[i]
  const k1 = KEYS[i + 1]
  const f = smooth(0, 1, (hour - k0.h) / (k1.h - k0.h))
  const c0 = parsed.get(k0.p)!
  const c1 = parsed.get(k1.p)!
  for (const name of COLOR_FIELDS) skyState[name].lerpColors(c0[name], c1[name], f)
  skyState.env = THREE.MathUtils.lerp(k0.p.env, k1.p.env, f)
  skyState.exposure = THREE.MathUtils.lerp(k0.p.exposure, k1.p.exposure, f)
  skyState.hemiI = THREE.MathUtils.lerp(k0.p.hemiI, k1.p.hemiI, f)

  sunDirection(hour, skyState.sunDir)
  skyState.moonDir.copy(skyState.sunDir).negate()
  const elev = THREE.MathUtils.radToDeg(Math.asin(skyState.sunDir.y))
  skyState.elev = elev

  skyState.sunLightI = smooth(-3, 4, elev) * THREE.MathUtils.lerp(0.8, 1.9, smooth(0, 35, elev))
  skyState.moonLightI = 0.45 * smooth(-3, 4, -elev)
  skyState.stars = THREE.MathUtils.clamp((-elev - 3) / 10, 0, 1)
  skyState.fireflies = 1 - smooth(2, 16, elev)
  skyState.low = 1 - smooth(0, 25, elev)
}
updateSky(skyState.hour)

// ---- Procedural canvas textures (no downloads, can't fail) -----------------

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Soft round glow — fireflies, halos and stars. */
export function makeGlowTexture() {
  return canvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  })
}

/** Solid bright disc with a thin soft edge — the sun itself. */
export function makeSunDiscTexture() {
  return canvasTexture(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.5, 'rgba(255,255,255,1)')
    g.addColorStop(0.62, 'rgba(255,255,255,0.7)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  })
}

/** Moon disc with soft craters. */
export function makeMoonTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.save()
    ctx.beginPath()
    ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2)
    ctx.clip()
    const base = ctx.createRadialGradient(s * 0.42, s * 0.4, 0, s / 2, s / 2, s * 0.45)
    base.addColorStop(0, '#fffdf0')
    base.addColorStop(1, '#d9dcea')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2
      const d = Math.random() * s * 0.33
      const r = s * (0.02 + Math.random() * 0.06)
      const x = s / 2 + Math.cos(a) * d
      const y = s / 2 + Math.sin(a) * d
      const c = ctx.createRadialGradient(x, y, 0, x, y, r)
      c.addColorStop(0, 'rgba(120,128,160,0.38)')
      c.addColorStop(1, 'rgba(120,128,160,0)')
      ctx.fillStyle = c
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    ctx.restore()
  })
}

/** Clean cumulus: round puffs on a flat base, soft blue-grey underside. Tinted per-sprite. */
export function makeCloudTexture() {
  return canvasTexture(512, (ctx, s) => {
    const base = s * 0.7
    const puff = (cx: number, rr: number) => {
      const cy = base - rr * 0.78
      const g = ctx.createRadialGradient(cx - rr * 0.2, cy - rr * 0.4, 0, cx, cy, rr)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.8, '#f8faff')
      g.addColorStop(1, 'rgba(248,250,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2)
    }
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      puff(s * (0.16 + 0.68 * t), s * (0.07 + 0.1 * Math.sin(t * Math.PI)) * (0.85 + Math.random() * 0.3))
    }
    for (let i = 0; i < 4; i++) puff(s * (0.3 + 0.4 * Math.random()), s * (0.09 + Math.random() * 0.05))

    // flat, softly faded base
    ctx.globalCompositeOperation = 'destination-out'
    const cut = ctx.createLinearGradient(0, base - s * 0.05, 0, base + s * 0.02)
    cut.addColorStop(0, 'rgba(0,0,0,0)')
    cut.addColorStop(1, 'rgba(0,0,0,1)')
    ctx.fillStyle = cut
    ctx.fillRect(0, base - s * 0.05, s, s)

    // shaded underside
    ctx.globalCompositeOperation = 'source-atop'
    const shade = ctx.createLinearGradient(0, base - s * 0.22, 0, base)
    shade.addColorStop(0, 'rgba(150,168,205,0)')
    shade.addColorStop(1, 'rgba(150,168,205,0.5)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, s, s)
  })
}

/** Radiating streaks around a bright core — the sun's rays. */
export function makeSunRaysTexture() {
  return canvasTexture(512, (ctx, s) => {
    ctx.translate(s / 2, s / 2)
    const spokes = 28
    for (let i = 0; i < spokes; i++) {
      ctx.save()
      ctx.rotate((i / spokes) * Math.PI * 2 + Math.random() * 0.08)
      const len = s * (0.28 + Math.random() * 0.22)
      const w = 4 + Math.random() * 9
      const g = ctx.createLinearGradient(0, 0, len, 0)
      g.addColorStop(0, 'rgba(255,255,255,0.55)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, -w)
      ctx.lineTo(len, 0)
      ctx.lineTo(0, w)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  })
}

/** Vertical shaft: bright at the top (sun side), fading down, soft edges. */
export function makeBeamTexture() {
  return canvasTexture(128, (ctx, s) => {
    const v = ctx.createLinearGradient(0, 0, 0, s)
    v.addColorStop(0, 'rgba(255,255,255,1)')
    v.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = v
    ctx.fillRect(0, 0, s, s)
    ctx.globalCompositeOperation = 'destination-in'
    const h = ctx.createLinearGradient(0, 0, s, 0)
    h.addColorStop(0, 'rgba(0,0,0,0)')
    h.addColorStop(0.5, 'rgba(0,0,0,1)')
    h.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = h
    ctx.fillRect(0, 0, s, s)
  })
}
