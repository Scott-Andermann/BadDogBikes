import { buildRide } from '../app/ridePlan'
import { startRoute } from '../route/routeSim'
import { routes } from './routes'
import { decode, encode, rigMessage, rivalRig, routeFrame, type FrameMsg } from './protocol'

const plan = buildRide({
  type: 'Threshold',
  minutes: 60,
  depth: 1,
  ftp: 200,
  seed: 0,
  demo: false,
}).rivals
const regular = plan[0]!
const boss = plan[plan.length - 1]!

describe('race protocol', () => {
  it('sends empty Rig slots as null and modeled items with their catalog color', () => {
    const msg = rigMessage(
      'furnace',
      {
        dog: 'terrier',
        move: 'alley-backflip',
        bike: 'coral-bmx',
        head: null,
        neck: 'red-bandana',
        trail: null,
      },
      [],
    )
    expect(msg.head).toBeNull()
    expect(msg.trail).toBeNull()
    expect(msg.neck).toEqual({ id: 'red-bandana', color: '#FF5A6E' })
    expect(msg.rivals).toEqual([])
  })

  it('dresses the Boss in Furnace orange and regular rivals in violet', () => {
    const rig = {
      dog: 'terrier',
      move: 'alley-backflip',
      bike: 'coral-bmx',
      head: null,
      neck: null,
      trail: null,
    }
    expect(rigMessage('furnace', rig, [rivalRig(boss)]).rivals[0]).toMatchObject({
      dog: { id: 'husky' },
      tint: '#FFA45E',
    })
    expect(rigMessage('furnace', rig, [rivalRig(regular)]).rivals[0]).toMatchObject({
      dog: { id: 'greyhound' },
      tint: '#AC8AFF',
    })
  })

  it.each([
    ['Threshold', 'husky', 'furnace-track', 'mohawk-helmet'],
    ['Endurance', 'border-collie', 'harbor-tandem', 'neon-goggles'],
    ['VO2 Max', 'whippet', 'violet-aero', 'crown-helmet'],
  ] as const)('sends the %s Boss outfit to Unity', (type, dog, bike, head) => {
    const ride = buildRide({ type, minutes: 60, depth: 1, ftp: 200, seed: 0, demo: false })
    const rig = {
      dog: 'terrier',
      move: 'alley-backflip',
      bike: 'coral-bmx',
      head: null,
      neck: null,
      trail: null,
    }
    expect(rigMessage('furnace', rig, [rivalRig(ride.rivals.at(-1)!)]).rivals[0]).toMatchObject({
      dog: { id: dog },
      bike: { id: bike },
      head: { id: head },
    })
  })

  it('accepts only known messages from Unity, and reports another version', () => {
    expect(decode('{"v":2,"type":"ready"}')).toEqual({ type: 'ready' })
    expect(decode('{"v":2,"type":"error","message":"boom"}')).toEqual({
      type: 'error',
      message: 'boom',
    })
    expect(decode('not json')).toBeNull()
    expect(decode('{"v":1,"type":"ready"}')).toEqual({ type: 'mismatch' })
    expect(decode('{"v":3,"type":"error","message":"boom"}')).toEqual({ type: 'mismatch' })
    expect(decode('{"type":"ready"}')).toBeNull()
    expect(decode('{"v":2,"type":"dance"}')).toBeNull()
  })

  it('round-trips a frame', () => {
    const frame: FrameMsg = {
      v: 2,
      type: 'frame',
      phase: 'challenge',
      dogMeters: 812.5,
      rivals: [{ meters: 815.9, cadence: 91, wide: true }],
      inLine: true,
      wide: false,
      cadence: 88,
      effort: 1.02,
      shortcut: 'riding',
      shortcutIndex: 2,
      reducedMotion: false,
    }
    expect(JSON.parse(encode(frame))).toEqual(frame)
  })

  it('names the Route as the track and sends no rival', () => {
    const rig = {
      dog: 'terrier',
      move: 'alley-backflip',
      bike: 'coral-bmx',
      head: null,
      neck: null,
      trail: null,
    }
    expect(rigMessage('route-hairpin-hill', rig, [])).toMatchObject({
      track: 'route-hairpin-hill',
      rivals: [],
    })
  })

  it('draws a Route Ride as a plain open-road frame at the simulated distance', () => {
    const s = {
      ...startRoute(
        routes.find((r) => r.id === 'route-hairpin-hill')!,
        { ftp: 200, riderKg: 75 },
      ),
      meters: 1234.5,
      power: 150,
      cadence: 85,
    }
    expect(routeFrame(s, true)).toEqual({
      v: 2,
      type: 'frame',
      phase: 'challenge',
      dogMeters: 1234.5,
      rivals: [],
      inLine: false,
      wide: false,
      cadence: 85,
      effort: 0.75,
      shortcut: 'none',
      shortcutIndex: -1,
      traps: [],
      reducedMotion: true,
    })
  })

  it('stops the legs and the effort while a Route Ride is paused, without moving the Dog', () => {
    const s = {
      ...startRoute(
        routes.find((r) => r.id === 'route-sizzle')!,
        { ftp: 200, riderKg: 75 },
      ),
      meters: 300,
      power: 260,
      cadence: 95,
    }
    expect(routeFrame(s, false, true)).toMatchObject({ dogMeters: 300, cadence: 0, effort: 0 })
  })

  it('places a Time Trial ghost beside the road rather than among the rivals', () => {
    const s = startRoute(
      routes.find((r) => r.id === 'route-sizzle')!,
      { ftp: 200, riderKg: 75 },
      1,
      { runUp: 200 },
    )
    expect(routeFrame(s, false, false, 0)).toMatchObject({
      hasGhost: true,
      ghostMeters: 0,
      rivals: [],
    })
    expect(routeFrame(s, false, false, null)).not.toHaveProperty('hasGhost')
  })
})

it('hears frame times from Unity', () => {
  expect(
    decode('{"v":2,"type":"perf","frames":59,"seconds":1.01,"late":2,"slow":1,"worstMs":41.5}'),
  ).toEqual({ type: 'perf', frames: 59, seconds: 1.01, late: 2, slow: 1, worstMs: 41.5 })
})
