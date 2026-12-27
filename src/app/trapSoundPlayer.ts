// Plays the Speed Trap sounds and the Achievement chime. Needs a build with expo-audio; without it everything else works and nothing is heard.
import type * as ExpoAudio from 'expo-audio'
import type { AudioPlayer } from 'expo-audio'
import type { TrapCue } from '../route/trapCues'

export type RideSound = TrapCue | 'achievement'

const files: Record<RideSound, number> = {
  upcoming: require('../../assets/runtime/trap-sounds/upcoming.wav'),
  upcomingEasy: require('../../assets/runtime/trap-sounds/upcoming-easy.wav'),
  cleared: require('../../assets/runtime/trap-sounds/cleared.wav'),
  failed: require('../../assets/runtime/trap-sounds/failed.wav'),
  achievement: require('../../assets/runtime/trap-sounds/achievement.wav'),
}

function audio(): typeof ExpoAudio | null {
  try {
    return require('expo-audio') as typeof ExpoAudio
  } catch {
    return null
  }
}

/** `sharesMicrophone` keeps the phone's audio session open between sounds, because closing it would stop voice commands. */
export function createTrapSoundPlayer(sharesMicrophone = false) {
  const module = audio()
  const players = new Map<RideSound, AudioPlayer>()
  let stops = 0
  // Mixes with the rider's music and follows Silent Mode.
  const ready = module
    ?.setAudioModeAsync({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
      shouldPlayInBackground: false,
    })
    .catch(() => {})

  /** Lets every sound go. A paused one would be played to its end by iOS after a phone call. */
  const stop = () => {
    stops++
    players.forEach((player) => player.remove())
    players.clear()
  }

  return {
    async play(cue: RideSound, volume: number) {
      if (!module) return
      const before = stops
      await ready
      if (stops !== before) return
      const known = players.get(cue)
      const player =
        known ?? module.createAudioPlayer(files[cue], { keepAudioSessionActive: sharesMicrophone })
      players.set(cue, player)
      player.volume = volume
      if (known) await known.seekTo(0).catch(() => {})
      // Stopped while it was being rewound.
      if (players.get(cue) === player) player.play()
    },
    stop,
  }
}
