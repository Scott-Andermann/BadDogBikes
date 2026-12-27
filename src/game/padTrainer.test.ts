import { createSimulatedClock } from '../core/simulated-clock'
import type { TrainerTelemetry } from '../core/trainer-link'
import { createPadTrainer } from './padTrainer'

async function setup() {
  const clock = createSimulatedClock()
  const trainer = createPadTrainer(clock, 200)
  const samples: TrainerTelemetry[] = []
  trainer.subscribeTelemetry((s) => samples.push(s))
  const [device] = await trainer.scan()
  await trainer.connect(device!.id)
  trainer.cue({ targetWatts: 200, planWatts: 200 })
  const ride = (seconds: number) => {
    clock.advanceBy(seconds * 1000)
    return samples[samples.length - 1]!
  }
  return { trainer, samples, ride }
}
const flat = { kind: 'slope', slope: 0 } as const

it('rides the target while PEDAL is held, and eases off when it is let go', async () => {
  const { trainer, ride } = await setup()
  trainer.setControl(flat)
  trainer.setPads({ pedaling: true, push: false })
  const held = ride(10)
  expect(held.powerWatts).toBeGreaterThan(190)
  expect(held.powerWatts).toBeLessThan(210)
  trainer.setPads({ pedaling: false, push: false })
  const coasting = ride(10)
  expect(coasting.powerWatts).toBeLessThan(80)
  expect(coasting.cadenceRpm).toBeLessThan(60)
})

it('in ERG holds the watts with no pad held, while the legs recover from a push', async () => {
  const { trainer, ride } = await setup()
  trainer.setControl(flat)
  trainer.setPads({ pedaling: false, push: true })
  ride(10)
  const tired = trainer.legs()
  expect(tired).toBeLessThan(0.7)
  trainer.setPads({ pedaling: false, push: false })
  trainer.setControl({ kind: 'erg', watts: 100 })
  expect(ride(5)).toMatchObject({ powerWatts: 100, cadenceRpm: 85 })
  expect(trainer.legs()).toBeGreaterThan(tired)
})

it('sends nothing after it disconnects', async () => {
  const { trainer, samples, ride } = await setup()
  ride(1)
  const before = samples.length
  expect(before).toBeGreaterThan(0)
  await trainer.disconnect()
  ride(5)
  expect(samples).toHaveLength(before)
})
