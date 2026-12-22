export type Sound = 'message' | 'notification'

/** Short tunes made by the browser, so there are no audio files to load. Each note is [pitch in Hz, start in seconds]. */
const TUNES: Record<Sound, ReadonlyArray<readonly [number, number]>> = {
  message: [[660, 0], [880, 0.09]],
  notification: [[784, 0], [1047, 0.14], [1319, 0.28]],
}
const NOTE_SECONDS = 0.35
const VOLUME = 0.15

const STORAGE_KEY = 'sounds'
const listeners = new Set<() => void>()
let audio: AudioContext | undefined

/** Browsers only allow sound after someone has clicked or typed, so call this whenever they do. */
export function unlockSounds() {
  audio ??= new AudioContext()
  if (audio.state !== 'running') void audio.resume()
}

/** Stays silent if sounds are off, or if the browser doesn't allow them yet. */
export function playSound(sound: Sound) {
  if (!soundsOn() || audio?.state !== 'running') return
  for (const [pitch, delay] of TUNES[sound]) {
    const start = audio.currentTime + delay
    const note = audio.createOscillator()
    const volume = audio.createGain()
    note.frequency.value = pitch
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(VOLUME, start + 0.01)
    volume.gain.exponentialRampToValueAtTime(0.001, start + NOTE_SECONDS)
    note.connect(volume).connect(audio.destination)
    note.start(start)
    note.stop(start + NOTE_SECONDS)
  }
}

// ── The on/off choice, kept on each device ─────────────

export const soundsOn = () => localStorage.getItem(STORAGE_KEY) !== 'off'

export function setSoundsOn(on: boolean) {
  localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  listeners.forEach((listener) => listener())
}

export function subscribeToSounds(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
