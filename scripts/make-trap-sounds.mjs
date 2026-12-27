// Makes the Speed Trap sounds and the Achievement chime in assets/runtime/trap-sounds. Run: node scripts/make-trap-sounds.mjs
import { mkdirSync, writeFileSync } from 'node:fs'

const rate = 44100
const folder = new URL('../assets/runtime/trap-sounds/', import.meta.url)

/** A beep from `from` to `to` Hz that starts at `at` seconds. Harmonics stop short of the highest pitch the file can hold. */
function beep(shape, from, at, seconds, to = from) {
  let turns = 0
  const first = Math.round(at * rate)
  const count = Math.round(seconds * rate)
  return (samples) => {
    for (let i = 0; i < count; i++) {
      const t = i / count
      const pitch = from * (to / from) ** t
      turns += pitch / rate
      let level = 0
      for (let n = 1; n * pitch < 18000; n += shape === 'square' ? 2 : 1) {
        level += Math.sin(2 * Math.PI * n * turns) / n
        if (shape === 'sine') break
      }
      const fadeIn = Math.min(1, i / (0.006 * rate))
      samples[first + i] += level * fadeIn * 0.0005 ** t
    }
  }
}

const sounds = {
  upcoming: {
    peak: 0.95,
    beeps: [beep('square', 880, 0, 0.1), beep('square', 880, 0.16, 0.1)],
  },
  'upcoming-easy': { peak: 0.3, beeps: [beep('square', 880, 0, 0.08)] },
  cleared: {
    peak: 0.95,
    beeps: [
      beep('square', 660, 0, 0.08),
      beep('square', 880, 0.08, 0.08),
      beep('square', 1320, 0.16, 0.2),
    ],
  },
  achievement: {
    peak: 0.8,
    beeps: [beep('sine', 784, 0, 0.3), beep('sine', 1175, 0.12, 0.4)],
  },
  failed: { peak: 0.95, beeps: [beep('sawtooth', 440, 0, 0.5, 90)] },
}

mkdirSync(folder, { recursive: true })
for (const [name, { peak, beeps }] of Object.entries(sounds)) {
  const samples = new Float64Array(Math.round(0.52 * rate))
  for (const add of beeps) add(samples)
  const end = samples.findLastIndex((x) => Math.abs(x) > 1e-4) + 1
  const top = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0)
  const file = Buffer.alloc(44 + end * 2)
  file.write('RIFF', 0)
  file.writeUInt32LE(36 + end * 2, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20) // PCM
  file.writeUInt16LE(1, 22) // mono
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(rate * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(end * 2, 40)
  for (let i = 0; i < end; i++)
    file.writeInt16LE(Math.round((samples[i] / top) * peak * 32767), 44 + i * 2)
  writeFileSync(new URL(`${name}.wav`, folder), file)
}
