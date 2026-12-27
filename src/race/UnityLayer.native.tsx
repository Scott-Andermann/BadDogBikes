import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import UnityView from '@azesmway/react-native-unity'
import type { UnityLayerProps } from './UnityLayer.types'

/** The embedded Unity player. Mounted once for the app session and never unloaded (Unity can't restart on iOS). */
export function UnityLayer({ rect, attempt, onMessage, registerSend }: UnityLayerProps) {
  const unity = useRef<UnityView>(null)

  useEffect(() => {
    registerSend((json) => unity.current?.postMessage('RaceBridge', 'OnMessage', json))
    return () => registerSend(null)
  }, [registerSend])

  // iOS crashes if the Unity view ever has a zero size, so it keeps a 1×1 box while hidden.
  const box = rect ?? { x: 0, y: 0, width: 1, height: 1 }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: rect ? 1 : 0 }]}>
      <UnityView
        ref={unity}
        androidKeepPlayerMounted
        fullScreen={false}
        style={{
          position: 'absolute',
          left: box.x,
          top: box.y,
          width: box.width,
          height: box.height,
        }}
        onUnityMessage={(e: { nativeEvent: { message: string } }) =>
          onMessage(e.nativeEvent.message, attempt)
        }
      />
    </View>
  )
}
