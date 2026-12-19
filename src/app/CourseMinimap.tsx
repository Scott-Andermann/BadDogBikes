import { memo, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { buildCourseMap, gradeStops, gradeTint } from '../race/courseMap'
import type { TrackId } from '../race/layouts'
import type { TrackLayout, TrackState } from '../race/trackProgress'
import { chipText, glass } from './RideHud'

const width = 184
const height = 120
const square = 3
const finishWidth = square * 6
type Map = ReturnType<typeof buildCourseMap>

export function CourseMinimap({ trackId, layout, track }: { trackId: TrackId; layout: TrackLayout; track: TrackState }) {
  const [visible, setVisible] = useState(true)
  return (
    <View pointerEvents="box-none" style={{ alignItems: 'flex-start' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Hide course map' : 'Show course map'}
        accessibilityState={{ expanded: visible }}
        onPress={() => setVisible((previous) => !previous)}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        <Text style={{ ...chipText, backgroundColor: glass, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}>
          {visible ? 'Hide map' : 'Show map'}
        </Text>
      </Pressable>
      {visible && <CourseMap trackId={trackId} layout={layout} track={track} />}
    </View>
  )
}

function CourseMap({ trackId, layout, track }: { trackId: TrackId; layout: TrackLayout; track: TrackState }) {
  const map = useMemo(() => buildCourseMap(trackId, layout, width, height), [trackId, layout])
  const rider = map.rider(track)
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel="Course map with your position and a checkered start and finish line. Grade runs from blue on descents to green on flats and red on the steepest climbs."
      style={{ width, backgroundColor: glass, borderRadius: 12, paddingBottom: space.sm }}
    >
      <View style={{ width, height }}>
        <CourseLines map={map} />
        <View style={{
          position: 'absolute', left: rider.x - 4.5, top: rider.y - 4.5, width: 9, height: 9, borderRadius: 5,
          backgroundColor: color.text, borderWidth: 2, borderColor: color.background,
        }} />
      </View>
      <GradeLegend />
    </View>
  )
}

const CourseLines = memo(function CourseLines({ map }: { map: Map }) {
  return (
    <>
      {map.segments.map(({ from, to, tint }, i) => {
        const dx = to.x - from.x
        const dy = to.y - from.y
        const length = Math.hypot(dx, dy) + 1
        return (
          <View key={i} style={{
            position: 'absolute', left: (from.x + to.x - length) / 2, top: (from.y + to.y - 3) / 2,
            width: length, height: 3, borderRadius: 1.5, backgroundColor: tint,
            transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
          }} />
        )
      })}
      <View style={{
        position: 'absolute', left: map.start.x - finishWidth / 2, top: map.start.y - square,
        width: finishWidth, flexDirection: 'row', flexWrap: 'wrap',
        transform: [{ rotate: `${map.finishAngle}rad` }],
      }}>
        {Array.from({ length: 12 }, (_, i) => (
          <View key={i} style={{
            width: square, height: square,
            backgroundColor: (i + Math.floor(i / 6)) % 2 === 0 ? '#FFFFFF' : '#09060D',
          }} />
        ))}
      </View>
    </>
  )
})

const GradeLegend = memo(function GradeLegend() {
  const steps = 32
  const min = gradeStops[0]!.grade
  const max = gradeStops.at(-1)!.grade
  return (
    <View style={{ marginHorizontal: space.md, gap: 3 }}>
      <View style={{ flexDirection: 'row', height: 4, borderRadius: 2, overflow: 'hidden' }}>
        {Array.from({ length: steps }, (_, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: gradeTint(min + (max - min) * i / (steps - 1)) }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: color.text, fontSize: 10 }}>−8%</Text>
        <Text style={{ position: 'absolute', left: '40%', marginLeft: -6, color: color.text, fontSize: 10 }}>0%</Text>
        <Text style={{ color: color.text, fontSize: 10 }}>+12%</Text>
      </View>
    </View>
  )
})
