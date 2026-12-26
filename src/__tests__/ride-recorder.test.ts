import FitParser from 'fit-file-parser'
import { buildRideFit } from '../core/ride-fit'
import { createRideRecorder } from '../core/ride-recorder'

const start = Date.UTC(2026, 11, 19, 8)
const decoder = new FitParser({ force: false, strict: true, mode: 'list' })

/** A recorder on a hand-turned real clock, which is not the trainer's clock. */
function setup() {
  let now = start
  const recorder = createRideRecorder(() => now)
  return {
    recorder,
    /** Rides on for `seconds`, with the trainer speaking every second. */
    ride(seconds: number, watts = 200) {
      for (let i = 0; i < seconds; i++) {
        now += 1000
        recorder.hear({ timestampMs: now - start + 777_000, powerWatts: watts, cadenceRpm: 90 })
      }
    },
    wait(seconds: number) {
      now += seconds * 1000
    },
  }
}

describe('createRideRecorder', () => {
  it('keeps one sample a second in real time, however often the trainer speaks', () => {
    const s = setup()
    for (let i = 0; i < 12; i++) {
      s.wait(0.25)
      s.recorder.hear({ timestampMs: 0, powerWatts: 100 + i, cadenceRpm: 80 })
    }
    const { samples } = s.recorder.recording()!
    expect(samples.map((x) => x.timestampMs - start)).toEqual([250, 1000, 2000, 3000])
  })

  it('records nothing while paused, and survives repeated pauses and resumes', () => {
    const s = setup()
    s.ride(3)
    s.recorder.pause()
    s.recorder.pause()
    s.ride(10)
    s.recorder.resume()
    s.recorder.resume()
    s.ride(2)
    const recording = s.recorder.recording()!
    expect(recording.samples).toHaveLength(5)
    expect(recording.pauses).toEqual([{ startMs: start + 3000, endMs: start + 13_000 }])
  })

  it('leaves a Race quit while paused without a dangling pause or invented samples', async () => {
    const s = setup()
    s.ride(4)
    s.recorder.pause()
    s.wait(30)
    const recording = s.recorder.recording()!
    expect(recording.pauses).toEqual([])
    expect(recording.samples).toHaveLength(4)
    const fit = await decoder.parseAsync(
      Uint8Array.from(
        buildRideFit(recording.startedAtMs, recording.samples, recording.pauses).bytes,
      ).buffer,
    )
    expect(fit.records).toHaveLength(4)
  })

  it('stops at the finish line: later samples and pauses are left out', () => {
    const s = setup()
    s.ride(5)
    s.recorder.stop()
    s.recorder.pause()
    s.ride(6)
    s.recorder.resume()
    const recording = s.recorder.recording()!
    expect(recording.samples).toHaveLength(5)
    expect(recording.pauses).toEqual([])
  })

  it('counts only observed counter increments during active riding', () => {
    const { recorder } = setup()
    recorder.hearDistance(2000)
    expect(recorder.distanceMeters()).toBeUndefined()
    recorder.hearDistance(2000)
    expect(recorder.distanceMeters()).toBe(0)
    recorder.hearDistance(2005)
    recorder.pause()
    recorder.hearDistance(2050)
    recorder.resume()
    recorder.hearDistance(2100)
    recorder.hearDistance(2108)
    recorder.breakDistanceSegment()
    recorder.hearDistance(2)
    recorder.hearDistance(5)
    recorder.hearDistance(1)
    recorder.hearDistance(3)
    recorder.stop()
    recorder.hearDistance(100)
    expect(recorder.distanceMeters()).toBe(18)
  })

  it('files each sample with the context set just before it', () => {
    const s = setup()
    s.ride(1)
    s.recorder.setContext({ targetWatts: 190, place: 2 })
    s.ride(2)
    s.recorder.setContext({ speedKmh: 30 })
    s.ride(1)
    const { samples } = s.recorder.recording()!
    expect(samples.map((x) => [x.targetWatts, x.place, x.speedKmh])).toEqual([
      [undefined, undefined, undefined],
      [190, 2, undefined],
      [190, 2, undefined],
      [undefined, undefined, 30],
    ])
  })

  it('marks moments on its own clock, and takes none while paused or stopped', () => {
    const s = setup()
    s.ride(2)
    s.recorder.mark('card', 'Squeaky Toy')
    s.recorder.setContext({ place: 1 })
    s.recorder.pause()
    s.recorder.mark('spill')
    s.recorder.setContext({ place: 5 })
    s.recorder.resume()
    s.ride(1)
    s.recorder.stop()
    s.recorder.mark('trap')
    const { moments, samples } = s.recorder.recording()!
    expect(moments).toEqual([{ kind: 'card', atMs: start + 2000, label: 'Squeaky Toy' }])
    expect(samples.at(-1)!.place).toBe(1)
  })

  it('has nothing to export before the trainer has spoken', () => {
    expect(setup().recorder.recording()).toBeUndefined()
  })

  it('decodes as a FIT file with the real times and the paused stretch left out of the timer', async () => {
    const s = setup()
    s.ride(10)
    s.recorder.pause()
    s.wait(60)
    s.recorder.resume()
    s.ride(10)
    const recording = s.recorder.recording()!
    const fit = await decoder.parseAsync(
      Uint8Array.from(
        buildRideFit(recording.startedAtMs, recording.samples, recording.pauses).bytes,
      ).buffer,
    )
    expect(fit.records).toHaveLength(20)
    expect(new Date(fit.records![0]!.timestamp!).getTime()).toBe(start + 1000)
    expect(new Date(fit.records![19]!.timestamp!).getTime()).toBe(start + 80_000)
    expect(fit.sessions?.[0]).toMatchObject({ total_elapsed_time: 79, total_timer_time: 19 })
  })
})
