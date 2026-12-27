import { useSyncExternalStore } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, space, touch } from '../design/theme'
import { currentNotice, dismissNotice, subscribeNotice } from './noticeStore'

/** The message the web shows where a phone shows an alert. Nothing on a phone, where nothing is ever posted. */
export function RiderNotice() {
  const notice = useSyncExternalStore(subscribeNotice, currentNotice)
  if (!notice) return null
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
        <Text style={{ color: color.text, fontSize: 14 }}>{notice.message}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Close ${notice.title} message`}
        onPress={dismissNotice}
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
