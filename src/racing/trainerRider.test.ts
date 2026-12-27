import type { TrainerControl, TrainerLink, TrainerTelemetry } from '../core/trainer-link'
import { createTrainerRider } from './trainerRider'

function setup() {
  let now = 0
  let listener: (sample: TrainerTelemetry) => void = () => {}
  const controls: TrainerControl[] = []
  const link = {
    setControl: (control: TrainerControl) => controls.push(control),
    subscribeTelemetry: (next: typeof listener) => {
      listener = next
      return () => {}
    },
  } as unknown as TrainerLink
  const rider = createTrainerRider(link, 200, () => now)
  return {
    rider,
    controls,
    ride: (powerWatts: number) => listener({ timestampMs: now, powerWatts, cadenceRpm: 85 }),
    wait: (ms: number) => {
      now += ms
    },
  }
}

describe('racing on a trainer', () => {
  it('rides at the measured share of FTP, and stops when the trainer falls silent', () => {
    const { rider, ride, wait } = setup()
    expect(rider.reading()).toBeNull()
    ride(250)
    expect(rider.reading()).toBe(250)
    expect(rider.effort()).toBe(1.25)
    wait(3000)
    expect(rider.effort()).toBe(1.25)
    wait(1)
    expect(rider.reading()).toBeNull()
    expect(rider.effort()).toBe(0)
    expect(rider.cadence()).toBe(0)
    ride(100)
    expect(rider.effort()).toBe(0.5)
  })

  it('holds half the starting watts through Autopilot, then gives the road back', () => {
    const { rider, controls, ride } = setup()
    ride(240)
    rider.steer(true)
    ride(120) // the eased load must not be halved again
    rider.steer(true)
    rider.steer(false)
    rider.steer(false)
    expect(controls).toEqual([
      { kind: 'slope', slope: 0 },
      { kind: 'erg', watts: 120 },
      { kind: 'slope', slope: 0 },
    ])
  })

  it('follows the hills of a Route, and comes back from Autopilot to the slope it is on', () => {
    const { rider, controls, ride } = setup()
    ride(200)
    for (const slope of [0.04, 0.041, 0.06]) rider.steer(false, slope)
    rider.steer(true, 0.06)
    rider.steer(true, -0.03)
    rider.steer(false, -0.05)
    expect(controls.slice(1)).toEqual([
      { kind: 'slope', slope: 0.04 },
      { kind: 'slope', slope: 0.06 },
      { kind: 'erg', watts: 100 },
      { kind: 'slope', slope: -0.05 },
    ])
  })

  it('brakes for a Speed Trap over the road and Autopilot, which then holds what was ridden before it', () => {
    const { rider, controls, ride } = setup()
    ride(200)
    rider.steer(false, -0.04)
    rider.steer(false, -0.04, 0.11)
    ride(0) // coasting into the corner, with Autopilot played on the way
    rider.steer(true, -0.03, 0.11)
    rider.steer(true, -0.03)
    rider.steer(false, -0.03)
    expect(controls.slice(1)).toEqual([
      { kind: 'slope', slope: -0.04 },
      { kind: 'slope', slope: 0.11 },
      { kind: 'erg', watts: 100 },
      { kind: 'slope', slope: -0.03 },
    ])
  })

  it('gives a rider who is down a flat road, then the same Autopilot as before', () => {
    const { rider, controls, ride } = setup()
    ride(200)
    rider.steer(true, 0.06)
    ride(0)
    rider.steer(true, 0.06, 0, true)
    rider.steer(true, 0.06)
    rider.steer(false, 0.06)
    expect(controls.slice(1)).toEqual([
      { kind: 'erg', watts: 100 },
      { kind: 'slope', slope: 0 },
      { kind: 'erg', watts: 100 },
      { kind: 'slope', slope: 0.06 },
    ])
  })

  it('never eases a climb that is steeper than the brake', () => {
    const { rider, controls } = setup()
    rider.steer(false, 0.13, 0.1)
    expect(controls.at(-1)).toEqual({ kind: 'slope', slope: 0.13 })
  })

  it('sends the slope again on request, as a changed trainer has never heard it', () => {
    const { rider, controls } = setup()
    rider.steer(false, 0.04)
    rider.steer(false, 0.04)
    rider.resend()
    expect(controls.slice(1)).toEqual([
      { kind: 'slope', slope: 0.04 },
      { kind: 'slope', slope: 0.04 },
    ])
  })
})
