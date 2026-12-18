import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { View, type ViewStyle } from 'react-native'
import { useRaceHost } from './RaceHost'
import { RaceStrip2D } from './RaceStrip2D'

type Strip = { dog: number; rival: number | null; rivalTint: string; boosted: boolean }

/**
 * The race area. With Unity running it is a transparent window onto the Unity layer behind the
 * screens; otherwise it draws the 2D strip. `children` are overlays drawn on top either way.
 */
export function RaceView({ style, strip, children }: { style?: ViewStyle; strip: Strip; children?: ReactNode }) {
  const host = useRaceHost()
  const box = useRef<ComponentRef<typeof View>>(null)
  const [width, setWidth] = useState(300)

  const report = () => box.current?.measureInWindow((x: number, y: number, w: number, h: number) => { if (w > 0 && h > 0) host.setRect({ x, y, width: w, height: h }) })
  useEffect(() => () => host.setRect(null), [])

  return (
    <View
      ref={box}
      onLayout={(e) => { setWidth(e.nativeEvent.layout.width); report() }}
      style={[{ borderRadius: 16, overflow: 'hidden', backgroundColor: host.renderer === 'unity' ? 'transparent' : '#120A1C' }, style]}
    >
      {host.renderer !== 'unity' && <RaceStrip2D width={width} {...strip} />}
      {children}
    </View>
  )
}
