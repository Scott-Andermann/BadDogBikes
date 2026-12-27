import { createSimulatedClock } from '../core/simulated-clock'
import type {
  TrainerConnectionState,
  TrainerControl,
  TrainerLink,
  TrainerTelemetry,
} from '../core/trainer-link'
import { createRampSession, demoPace } from './rampSession'
import { rampTarget } from './rampTest'

/** A trainer whose rider makes `legs(target)` watts once a second. */
function setup({ ftp = 240, legs = (target: number) => target } = {}) {
  const clock = createSimulatedClock()
  const controls: TrainerControl[] = []
  const states = new Set<(state: TrainerConnectionState) => void>()
  const samples = new Set<(sample: TrainerTelemetry) => void>()
  let state: TrainerConnectionState = 'connected'
  const rider = { legs, talking: true }
  const target = () => {
    const last = controls[controls.length - 1]
    return last?.kind === 'erg' ? last.watts : 0
  }
  const link: TrainerLink = {
    scan: async () => [],
    connect: async () => {},
    disconnect: async () => {},
    getConnectionState: () => state,
    subscribeConnectionState: (listener) => {
      states.add(listener)
      return () => {
        states.delete(listener)
      }
    },
    subscribeTelemetry: (listener) => {
      samples.add(listener)
      return () => {
        samples.delete(listener)
      }
    },
    setControl: (control) => {
      controls.push(control)
    },
  }
  clock.every(1000, () => {
    if (state !== 'connected' || !rider.talking) return
    samples.forEach((hear) =>
      hear({ timestampMs: clock.nowMs(), powerWatts: rider.legs(target()), cadenceRpm: 85 }),
    )
  })
  const session = createRampSession({ clock, ftp, link })
  return {
    session,
    rider,
    target,
    controls,
    ride: (seconds: number) => clock.advanceBy(seconds * 1000),
    connection(next: TrainerConnectionState) {
      state = next
      states.forEach((listener) => listener(next))
    },
  }
}

describe('Ramp Test on a trainer', () => {
  it('is a flat road for a 5-minute warm-up, then holds 100 W and adds 20 W each real minute', () => {
    const { session, ride, target, controls } = setup()
    ride(100)
    session.pause()
    session.resume()
    ride(199)
    expect(session.view()).toMatchObject({ phase: 'warmup', targetWatts: null })
    expect(controls).toEqual([{ kind: 'slope', slope: 0 }])
    ride(2)
    expect(session.view().phase).toBe('ramp')
    expect(target()).toBe(100)
    ride(60)
    expect(target()).toBe(120)
    ride(60)
    expect(target()).toBe(140)
  })

  it('cools down at half of FTP, but never harder than the first step, since the FTP may be a guess', () => {
    const coolDown = (ftp: number) => {
      const { session, ride, target } = setup({ ftp })
      ride(400)
      session.endRamp()
      return target()
    }
    expect([coolDown(160), coolDown(400)]).toEqual([80, 100])
  })

  it('scores measured watts and drops the load at once when the rider fails', () => {
    const { session, ride, target } = setup({ legs: (watts) => (watts <= 280 ? watts : 90) })
    // Fails as the 300 W step starts: 5 min warm-up, 10 min held, 10 s to be dropped.
    ride(300 + 600 + 15)
    expect(session.view().phase).toBe('cooldown')
    expect(target()).toBe(100)
    expect(session.view().result?.bestMinuteWatts).toBeCloseTo(280, -1)
    expect(session.view().finished).toBe(false)
    ride(300)
    expect(session.view().finished).toBe(true)
    expect(session.view().minutes).toBeCloseTo(20.2, 0)
  })

  it('a lost connection stops the test at an easy load, and Resume picks up the same step', () => {
    const { session, ride, target, connection } = setup()
    ride(300 + 150)
    expect(target()).toBe(140)
    connection('disconnected')
    expect(target()).toBe(100)
    ride(120)
    session.resume()
    expect(session.view()).toMatchObject({ phase: 'ramp', paused: true, connected: false })
    connection('connected')
    // Connected again, but the rider may still be off the bike.
    expect(target()).toBe(100)
    session.resume()
    expect(target()).toBe(140)
    ride(20)
    expect(session.view()).toMatchObject({ phase: 'ramp', paused: false })
    expect(target()).toBe(rampTarget(170))
  })

  it('a pause while the rider is dropping off gives them the full 10 s again', () => {
    const { session, ride, rider } = setup()
    ride(330)
    rider.legs = () => 0
    ride(8)
    session.pause()
    session.resume()
    ride(8)
    expect(session.view().phase).toBe('ramp')
    ride(4)
    expect(session.view().phase).toBe('cooldown')
  })

  it('waits when a connected trainer goes silent, instead of failing the rider or raising the load', () => {
    const { session, ride, rider, target } = setup()
    ride(345)
    rider.talking = false
    ride(120)
    expect(session.view()).toMatchObject({ phase: 'ramp', silent: true })
    expect(target()).toBe(100)
    rider.talking = true
    ride(30)
    expect(session.view()).toMatchObject({ phase: 'ramp', silent: false })
    expect(target()).toBe(120)
  })

  it('keeps the result when the rider ends the ramp from a lost connection', () => {
    const { session, ride, connection } = setup()
    ride(300 + 180)
    connection('disconnected')
    session.endRamp()
    expect(session.view()).toMatchObject({ phase: 'cooldown', paused: true })
    expect(session.view().result?.bestMinuteWatts).toBeCloseTo(140, -1)
  })

  it('gives no result while the ramp is still being ridden, and sends nothing after it is stopped', () => {
    const { session, ride, controls } = setup()
    ride(480)
    expect(session.view().result).toBeNull()
    session.stop()
    const sent = controls.length
    ride(300)
    expect(controls).toHaveLength(sent)
  })
})

describe('Ramp Test demo', () => {
  it('runs the same test sped up and finds the simulated rider’s FTP', () => {
    const clock = createSimulatedClock()
    const session = createRampSession({
      clock,
      ftp: 200,
      demo: { pedaling: () => true, legsFtp: 265, pace: demoPace },
    })
    clock.advanceBy(4100)
    expect(session.view().phase).toBe('ramp')
    clock.advanceBy(180_000)
    expect(session.view().finished).toBe(true)
    expect(Math.abs(session.view().result!.ftp - 265)).toBeLessThan(21)
  })
})
