import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { createTrapCueTracker, type TrapRider, type TrapSound } from '../route/speedTraps'

const clips: Record<TrapSound, number> = {
  upcoming: require('../../assets/runtime/trap-sounds/upcoming.wav'),
  cleared: require('../../assets/runtime/trap-sounds/cleared.wav'),
  failed: require('../../assets/runtime/trap-sounds/failed.wav'),
}

// Each clip is 220 ms. Leave a small gap so adjacent cues are distinguishable.
const cueSpacingMs = 280

export function useTrapSounds(enabled: boolean, voice = false) {
  const [tracker] = useState(createTrapCueTracker)
  const output = useRef<{ enqueue: (sounds: TrapSound[]) => void; silence: () => void } | null>(null)

  useEffect(() => {
    if (!enabled) return
    const mode = setAudioModeAsync({
      interruptionMode: 'mixWithOthers',
      playsInSilentMode: false,
      shouldPlayInBackground: false,
    }).catch(() => {})
    const options = { keepAudioSessionActive: voice }
    const players = {
      upcoming: createAudioPlayer(clips.upcoming, options),
      cleared: createAudioPlayer(clips.cleared, options),
      failed: createAudioPlayer(clips.failed, options),
    }
    const queue: TrapSound[] = []
    let active = AppState.currentState === 'active' || AppState.currentState === null
    let generation = 0
    let busy = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const playNext = async () => {
      const sound = queue.shift()
      if (!active || !sound) { busy = false; return }
      busy = true
      const started = generation
      try {
        const player = players[sound]
        await mode
        if (started !== generation) return
        await player.seekTo(0)
        if (started !== generation) return
        player.play()
      } catch {
        // Audio availability does not affect the ride or its visual cues.
      }
      if (started === generation) timer = setTimeout(() => { void playNext() }, cueSpacingMs)
    }

    const silence = () => {
      generation++
      clearTimeout(timer)
      queue.length = 0
      busy = false
      Object.values(players).forEach((player) => player.pause())
    }
    const appState = AppState.addEventListener('change', (state) => {
      active = state === 'active'
      if (!active) silence()
    })
    output.current = {
      enqueue(sounds) {
        if (!active || !sounds.length) return
        queue.push(...sounds)
        if (!busy) void playNext()
      },
      silence,
    }
    return () => {
      output.current = null
      appState.remove()
      silence()
      Object.values(players).forEach((player) => player.remove())
    }
  }, [enabled, voice])

  return {
    observe: (rider: TrapRider) => {
      const sounds = tracker(rider)
      output.current?.enqueue(sounds)
    },
    silence: () => output.current?.silence(),
  }
}
