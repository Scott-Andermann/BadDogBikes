import { act } from 'react'
import type { CardId } from '../racing/cards'
import { useVoiceCards, type VoiceStatus } from './useVoiceCards'

// The app's test setup has no page, and React needs one to run a hook in.
const page = new (
  require('jsdom') as {
    JSDOM: new () => { window: { document: { createElement: (tag: string) => object } } }
  }
).JSDOM().window
Object.assign(globalThis, { document: page.document, IS_REACT_ACT_ENVIRONMENT: true })
type Root = { render: (node: React.ReactNode) => void; unmount: () => void }
const { createRoot } = require('react-dom/client') as { createRoot: (container: object) => Root }

let mockAllowed = false
const mockListeners: Record<string, (event?: { error: string }) => void> = {}
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    addListener: (name: string, listener: () => void) => {
      mockListeners[name] = listener
      return { remove: () => {} }
    },
    start: () =>
      mockAllowed ? mockListeners.start!() : mockListeners.error!({ error: 'not-allowed' }),
    abort: () => {},
  },
}))

it('tries the microphone again after a pause, so allowing it mid-Race brings voice back', async () => {
  const hand: CardId[] = ['autopilot']
  let status!: VoiceStatus
  function Screen({ on }: { on: boolean }) {
    status = useVoiceCards(on, hand, () => {})
    return null
  }
  const root = createRoot(page.document.createElement('div'))
  await act(async () => root.render(<Screen on />))
  expect(status).toBe('unavailable')

  await act(async () => root.render(<Screen on={false} />))
  mockAllowed = true
  await act(async () => root.render(<Screen on />))
  expect(status).toBe('listening')
  await act(async () => root.unmount())
})
