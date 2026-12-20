import { memo, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { buildCourseMap, type MapPoint, type MapSegment } from '../race/courseMap'
import type { TrackId } from '../race/layouts'
import type { TrackLayout, TrackState } from '../race/trackProgress'
import { chipText, glass } from './RideHud'

const width = 184
const height = 120
const profileHeight = 44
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
  const map = useMemo(() => buildCourseMap(trackId, layout, width, height, profileHeight), [trackId, layout])
  const rider = map.rider(track)
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel="Course map and elevation profile with your position and a checkered start and finish line. Grade runs from blue at minus 15 percent to red at plus 15 percent."
      style={{ width, backgroundColor: glass, borderRadius: 12, paddingBottom: space.sm }}
    >
      <View style={{ width, height }}>
        <CourseLines map={map} />
        <RiderMarker point={rider.map} size={9} />
      </View>
      <View style={{ marginHorizontal: space.md, borderTopWidth: 1, borderColor: color.raised, paddingTop: space.xs }}>
        <Text style={{ color: color.secondary, fontSize: 11, fontWeight: '600' }}>Elevation</Text>
      </View>
      <View style={{ width, height: profileHeight }}>
        <GradeLines segments={map.profile} thickness={2} />
        <RiderMarker point={rider.profile} size={7} />
      </View>
    </View>
  )
}

const CourseLines = memo(function CourseLines({ map }: { map: Map }) {
  return (
    <>
      <GradeLines segments={map.segments} thickness={3} />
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

const GradeLines = memo(function GradeLines({ segments, thickness }: { segments: MapSegment[]; thickness: number }) {
  return segments.map(({ from, to, tint }, i) => {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy) + 1
    return (
      <View key={i} style={{
        position: 'absolute', left: (from.x + to.x - length) / 2, top: (from.y + to.y - thickness) / 2,
        width: length, height: thickness, borderRadius: thickness / 2, backgroundColor: tint,
        transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
      }} />
    )
  })
})

function RiderMarker({ point, size }: { point: MapPoint; size: number }) {
  return (
    <View style={{
      position: 'absolute', left: point.x - size / 2, top: point.y - size / 2, width: size, height: size,
      borderRadius: size / 2, backgroundColor: color.text, borderWidth: 2, borderColor: color.background,
    }} />
  )
}
