import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { type TrapRider, type TrapSound } from '../route/speedTraps'
import { createTrapPlaybackQueue } from './trapPlayback'
import { playTrapClip, retireTrapPlayer } from './trapPlayer'

const clips: Record<TrapSound, number> = {
  upcoming: require('../../assets/runtime/trap-sounds/upcoming.wav'),
  cleared: require('../../assets/runtime/trap-sounds/cleared.wav'),
  failed: require('../../assets/runtime/trap-sounds/failed.wav'),
}

const cueGapMs = 60
const clipLengthMs = 220
const nativeTimeoutMs = 800

export function useTrapSounds(enabled: boolean, voice = false) {
  const [queue] = useState(createTrapPlaybackQueue)
  const output = useRef<{ observe: (rider: TrapRider) => void; setPaused: (paused: boolean) => void } | null>(null)

  useEffect(() => {
    // iOS recording uses a shared session category that plays through Silent Mode.
    // Keep the session free for voice for the entire race, including recognition retries.
    if (!enabled || (Platform.OS === 'ios' && voice)) return
    const mode = setAudioModeAsync({
      interruptionMode: 'mixWithOthers',
      playsInSilentMode: false,
      shouldPlayInBackground: false,
    }).then(() => true, () => Platform.OS !== 'ios')
    const options = { keepAudioSessionActive: voice }
    const players: Partial<Record<TrapSound, ReturnType<typeof createAudioPlayer>>> = {
      upcoming: createAudioPlayer(clips.upcoming, options),
      cleared: createAudioPlayer(clips.cleared, options),
      failed: createAudioPlayer(clips.failed, options),
    }
    let active = AppState.currentState === 'active' || AppState.currentState === null
    let paused = false
    let busy = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let current: { pause: (retain: boolean) => void; yieldToWarning: () => void } | undefined
    const warningDue = () => queue.peek()?.sound === 'upcoming'

    const playNext = () => {
      const cue = queue.peek()
      if (!active || paused || !cue) { busy = false; return }
      const player = players[cue.sound] ??= createAudioPlayer(clips[cue.sound], options)
      const positionSeconds = cue.positionSeconds ?? 0
      busy = true
      const playback = playTrapClip({
        async prepare() {
          if (!(await mode)) throw new Error('Could not configure Silent Mode-aware trap audio')
          await player.seekTo(positionSeconds, 0, 0)
        },
        start() {
          if (!queue.start(cue)) return false
          player.play()
          return true
        },
        stop() {
          if (Platform.OS === 'ios') {
            delete players[cue.sound]
            return retireTrapPlayer(player)
          }
          player.pause()
          return player.currentTime
        },
        onFinish(listener) {
          const subscription = player.addListener('playbackStatusUpdate', (status) => {
            if (status.didJustFinish) listener()
          })
          return () => subscription.remove()
        },
      }, (result) => {
        if (result === 'preparation-failed') queue.preparationFailed(cue)
        current = undefined
        if (queue.hasNewWarning(cue)) playNext()
        else timer = setTimeout(playNext, cueGapMs)
      }, Platform.OS === 'web' ? clipLengthMs + cueGapMs : nativeTimeoutMs)
      current = {
        pause(retain) {
          const duration = player.duration || clipLengthMs / 1000
          const position = playback.pause()
          if (retain) queue.resume(cue, position, duration)
        },
        yieldToWarning: () => playback.yieldTo(
          () => queue.hasNewWarning(cue), clipLengthMs - positionSeconds * 1000,
        ),
      }
    }

    const pause = (retain = true) => {
      clearTimeout(timer)
      current?.pause(retain)
      current = undefined
      busy = false
    }
    const appState = AppState.addEventListener('change', (state) => {
      const returning = !active && state === 'active'
      active = state === 'active'
      if (!active) {
        pause()
      } else if (returning) {
        queue.discardStaleOutcomes()
        if (!busy) playNext()
      }
    })
    output.current = {
      observe(rider) {
        queue.observe(rider)
        if (!busy || (!current && warningDue())) {
          clearTimeout(timer)
          playNext()
        } else {
          current?.yieldToWarning()
        }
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
      pause(false)
      Object.values(players).forEach((player) => player.remove())
    }
  }, [enabled, queue, voice])

  return {
    observe: (rider: TrapRider) => output.current?.observe(rider),
    setPaused: (paused: boolean) => output.current?.setPaused(paused),
  }
}
