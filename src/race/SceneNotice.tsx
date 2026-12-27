import { useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { color, space, touch } from '../design/theme'
import { useRaceHost } from './RaceHost'
import type { FallbackCause } from './rendererState'

type Notice = { title: string; fix: string }

/** Nothing for `unavailable`: a web demo without the Unity build is meant to be 2D. */
const phoneNotices: Partial<Record<FallbackCause, Notice>> = {
  mismatch: {
    title: '3D is off: the app and its 3D scene are different versions',
    fix: 'Open the app from the matching server, or install a new build.',
  },
  error: {
    title: '3D is off: the 3D scene stopped working',
    fix: 'Close the app fully and open it again.',
  },
  timeout: {
    title: '3D is off: the 3D scene didn’t start',
    fix: 'Close the app fully and open it again.',
  },
}

/** In a browser the scene can be loaded again without leaving the page, so each fix says what to do before that. */
const webNotices: Partial<Record<FallbackCause, Notice>> = {
  mismatch: {
    title: '3D is off: the page and its 3D scene are different versions',
    fix: 'Reload the page to get the matching 3D scene. You can ride in 2D meanwhile.',
  },
  error: {
    title: '3D is off: the 3D scene stopped working',
    fix: 'Try 3D again. You can ride in 2D meanwhile.',
  },
  timeout: {
    title: '3D is off: the 3D scene didn’t start',
    fix: 'Try 3D again. You can ride in 2D meanwhile.',
  },
  stalled: {
    title: '3D is off: the 3D download stopped',
    fix: 'Check your connection, then try 3D again. You can ride in 2D meanwhile.',
  },
  files: {
    title: '3D is off: the 3D files couldn’t be loaded',
    fix: 'A blocker, a network rule or a lost connection can stop them. Allow this site’s 3D files, then try 3D again.',
  },
  webgl2: {
    title: '3D is off: this browser can’t run the 3D scene',
    fix: 'It needs WebGL 2. Turn on hardware acceleration in Chrome’s settings, then try 3D again.',
  },
}

const sceneNotices: Partial<Record<FallbackCause, Notice>> =
  Platform.OS === 'web' ? { ...phoneNotices, ...webNotices } : phoneNotices

/**
 * Says how the 3D download is going, or why the app is showing its 2D pictures, until the rider closes it.
 * `quietLoading` leaves the download to a screen that shows it itself.
 */
export function SceneNotice({ quietLoading = false }: { quietLoading?: boolean }) {
  const { fallbackCause, loading, retry } = useRaceHost()
  const [closed, setClosed] = useState(false)
  if (loading) return quietLoading ? null : <LoadingLine {...loading} />
  const notice = fallbackCause && sceneNotices[fallbackCause]
  if (!notice || closed) return null
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingLeft: space.lg,
        backgroundColor: color.panel,
        borderBottomWidth: 2,
        borderBottomColor: color.warning,
      }}
    >
      <View style={{ flex: 1, paddingVertical: space.sm }}>
        <Text style={{ color: color.warning, fontSize: 15, fontWeight: '800' }}>
          {notice.title}
        </Text>
        <Text style={{ color: color.text, fontSize: 14 }}>{notice.fix}</Text>
      </View>
      {retry && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setClosed(false)
            retry()
          }}
          style={{
            minHeight: touch.minimum,
            paddingHorizontal: space.md,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 8,
            borderWidth: 2,
            borderColor: color.warning,
          }}
        >
          <Text style={{ color: color.warning, fontSize: 14, fontWeight: '800' }}>
            Try 3D again
          </Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close 3D message"
        onPress={() => setClosed(true)}
        style={{
          width: touch.minimum,
          height: touch.minimum,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: color.secondary, fontSize: 18, fontWeight: '800' }}>✕</Text>
      </Pressable>
    </View>
  )
}

/** The web scene's download: a percentage, or the megabytes so far when the total is unknown. Once it is complete the scene is unpacking and starting, which has no figure. */
function LoadingLine({
  share,
  bytes,
  done,
}: {
  share: number | null
  bytes: number
  done: boolean
}) {
  const percent = share === null ? null : Math.round(share * 100)
  const text = done
    ? 'Starting the 3D scene…'
    : `Loading the 3D scene… ${percent === null ? `${(bytes / 1e6).toFixed(1)} MB` : `${percent}%`}`
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading the 3D scene"
      accessibilityValue={done || percent === null ? undefined : { min: 0, max: 100, now: percent }}
      style={{
        paddingHorizontal: space.lg,
        paddingVertical: space.xs,
        gap: 4,
        backgroundColor: color.panel,
      }}
    >
      <Text style={{ color: color.secondary, fontSize: 13, fontWeight: '700' }}>{text}</Text>
      {(done || percent !== null) && (
        <View
          style={{ height: 4, borderRadius: 2, backgroundColor: color.raised, overflow: 'hidden' }}
        >
          <View
            style={{ height: 4, width: `${done ? 100 : percent}%`, backgroundColor: color.primary }}
          />
        </View>
      )}
    </View>
  )
}
