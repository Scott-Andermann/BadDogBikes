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
    ride(250)
    expect(rider.effort()).toBe(1.25)
    wait(3000)
    expect(rider.effort()).toBe(1.25)
    wait(1)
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
})
