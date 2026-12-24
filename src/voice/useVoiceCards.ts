import { useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'
import type { ExpoSpeechRecognitionModule as Recognizer } from 'expo-speech-recognition'
import type { CardId } from '../racing/cards'
import { cardPhrases, spokenCard } from './cardCommand'

export type VoiceStatus = 'off' | 'waiting' | 'listening' | 'unavailable'

/** Null where the native module isn't built in, so an older build still runs with taps only. */
function recognizer(): typeof Recognizer | null {
  try {
    return (require('expo-speech-recognition') as typeof import('expo-speech-recognition'))
      .ExpoSpeechRecognitionModule
  } catch {
    return null
  }
}

/**
 * Asks for the microphone. False if voice can't work here: no recognizer, permission refused, or a phone that
 * can't recognize speech without sending audio away. Older Android has no continuous listening.
 */
export async function enableVoice(): Promise<boolean> {
  const module = recognizer()
  try {
    if (!module || !module.isRecognitionAvailable()) return false
    if (Platform.OS === 'android' && Number(Platform.Version) < 33) return false
    if (Platform.OS !== 'web' && !module.supportsOnDeviceRecognition()) return false
    return (await module.requestPermissionsAsync()).granted
  } catch {
    return false
  }
}

/** Listens for "play <card>" while voice is on and a card is held. Never needed: every card can be tapped. */
export function useVoiceCards(
  on: boolean,
  hand: readonly CardId[],
  onPlay: (id: CardId) => void,
): VoiceStatus {
  const [status, setStatus] = useState<VoiceStatus>('waiting')
  const latest = useRef({ hand, onPlay })
  latest.current = { hand, onPlay }
  const wanted = on && hand.length > 0

  // Turned off, or paused: the rider may fix what was wrong before it is wanted again.
  useEffect(() => {
    if (!on) setStatus('waiting')
  }, [on])

  useEffect(() => {
    if (!wanted || status === 'unavailable') return
    const module = recognizer()
    if (!module) {
      setStatus('unavailable')
      return
    }
    let retry: ReturnType<typeof setTimeout> | undefined
    let done = false
    // One command per listening session: what was heard before a card was played must not play the next one.
    let played = false
    const start = () => {
      if (done) return
      played = false
      try {
        module.start({
          lang: 'en-US',
          interimResults: true,
          continuous: true,
          maxAlternatives: 3,
          contextualStrings: cardPhrases,
          requiresOnDeviceRecognition: Platform.OS !== 'web',
          // Keep the rider's music playing, and use the phone's own mic so headphones stay in music quality.
          iosCategory: {
            category: 'playAndRecord',
            categoryOptions: ['mixWithOthers', 'defaultToSpeaker', 'allowBluetoothA2DP'],
            mode: 'default',
          },
        })
      } catch {
        setStatus('unavailable')
      }
    }
    const listeners = [
      module.addListener('start', () => setStatus('listening')),
      module.addListener('result', (event) => {
        if (played) return
        for (const { transcript } of event.results) {
          const id = spokenCard(transcript, latest.current.hand)
          if (!id) continue
          played = true
          latest.current.onPlay(id)
          module.abort()
          return
        }
      }),
      module.addListener('error', (event) => {
        if (
          ['not-allowed', 'service-not-allowed', 'language-not-supported'].includes(event.error)
        ) {
          done = true
          setStatus('unavailable')
        }
      }),
      // Recognizers stop by themselves after silence or a result, so start again while a card is held.
      module.addListener('end', () => {
        if (!done) {
          setStatus('waiting')
          retry = setTimeout(start, 300)
        }
      }),
    ]
    start()
    return () => {
      done = true
      clearTimeout(retry)
      for (const l of listeners) l.remove()
      module.abort()
      setStatus((s) => (s === 'unavailable' ? s : 'waiting'))
    }
  }, [wanted, status === 'unavailable'])

  return on ? status : 'off'
}
