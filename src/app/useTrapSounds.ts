import { useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { silentModeOn } from '../../modules/silent-mode'
import type { TrapSoundSettings } from './profile'
import { createTrapSoundPlayer, type RideSound } from './trapSoundPlayer'
import { createTrapSpeaker } from './trapSpeaker'

const silentCheckMs = 2000

/**
 * The Speed Trap sounds of one Ride or Race. Hand `hear` every new state of the rider. `chime` is for an Achievement. `listening` is for voice commands:
 * iOS ignores Silent Mode while the microphone is on, so the app has to check for it.
 */
export function useTrapSounds(
  { trapSounds, trapVolume }: TrapSoundSettings,
  paused: boolean,
  listening = false,
) {
  const volume = useRef(trapVolume)
  volume.current = trapVolume
  const silenced = useRef(false)
  const player = useRef<ReturnType<typeof createTrapSoundPlayer> | null>(null)
  const play = (cue: RideSound) => {
    if (!silenced.current) void player.current?.play(cue, volume.current)
  }
  const [speaker] = useState(() => createTrapSpeaker(play))
  const [active, setActive] = useState(AppState.currentState !== 'background')
  const open = trapSounds && !paused && active

  // The player is made for the microphone or without it, so turning voice commands on or off makes a new one.
  useEffect(() => {
    const made = createTrapSoundPlayer(listening)
    player.current = made
    return () => {
      made.stop()
      player.current = null
    }
  }, [listening])

  useEffect(() => {
    const appState = AppState.addEventListener('change', (state) => setActive(state === 'active'))
    return () => {
      appState.remove()
      speaker.open(false)
    }
  }, [])

  useEffect(() => {
    speaker.open(open)
    if (!open) player.current?.stop()
  }, [open])

  useEffect(() => {
    if (!listening || !open || Platform.OS !== 'ios') return
    let done = false
    const check = () => {
      void silentModeOn().then((on) => {
        if (!done) silenced.current = on
      })
    }
    check()
    const timer = setInterval(check, silentCheckMs)
    return () => {
      done = true
      clearInterval(timer)
      silenced.current = false
    }
  }, [listening, open])

  return {
    hear: speaker.hear,
    chime: () => {
      if (open) play('achievement')
    },
  }
}
