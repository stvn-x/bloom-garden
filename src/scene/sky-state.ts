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

interface TimeState {
  mode: TimeMode // last requested target
  seq: number // bumps on every request, so re-clicking the same mode still re-triggers
  phase: TimeMode // what the sky currently looks like (follows the orbit)
  playing: boolean // sun & moon orbit the planet
  speed: number // orbit speed multiplier
  setMode: (m: TimeMode) => void
  togglePlaying: () => void
  setSpeed: (s: number) => void
}

export const useTimeOfDay = create<TimeState>((set) => ({
  mode: 'dusk', // the garden starts at sunset
  seq: 0,
  phase: 'dusk',
  playing: false,
  speed: 1,
  setMode: (mode) => set((s) => ({ mode, seq: s.seq + 1 })),
  togglePlaying: () => set((s) => ({ playing: !s.playing })),
  setSpeed: (speed) => set({ speed }),
}))

/** One full day-night orbit in 90 s at 1x. */
export const HOURS_PER_SECOND = 24 / 90

export function phaseOfHour(hour: number): TimeMode {
  const h = ((hour % 24) + 24) % 24
  if (h >= 5 && h < 9) return 'dawn'
  if (h >= 9 && h < 16) return 'day'
  if (h >= 16 && h < 19.5) return 'dusk'
  return 'night'
}

// ---- Weather ------------------------------------------------------------------

export type Precip = 'clear' | 'rain' | 'snow'

export const useWeather = create<{
  precip: Precip
  fog: boolean
  togglePrecip: (p: 'rain' | 'snow') => void
  toggleFog: () => void
}>((set) => ({
  precip: 'clear',
  fog: false,
  togglePrecip: (p) => set((s) => ({ precip: s.precip === p ? 'clear' : p })),
  toggleFog: () => set((s) => ({ fog: !s.fog })),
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
  dayness: 1, // 0 = night .. 1 = bright day
  // weather (smoothed 0..1); other files read these
  rain: 0,
  snow: 0,
  fogAmt: 0,
  overcast: 0, // how much the weather hides the sun/stars and greys the sky
  grey: new THREE.Color(), // desaturated fog tone: what the sky turns toward in bad weather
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
  skyState.dayness = smooth(-4, 14, elev)
}
updateSky(skyState.hour)

const hsl = { h: 0, s: 0, l: 0 }

/** Smooth the weather toward the toggles and fold it into the time-of-day values. Call after updateSky. */
export function applyWeather(dt: number) {
  const w = useWeather.getState()
  const k = 1 - Math.exp(-Math.min(dt, 0.1) * 0.9)
  skyState.rain += ((w.precip === 'rain' ? 1 : 0) - skyState.rain) * k
  skyState.snow += ((w.precip === 'snow' ? 1 : 0) - skyState.snow) * k
  skyState.fogAmt += ((w.fog ? 1 : 0) - skyState.fogAmt) * k

  const o = Math.max(skyState.rain * 0.9, skyState.snow * 0.75, skyState.fogAmt * 0.6)
  skyState.overcast = o

  skyState.fog.getHSL(hsl)
  skyState.grey.setHSL(hsl.h, hsl.s * 0.25, hsl.l * 0.9)

  skyState.sunLightI *= 1 - 0.65 * o
  skyState.moonLightI *= 1 - 0.4 * o
  skyState.stars *= 1 - o
  skyState.fireflies *= 1 - 0.85 * o
  skyState.hemiI += 0.12 * o
  skyState.env *= 1 - 0.45 * o
}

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

/** Faint Milky Way band: soft blue-violet haze with a dense speckled core. */
export function makeMilkyWayTexture() {
  const w = 1024
  const h = 256
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * w
    const y = h / 2 + (Math.random() - 0.5) * h * 0.35
    const r = 30 + Math.random() * 70
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const warm = Math.random() > 0.6
    g.addColorStop(0, warm ? 'rgba(255,225,200,0.16)' : 'rgba(170,190,255,0.16)')
    g.addColorStop(1, 'rgba(120,140,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * w
    const y = h / 2 + (Math.random() + Math.random() - 1) * h * 0.22
    ctx.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.5})`
    ctx.fillRect(x, y, 1.4, 1.4)
  }
  // fade the band toward its edges so no hard border shows
  ctx.globalCompositeOperation = 'destination-in'
  const v = ctx.createLinearGradient(0, 0, 0, h)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(0.5, 'rgba(0,0,0,1)')
  v.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
  const hz = ctx.createLinearGradient(0, 0, w, 0)
  hz.addColorStop(0, 'rgba(0,0,0,0)')
  hz.addColorStop(0.2, 'rgba(0,0,0,1)')
  hz.addColorStop(0.8, 'rgba(0,0,0,1)')
  hz.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = hz
  ctx.fillRect(0, 0, w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Shooting-star streak: bright head on the right, tail fading to the left. */
export function makeStreakTexture() {
  const w = 256
  const h = 16
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, w, 0)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.8, 'rgba(200,220,255,0.55)')
  g.addColorStop(1, 'rgba(255,255,255,1)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, h / 2)
  ctx.lineTo(w * 0.97, 1)
  ctx.lineTo(w, h / 2)
  ctx.lineTo(w * 0.97, h - 1)
  ctx.closePath()
  ctx.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
