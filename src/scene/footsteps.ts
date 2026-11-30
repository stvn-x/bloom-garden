// Footstep sounds made in code (filtered noise), so there is nothing to download.
export type Surface = 'grass' | 'stone' | 'wood'

const SOUND: Record<Surface, { freq: number; q: number; length: number; volume: number }> = {
  grass: { freq: 1300, q: 0.7, length: 0.17, volume: 0.22 },
  stone: { freq: 2500, q: 1.3, length: 0.08, volume: 0.3 },
  wood: { freq: 480, q: 2.2, length: 0.13, volume: 0.45 },
}

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

/** Call from a click or key press: browsers only allow audio after a user gesture. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
  } catch {
    ctx = null
  }
}

export function footstep(surface: Surface, strength = 1) {
  if (!ctx || ctx.state !== 'running') return
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const sound = SOUND[surface]
  const now = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = sound.freq * (0.85 + Math.random() * 0.3)
  filter.Q.value = sound.q
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(sound.volume * strength, now + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.001, now + sound.length)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(now, Math.random() * 0.1, sound.length + 0.02)
}
