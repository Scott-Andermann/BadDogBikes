import { describe, expect, it } from 'vitest'
import { planChallenges } from '../app/ridePlan'
import type { RouteState } from '../route/routeSim'
import { decode, encode, rigMessage, routeFrame, type FrameMsg } from './protocol'

const plan = planChallenges('Threshold', 'standard', 1, 0)
const regular = plan[0]!
const boss = plan[plan.length - 1]!

describe('race protocol', () => {
  it('sends empty Rig slots as null and modeled items with their catalog color', () => {
    const msg = rigMessage('furnace', { dog: 'terrier', bike: 'coral-bmx', head: null, neck: 'red-bandana', trail: null }, null)
    expect(msg.head).toBeNull()
    expect(msg.trail).toBeNull()
    expect(msg.neck).toEqual({ id: 'red-bandana', color: '#FF5A6E' })
    expect(msg.rival).toBeNull()
  })

  it('dresses the Boss in Furnace orange and regular rivals in violet', () => {
    const rig = { dog: 'terrier', bike: 'coral-bmx', head: null, neck: null, trail: null }
    expect(rigMessage('furnace', rig, boss).rival).toMatchObject({ dog: { id: 'husky' }, tint: '#FFA45E' })
    expect(rigMessage('furnace', rig, regular).rival).toMatchObject({ dog: { id: 'greyhound' }, tint: '#AC8AFF' })
  })

  it('accepts only known, current-version messages from Unity', () => {
    expect(decode('{"v":1,"type":"ready"}')).toEqual({ type: 'ready' })
    expect(decode('{"v":1,"type":"error","message":"boom"}')).toEqual({ type: 'error', message: 'boom' })
    expect(decode('not json')).toBeNull()
    expect(decode('{"v":2,"type":"ready"}')).toBeNull()
    expect(decode('{"v":1,"type":"dance"}')).toBeNull()
  })

  it('round-trips a frame', () => {
    const frame: FrameMsg = {
      v: 1, type: 'frame', phase: 'challenge', dogMeters: 812.5, rivalMeters: null, cadence: 88, effort: 1.02,
      shortcut: 'riding', shortcutIndex: 2, reducedMotion: false,
    }
    expect(JSON.parse(encode(frame))).toEqual(frame)
  })

  it('names the Route as the track and sends no rival', () => {
    const rig = { dog: 'terrier', bike: 'coral-bmx', head: null, neck: null, trail: null }
    expect(rigMessage('route-hairpin-hill', rig, null)).toMatchObject({ track: 'route-hairpin-hill', rival: null })
  })

  it('draws a Route Ride as a plain open-road frame at the simulated distance', () => {
    const s = { meters: 1234.5, power: 150, ftp: 200, cadence: 85 } as RouteState
    expect(routeFrame(s, true)).toEqual({
      v: 1, type: 'frame', phase: 'challenge', dogMeters: 1234.5, rivalMeters: null, cadence: 85, effort: 0.75,
      shortcut: 'none', shortcutIndex: -1, reducedMotion: true,
    })
  })
})
