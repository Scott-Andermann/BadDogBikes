import type { TrainerControl, TrainerLink, TrainerTelemetry } from '../core/trainer-link'
import type { RouteLayout } from '../race/routes'
import { startRoute } from './routeSim'
import { createRouteTrainer } from './routeTrainer'

it('uses measured watts and cadence to climb and sends the grade to the trainer', () => {
  const road: RouteLayout = {
    id: 'route-climb',
    name: 'Climb',
    lengthMeters: 500,
    climbMeters: 40,
    stepMeters: 500,
    slopes: [0.08],
    traps: [],
  }
  const controls: TrainerControl[] = []
  const stop = jest.fn()
  let hear: (sample: TrainerTelemetry) => void = () => {}
  let now = 0
  const rider = createRouteTrainer(
    {
      setControl: (control: TrainerControl) => controls.push(control),
      subscribeTelemetry(listener: typeof hear) {
        hear = listener
        return stop
      },
    } as unknown as TrainerLink,
    200,
    () => now,
  )

  const start = startRoute(road, { ftp: 200, riderKg: 75 })
  expect(rider.step(start, 0.1).meters).toBe(0)
  hear({ timestampMs: now, powerWatts: 240, cadenceRpm: 82 })
  const climbed = rider.step(start, 0.1)
  expect(climbed).toMatchObject({ power: 240, cadence: 82, trainer: true })
  expect(climbed.meters).toBeGreaterThan(0)
  expect(controls.at(-1)).toEqual({ kind: 'slope', slope: 0.08 })

  now = 10_000
  expect(rider.step(climbed, 0.1)).toMatchObject({ power: 0, cadence: 0 })
  rider.stop()
  expect(stop).toHaveBeenCalledTimes(1)
})
