import { act } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import type { RouteLayout, SpeedTrap } from '../race/routes'
import { startRoute, type RouteState } from '../route/routeSim'
import type { TrapSoundSettings } from './profile'
import { useTrapSounds } from './useTrapSounds'

// The app's test setup has no page, and React needs one to run a hook in.
const page = new (
  require('jsdom') as {
    JSDOM: new () => { window: { document: { createElement: (tag: string) => object } } }
  }
).JSDOM().window
Object.assign(globalThis, { document: page.document, IS_REACT_ACT_ENVIRONMENT: true })
type Root = { render: (node: React.ReactNode) => void; unmount: () => void }
const { createRoot } = require('react-dom/client') as { createRoot: (container: object) => Root }

const mockPlayed: number[] = []
const mockRemoved = jest.fn()
const mockKeptOpen: boolean[] = []
jest.mock('expo-audio', () => ({
  setAudioModeAsync: () => Promise.resolve(),
  createAudioPlayer: (_: number, options: { keepAudioSessionActive: boolean }) => {
    mockKeptOpen.push(options.keepAudioSessionActive)
    const player = {
      volume: 1,
      seekTo: () => Promise.resolve(),
      play: () => {
        mockPlayed.push(player.volume)
      },
      remove: mockRemoved,
    }
    return player
  },
}))
const mockSilentMode = jest.fn(() => Promise.resolve(false))
jest.mock('../../modules/silent-mode', () => ({ silentModeOn: () => mockSilentMode() }))

const trap = (n: number, cornerMeters: number): SpeedTrap => ({
  id: `trap-${n}`,
  brakeMeters: cornerMeters - 60,
  cornerMeters,
  exitMeters: cornerMeters + 15,
  targetKmh: 22,
})
const layout: RouteLayout = {
  id: 'route-test',
  name: 'Test',
  lengthMeters: 2000,
  climbMeters: 0,
  stepMeters: 10,
  slopes: Array.from({ length: 200 }, () => 0),
  traps: [300, 700, 1100, 1500].map((m, i) => trap(i, m)),
}
/** The rider just before the corner of trap `n`, inside its warning. */
const nearing = (n: number): RouteState => ({
  ...startRoute(layout, { ftp: 250, riderKg: 75 }),
  meters: layout.traps[n]!.cornerMeters - 40,
  speed: 9,
  traps: { next: n, brakingSince: null, results: [] },
})

type Props = { settings: TrapSoundSettings; paused: boolean; listening: boolean }
let hear: (s: RouteState) => void
let appState: (state: AppStateStatus) => void
let root: Root
let props: Props

function Screen({ settings, paused, listening }: Props) {
  hear = useTrapSounds(settings, paused, listening).hear
  return null
}
const show = (change: Partial<Props>) =>
  act(async () => {
    props = { ...props, ...change }
    root.render(<Screen {...props} />)
  })
/** Hands over one moment of the ride and gives the volumes played because of it. */
async function heardAt(n: number) {
  mockPlayed.length = 0
  await act(async () => {
    hear(nearing(n))
  })
  return [...mockPlayed]
}

beforeEach(async () => {
  jest.useFakeTimers()
  mockRemoved.mockClear()
  mockSilentMode.mockResolvedValue(false)
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    appState = listener
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>
  })
  props = { settings: { trapSounds: true, trapVolume: 0.7 }, paused: false, listening: false }
  root = createRoot(page.document.createElement('div'))
  await show({})
})
afterEach(async () => {
  await act(async () => root.unmount())
  jest.useRealTimers()
})

describe('Speed Trap sounds on a ride screen', () => {
  it('drops the warnings of a muted stretch, and plays the next one at the volume set by then', async () => {
    expect(await heardAt(0)).toEqual([0.7])
    await show({ settings: { trapSounds: false, trapVolume: 0.7 } })
    expect(mockRemoved).toHaveBeenCalledTimes(1)
    expect(await heardAt(1)).toEqual([])
    await show({ settings: { trapSounds: true, trapVolume: 0.3 } })
    expect(await heardAt(1)).toEqual([])
    jest.advanceTimersByTime(1000)
    expect(await heardAt(2)).toEqual([0.3])
  })

  it('stays silent through a pause and a phone call, and does not make up for it after', async () => {
    await show({ paused: true })
    expect(await heardAt(0)).toEqual([])
    await show({ paused: false })
    expect(await heardAt(0)).toEqual([])

    await act(async () => appState('inactive'))
    expect(await heardAt(1)).toEqual([])
    await act(async () => appState('active'))
    expect(await heardAt(1)).toEqual([])
    expect(await heardAt(2)).toEqual([0.7])
  })

  it('checks for Silent Mode while the microphone listens, and hears it being turned off', async () => {
    mockSilentMode.mockResolvedValue(true)
    await show({ listening: true })
    expect(await heardAt(0)).toEqual([])
    mockSilentMode.mockResolvedValue(false)
    await act(async () => {
      jest.advanceTimersByTime(3000)
    })
    expect(await heardAt(1)).toEqual([0.7])
  })

  it('shares the microphone once voice commands are turned on mid-Race, and still plays', async () => {
    await heardAt(0)
    await show({ paused: true })
    await show({ listening: true })
    await show({ paused: false })
    mockKeptOpen.length = 0
    await heardAt(1)
    await act(async () => {
      jest.advanceTimersByTime(1000)
    })
    expect(await heardAt(2)).toEqual([0.7])
    expect(mockKeptOpen.length).toBeGreaterThan(0)
    expect(mockKeptOpen).not.toContain(false)
  })
})
