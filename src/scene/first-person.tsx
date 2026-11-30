import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { usePlayer } from '../state/player'
import { useGarden } from '../state/store'
import { footstep, unlockAudio, type Surface } from './footsteps'
import { BENCHES, blockedByFurniture } from './furniture'
import { distanceToPath } from './path'
import { LAMPS } from './pathway'
import { ROCKS } from './props'
import { BRIDGES, bridgeFrame, distanceToRiver } from './river'
import { groundHeight } from './terrain'
import { TREE_SPECS } from './trees'

// OWNER: Person B. Walk the garden in first person: mouse to look, WASD to move,
// Shift to run, Space to jump, E to sit on a bench. Sizes are in metres.

const EYE = 1.62
const SEATED_EYE = 1.22
const RADIUS = 0.28
const WALK = 1.4
const RUN = 3.4
const JUMP = 3.1 // about 0.5 m high
const GRAVITY = 9.8
const STEP_UP = 0.38
const LOOK = 0.0022

// ---------- the world, as the walker sees it ----------

type Circle = [number, number, number]
const SOLID: Circle[] = [
  [3, -1, 1.82], // the big fountain's basin
  ...TREE_SPECS.map((t): Circle => [t.x, t.z, 0.3 * t.scale]),
  ...LAMPS.map(([x, z]): Circle => [x, z, 0.08]),
  ...ROCKS.map(([x, z, s]): Circle => [x, z, 0.45 * s]),
]

const DECKS = BRIDGES.map(bridgeFrame)
const RISE = 0.7 // matches the bridge model in props.tsx

function deckAt(x: number, z: number) {
  for (const d of DECKS) {
    const dx = x - d.x
    const dz = z - d.z
    const across = dx * d.nx + dz * d.nz // along the walkway
    const side = -dx * d.nz + dz * d.nx
    if (Math.abs(across) <= d.length / 2 && Math.abs(side) <= 0.58) {
      return { top: 0.15 + Math.sin((across / d.length + 0.5) * Math.PI) * RISE, across, side, length: d.length }
    }
  }
  return null
}

function surfaceAt(x: number, z: number) {
  const deck = deckAt(x, z)
  return deck ? Math.max(deck.top, groundHeight(x, z)) : groundHeight(x, z)
}

function surfaceKind(x: number, z: number): Surface {
  if (deckAt(x, z)) return 'wood'
  return distanceToPath(x, z) < 0.55 ? 'stone' : 'grass'
}

function blocked(x: number, z: number, feet: number, grounded: boolean) {
  if (Math.hypot(x, z) > 33) return true
  const deck = deckAt(x, z)
  if (deck) {
    // the railings: you can only step on and off at the ends
    if (Math.abs(deck.side) > 0.48 && Math.abs(deck.across) < deck.length / 2 - 0.35) return true
  } else if (distanceToRiver(x, z) < -0.12) return true // no wading
  if (grounded && surfaceAt(x, z) - feet > STEP_UP) return true
  if (SOLID.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + RADIUS)) return true
  if (blockedByFurniture(x, z, 0.16)) return true
  return useGarden
    .getState()
    .seeds.some((s) => s.variant === 2 && Math.hypot(x - s.position[0], z - s.position[2]) < 0.15 + RADIUS)
}

// The bench you could sit on from here, and where along it.
function benchNear(x: number, z: number) {
  for (const [bx, bz, fx, fz] of BENCHES) {
    const dx = x - bx
    const dz = z - bz
    const front = dx * fx + dz * fz
    const along = dx * fz - dz * fx
    if (Math.hypot(dx, dz) < 1.5 && front > -0.1) return { bx, bz, fx, fz, along: THREE.MathUtils.clamp(along, -0.5, 0.5) }
  }
  return null
}

const angleTo = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from))
const ease = (t: number) => t * t * (3 - 2 * t)

type Move = { from: THREE.Vector3; to: THREE.Vector3; yawFrom: number; yawTo: number; pitchFrom: number; t: number; sit: boolean }

export function FirstPerson() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const keys = useRef(new Set<string>())
  const jumpPressed = useRef(false)
  const s = useMemo(() => {
    // start at the east end of the central bridge, looking across it
    const bridge = DECKS[0]
    const [x, z] = bridge.end(1, 1.4)
    return {
      pos: new THREE.Vector3(x, groundHeight(x, z), z),
      vel: new THREE.Vector3(),
      yaw: Math.atan2(-(bridge.x - x), -(bridge.z - z)),
      pitch: -0.08,
      grounded: true,
      stride: 0,
      bob: 0,
      speed: 0,
      dip: 0,
      seat: null as null | { yaw: number; stand: THREE.Vector3 },
      move: null as Move | null,
    }
  }, [])

  // Take over the camera, and give it back unchanged on the way out.
  useLayoutEffect(() => {
    const saved = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, near: camera.near }
    camera.fov = 66
    camera.near = 0.05
    camera.updateProjectionMatrix()
    return () => {
      camera.position.copy(saved.position)
      camera.quaternion.copy(saved.quaternion)
      camera.fov = saved.fov
      camera.near = saved.near
      camera.updateProjectionMatrix()
      if (document.pointerLockElement) document.exitPointerLock()
      usePlayer.getState().set({ locked: false, seated: false, prompt: null })
    }
  }, [camera])

  const toggleSeat = () => {
    if (s.move) return
    if (s.seat) {
      // stand up and step forward off the bench
      const to = s.seat.stand.clone()
      s.move = { from: s.pos.clone(), to, yawFrom: s.yaw, yawTo: s.yaw, pitchFrom: s.pitch, t: 0, sit: false }
      return
    }
    const bench = benchNear(s.pos.x, s.pos.z)
    if (!bench) return
    const { bx, bz, fx, fz, along } = bench
    const seatX = bx + fz * along - fx * 0.05
    const seatZ = bz - fx * along - fz * 0.05
    const yaw = Math.atan2(-fx, -fz) // look the way the bench faces
    s.seat = { yaw, stand: new THREE.Vector3(seatX + fx * 0.75, 0, seatZ + fz * 0.75) }
    s.vel.set(0, 0, 0)
    s.move = {
      from: s.pos.clone(),
      to: new THREE.Vector3(seatX, SEATED_EYE - EYE, seatZ),
      yawFrom: s.yaw,
      yawTo: angleTo(s.yaw, yaw),
      pitchFrom: s.pitch,
      t: 0,
      sit: true,
    }
  }

  useEffect(() => {
    const canvas = gl.domElement
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) jumpPressed.current = true
      }
      if (e.code === 'KeyE' && !e.repeat) toggleSeat()
      keys.current.add(e.code)
    }
    const onKeyUp = (e: KeyboardEvent) => keys.current.delete(e.code)
    const onBlur = () => keys.current.clear()
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas || s.move) return
      s.yaw -= e.movementX * LOOK
      s.pitch = THREE.MathUtils.clamp(s.pitch - e.movementY * LOOK, -1.45, 1.45)
      if (s.seat) {
        // seated: you can turn your head, not your body
        const off = Math.atan2(Math.sin(s.yaw - s.seat.yaw), Math.cos(s.yaw - s.seat.yaw))
        s.yaw = s.seat.yaw + THREE.MathUtils.clamp(off, -1.6, 1.6)
        s.pitch = THREE.MathUtils.clamp(s.pitch, -1.1, 0.9)
      }
    }
    // While walking, clicks on the scene capture the mouse instead of poking things.
    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) return
      e.stopPropagation()
      unlockAudio()
      if (document.pointerLockElement !== canvas) {
        const request = canvas.requestPointerLock() as unknown as Promise<void> | undefined
        request?.catch?.(() => {})
      }
    }
    const stopClick = (e: Event) => e.target === canvas && e.stopPropagation()
    const onLockChange = () => usePlayer.getState().set({ locked: document.pointerLockElement === canvas })

    ;(document.activeElement as HTMLElement | null)?.blur?.()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointerup', stopClick, true)
    window.addEventListener('click', stopClick, true)
    document.addEventListener('pointerlockchange', onLockChange)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointerup', stopClick, true)
      window.removeEventListener('click', stopClick, true)
      document.removeEventListener('pointerlockchange', onLockChange)
    }
  }, [gl])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const k = keys.current
    let bobY = 0
    let bobX = 0
    let roll = 0

    if (s.move) {
      // sitting down or standing up
      const m = s.move
      m.t = Math.min(1, m.t + dt / 0.75)
      const e = ease(m.t)
      s.pos.lerpVectors(m.from, m.to, e)
      if (!m.sit) s.pos.y = THREE.MathUtils.lerp(m.from.y, groundHeight(m.to.x, m.to.z), e)
      s.pos.y -= Math.sin(m.t * Math.PI) * 0.12 // lean forward as the body moves
      s.yaw = THREE.MathUtils.lerp(m.yawFrom, m.yawTo, e)
      if (m.sit) s.pitch = THREE.MathUtils.lerp(m.pitchFrom, -0.05, e)
      if (m.t >= 1) {
        if (!m.sit) s.seat = null
        s.move = null
        s.grounded = true
        footstep('grass', 0.6)
        usePlayer.getState().set({ seated: !!s.seat })
      }
    } else if (s.seat) {
      s.pos.y = SEATED_EYE - EYE + Math.sin(clock.elapsedTime * 1.6) * 0.004 // breathing
    } else {
      // ---- walking ----
      const forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)
      const strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0)
      const running = k.has('ShiftLeft') || k.has('ShiftRight')
      const sin = Math.sin(s.yaw)
      const cos = Math.cos(s.yaw)
      let ix = -sin * forward + cos * strafe
      let iz = -cos * forward - sin * strafe
      const len = Math.hypot(ix, iz)
      if (len > 0) {
        ix /= len
        iz /= len
      }
      const top = running && forward > 0 ? RUN : WALK
      const grip = 1 - Math.exp(-(s.grounded ? 9 : 1.2) * dt)
      s.vel.x += (ix * top - s.vel.x) * grip
      s.vel.z += (iz * top - s.vel.z) * grip

      const nx = s.pos.x + s.vel.x * dt
      if (!blocked(nx, s.pos.z, s.pos.y, s.grounded)) s.pos.x = nx
      else s.vel.x = 0
      const nz = s.pos.z + s.vel.z * dt
      if (!blocked(s.pos.x, nz, s.pos.y, s.grounded)) s.pos.z = nz
      else s.vel.z = 0

      // ---- jumping and falling ----
      const ground = surfaceAt(s.pos.x, s.pos.z)
      if (jumpPressed.current && s.grounded) {
        s.vel.y = JUMP
        s.grounded = false
        footstep(surfaceKind(s.pos.x, s.pos.z), 0.7)
      }
      if (s.grounded) {
        if (ground < s.pos.y - 0.25) s.grounded = false // stepped off an edge
        else s.pos.y = ground
      }
      if (!s.grounded) {
        s.vel.y -= GRAVITY * dt
        s.pos.y += s.vel.y * dt
        if (s.pos.y <= ground) {
          // knees soak up the landing
          s.dip = Math.min(0.16, -s.vel.y * 0.035)
          footstep(surfaceKind(s.pos.x, s.pos.z), Math.min(1.4, 0.6 - s.vel.y * 0.15))
          s.pos.y = ground
          s.vel.y = 0
          s.grounded = true
        }
      }

      // ---- head bob and footsteps ----
      const speed = Math.hypot(s.vel.x, s.vel.z)
      s.speed += (speed - s.speed) * (1 - Math.exp(-8 * dt))
      if (s.grounded && speed > 0.2) {
        const stepLength = speed > 2.2 ? 0.95 : 0.72
        s.bob += (speed * dt * Math.PI) / stepLength
        s.stride += speed * dt
        if (s.stride > stepLength) {
          s.stride -= stepLength
          footstep(surfaceKind(s.pos.x, s.pos.z), speed > 2.2 ? 1.15 : 0.8)
        }
      }
      const amount = Math.min(1.4, s.speed / WALK) * (s.grounded ? 1 : 0.3)
      bobY = Math.abs(Math.sin(s.bob)) * 0.045 * amount - 0.02 * amount
      bobX = Math.cos(s.bob) * 0.022 * amount
      const side = s.vel.x * Math.cos(s.yaw) - s.vel.z * Math.sin(s.yaw)
      roll = -side * 0.006 + Math.cos(s.bob) * 0.003 * amount
      if (speed < 0.1) bobY += Math.sin(clock.elapsedTime * 1.6) * 0.004 // breathing
    }
    jumpPressed.current = false
    s.dip *= Math.exp(-7 * dt)

    // ---- camera ----
    const fov = 66 + Math.max(0, s.speed - WALK) * 2.6
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-5 * dt))
      camera.updateProjectionMatrix()
    }
    camera.position.set(
      s.pos.x + Math.cos(s.yaw) * bobX,
      s.pos.y + EYE + bobY - s.dip,
      s.pos.z - Math.sin(s.yaw) * bobX,
    )
    camera.rotation.set(s.pitch, s.yaw, roll, 'YXZ')

    // ---- on-screen prompt ----
    const prompt = s.move ? null : s.seat ? 'Press E to stand up' : benchNear(s.pos.x, s.pos.z) ? 'Press E to sit' : null
    if (usePlayer.getState().prompt !== prompt) usePlayer.getState().set({ prompt })
  })

  return null
}
