import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, space, touch } from '../design/theme'
import { useRaceHost } from './RaceHost'
import type { FallbackCause } from './rendererState'

/** Nothing for `unavailable`: a web demo without the Unity build is meant to be 2D. */
const notices: Partial<Record<FallbackCause, { title: string; fix: string }>> = {
  mismatch: { title: '3D is off: the app and its 3D scene are different versions', fix: 'Open the app from the matching server, or install a new build.' },
  error: { title: '3D is off: the 3D scene stopped working', fix: 'Close the app fully and open it again.' },
  timeout: { title: '3D is off: the 3D scene didn’t start', fix: 'Close the app fully and open it again.' },
}

/** Says why the app is showing its 2D pictures, until the rider closes it. */
export function SceneNotice() {
  const { fallbackCause } = useRaceHost()
  const [closed, setClosed] = useState(false)
  const notice = fallbackCause && notices[fallbackCause]
  if (!notice || closed) return null
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.lg, backgroundColor: color.panel, borderBottomWidth: 2, borderBottomColor: color.warning }}>
      <View style={{ flex: 1, paddingVertical: space.sm }}>
        <Text style={{ color: color.warning, fontSize: 15, fontWeight: '800' }}>{notice.title}</Text>
        <Text style={{ color: color.text, fontSize: 14 }}>{notice.fix}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close 3D message" onPress={() => setClosed(true)} style={{ width: touch.minimum, height: touch.minimum, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: color.secondary, fontSize: 18, fontWeight: '800' }}>✕</Text>
      </Pressable>
    </View>
  )
}
