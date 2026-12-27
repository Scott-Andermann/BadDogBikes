import { act } from 'react'
import type { BluetoothTrainer } from '../ble/trainer'
import type { TrainerTelemetry } from '../core/trainer-link'
import { useLiveReadings } from './useSensors'

// The app's test setup has no page, and React needs one to run a hook in.
const page = new (
  require('jsdom') as {
    JSDOM: new () => { window: { document: { createElement: (tag: string) => object } } }
  }
).JSDOM().window
Object.assign(globalThis, { document: page.document, IS_REACT_ACT_ENVIRONMENT: true })
type Root = { render: (node: React.ReactNode) => void; unmount: () => void }
const { createRoot } = require('react-dom/client') as { createRoot: (container: object) => Root }

afterEach(() => jest.useRealTimers())

it('shows readings stamped with the Race clock, until the trainer falls silent', async () => {
  jest.useFakeTimers()
  let say: (sample: TrainerTelemetry) => void = () => {}
  const link = {
    subscribeTelemetry: (next: typeof say) => {
      say = next
      return () => {}
    },
    getHeartRate: () => 142,
  } as unknown as BluetoothTrainer
  let readings!: ReturnType<typeof useLiveReadings>
  function Screen() {
    readings = useLiveReadings(link)
    return null
  }
  const root = createRoot(page.document.createElement('div'))
  await act(async () => root.render(<Screen />))

  await act(async () => say({ timestampMs: 4200, powerWatts: 215, cadenceRpm: 88 }))
  await act(async () => {
    jest.advanceTimersByTime(2000)
  })
  expect(readings.sample?.powerWatts).toBe(215)
  expect(readings.heartRate).toBe(142)

  await act(async () => {
    jest.advanceTimersByTime(2000)
  })
  expect(readings.sample).toBeUndefined()
  await act(async () => root.unmount())
})
