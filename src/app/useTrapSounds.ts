import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { type TrapRider, type TrapSound } from '../route/speedTraps'
import { createTrapPlaybackQueue } from './trapPlayback'

const clips: Record<TrapSound, number> = {
  upcoming: require('../../assets/runtime/trap-sounds/upcoming.wav'),
  cleared: require('../../assets/runtime/trap-sounds/cleared.wav'),
  failed: require('../../assets/runtime/trap-sounds/failed.wav'),
}

const cueGapMs = 60
const clipLengthMs = 220

export function useTrapSounds(enabled: boolean, voice = false) {
  const [queue] = useState(createTrapPlaybackQueue)
  const output = useRef<{ observe: (rider: TrapRider) => void; setPaused: (paused: boolean) => void } | null>(null)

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
    let active = AppState.currentState === 'active' || AppState.currentState === null
    let paused = false
    let playing: TrapSound | undefined
    let generation = 0
    let busy = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const playNext = async () => {
      const cue = queue.peek()
      if (!active || paused || !cue) { busy = false; return }
      const { sound } = cue
      busy = true
      const started = generation
      try {
        const player = players[sound]
        await mode
        if (started !== generation) return
        await player.seekTo(0)
        if (started !== generation) return
        if (!queue.start(cue)) {
          void playNext()
          return
        }
        playing = sound
        player.play()
        // The web player does not emit a status update from its ended handler.
        if (Platform.OS === 'web' && playing === sound) timer = setTimeout(finishCue, clipLengthMs)
      } catch {
        // Audio availability does not affect the ride or its visual cues.
        if (started === generation) {
          queue.start(cue)
          finishCue()
        }
      }
    }

    const finishCue = () => {
      playing = undefined
      timer = setTimeout(() => { void playNext() }, cueGapMs)
    }
    const subscriptions = (Object.keys(players) as TrapSound[]).map((sound) =>
      players[sound].addListener('playbackStatusUpdate', (status) => {
        if (Platform.OS !== 'web' && status.didJustFinish && playing === sound) finishCue()
      }),
    )
    const pause = () => {
      generation++
      clearTimeout(timer)
      busy = false
      playing = undefined
      Object.values(players).forEach((player) => player.pause())
    }
    const appState = AppState.addEventListener('change', (state) => {
      active = state === 'active'
      if (!active) pause()
      else if (!busy) void playNext()
    })
    output.current = {
      observe(rider) {
        queue.observe(rider)
        if (!busy) void playNext()
      },
      setPaused(value) {
        paused = value
        if (paused) pause()
        else if (!busy) void playNext()
      },
    }
    return () => {
      output.current = null
      appState.remove()
      pause()
      subscriptions.forEach((subscription) => subscription.remove())
      Object.values(players).forEach((player) => player.remove())
    }
  }, [enabled, queue, voice])

  return {
    observe: (rider: TrapRider) => output.current?.observe(rider),
    setPaused: (paused: boolean) => output.current?.setPaused(paused),
  }
}
