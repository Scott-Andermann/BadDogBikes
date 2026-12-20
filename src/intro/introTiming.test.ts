import { readyTimeoutMs } from '../race/rendererState'
import { introIsOver, introTiming } from './introTiming'

describe('leaving the launch film', () => {
  it('plays through once, even when the 3D scene is ready early', () => {
    expect(introIsOver({ ended: false, dismissed: false, sceneLoading: false })).toBe(false)
    expect(introIsOver({ ended: true, dismissed: false, sceneLoading: false })).toBe(true)
  })

  it('stays on the garage until a slow 3D scene is ready', () => {
    expect(introIsOver({ ended: true, dismissed: false, sceneLoading: true })).toBe(false)
  })

  it('lets a tap or a broken film through without waiting for 3D', () => {
    expect(introIsOver({ ended: false, dismissed: true, sceneLoading: true })).toBe(true)
  })

  it('gives a slow 3D scene its full time before giving up', () => {
    expect(introTiming.giveUpMs).toBeGreaterThan(readyTimeoutMs)
  })
})
