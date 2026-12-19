import { describe, expect, it } from 'vitest'
import { planChallenges } from '../app/ridePlan'
import { decode, encode, rigMessage, rivalRig, type FrameMsg } from './protocol'

const plan = planChallenges('Threshold', 'standard', 1, 0)
const regular = plan[0]!
const boss = plan[plan.length - 1]!

describe('race protocol', () => {
  it('sends empty Rig slots as null and modeled items with their catalog color', () => {
    const msg = rigMessage('furnace', { dog: 'terrier', bike: 'coral-bmx', head: null, neck: 'red-bandana', trail: null }, [])
    expect(msg.head).toBeNull()
    expect(msg.trail).toBeNull()
    expect(msg.neck).toEqual({ id: 'red-bandana', color: '#FF5A6E' })
    expect(msg.rivals).toEqual([])
  })

  it('dresses the Boss in Furnace orange and regular rivals in violet', () => {
    const rig = { dog: 'terrier', bike: 'coral-bmx', head: null, neck: null, trail: null }
    expect(rigMessage('furnace', rig, [rivalRig(boss)]).rivals[0]).toMatchObject({ dog: { id: 'husky' }, tint: '#FFA45E' })
    expect(rigMessage('furnace', rig, [rivalRig(regular)]).rivals[0]).toMatchObject({ dog: { id: 'greyhound' }, tint: '#AC8AFF' })
  })

  it('accepts only known, current-version messages from Unity', () => {
    expect(decode('{"v":2,"type":"ready"}')).toEqual({ type: 'ready' })
    expect(decode('{"v":2,"type":"error","message":"boom"}')).toEqual({ type: 'error', message: 'boom' })
    expect(decode('not json')).toBeNull()
    expect(decode('{"v":1,"type":"ready"}')).toBeNull()
    expect(decode('{"v":2,"type":"dance"}')).toBeNull()
  })

  it('round-trips a frame', () => {
    const frame: FrameMsg = {
      v: 2, type: 'frame', phase: 'challenge', dogMeters: 812.5, rivals: [{ meters: 815.9, cadence: 91, wide: true }], inLine: true, wide: false, cadence: 88, effort: 1.02,
      shortcut: 'riding', shortcutIndex: 2, reducedMotion: false,
    }
    expect(JSON.parse(encode(frame))).toEqual(frame)
  })
})
