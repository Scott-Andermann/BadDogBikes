import { memo, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { color, space } from '../design/theme'
import { buildCourseMap, type MapPoint, type MapSegment } from '../race/courseMap'
import type { RaceTrackId } from '../race/protocol'
import type { TrackState } from '../race/trackProgress'
import { chipText, glass } from './RideHud'

const width = 184
const height = 120
const profileHeight = 44
const square = 3
const finishWidth = square * 6
type Map = NonNullable<ReturnType<typeof buildCourseMap>>
/** `lane` is the Shortcut a Ride is on. A Race or Route Ride has none, so it leaves it out. */
type Props = {
  courseId: RaceTrackId
  meters: number
  lane?: TrackState['lane']
  align?: 'flex-start' | 'flex-end'
  rivals?: { id: string; meters: number; tint: string }[]
}

export function CourseMinimap({ align = 'flex-start', ...course }: Props) {
  const [visible, setVisible] = useState(true)
  return (
    <View pointerEvents="box-none" style={{ alignItems: align }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Hide course map' : 'Show course map'}
        accessibilityState={{ expanded: visible }}
        onPress={() => setVisible((previous) => !previous)}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        <Text
          style={{
            ...chipText,
            backgroundColor: glass,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 5,
          }}
        >
          {visible ? 'Hide map' : 'Show map'}
        </Text>
      </Pressable>
      {visible && <CourseMap {...course} />}
    </View>
  )
}

function CourseMap({ courseId, meters, lane, rivals = [] }: Props) {
  const withShortcuts = lane !== undefined
  const map = useMemo(
    () => buildCourseMap(courseId, withShortcuts, width, height, profileHeight),
    [courseId, withShortcuts],
  )
  if (!map) return null
  const rider = map.rider({ dogMeters: meters, lane: lane ?? null })
  const markers = rivals.map((rival) => ({
    ...rival,
    point: map.rider({ dogMeters: rival.meters, lane: null }).map,
  }))
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={`Course map with your position${markers.length ? ' and your rivals' : ''}, a checkered start and finish line, and an elevation profile. Grade runs from blue at minus 15 percent to red at plus 15 percent.`}
      style={{ width, backgroundColor: glass, borderRadius: 12, paddingBottom: space.sm }}
    >
      <View style={{ width, height }}>
        <CourseLines map={map} />
        {markers.map(({ id, point, tint }) => (
          <RiderMarker key={id} point={point} size={8} tint={tint} />
        ))}
        <RiderMarker point={rider.map} size={9} />
      </View>
      <View
        style={{
          marginHorizontal: space.md,
          borderTopWidth: 1,
          borderColor: color.raised,
          paddingTop: space.xs,
        }}
      >
        <Text style={{ color: color.secondary, fontSize: 11, fontWeight: '600' }}>Elevation</Text>
      </View>
      <View style={{ width, height: profileHeight }}>
        <GradeLines segments={map.profile.main} thickness={2} />
        {map.profile.shortcuts.map((segments, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              width,
              height: profileHeight,
              opacity: i === rider.shortcut ? 1 : 0.25,
            }}
          >
            <GradeLines segments={segments} thickness={2} />
          </View>
        ))}
        <RiderMarker point={rider.profile} size={7} />
      </View>
    </View>
  )
}

const CourseLines = memo(function CourseLines({ map }: { map: Map }) {
  return (
    <>
      <GradeLines segments={map.segments} thickness={3} />
      {map.checkered.map(({ x, y, angle }, line) => (
        <View
          key={line}
          style={{
            position: 'absolute',
            left: x - finishWidth / 2,
            top: y - square,
            width: finishWidth,
            flexDirection: 'row',
            flexWrap: 'wrap',
            transform: [{ rotate: `${angle}rad` }],
          }}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <View
              key={i}
              style={{
                width: square,
                height: square,
                backgroundColor: (i + Math.floor(i / 6)) % 2 === 0 ? '#FFFFFF' : '#09060D',
              }}
            />
          ))}
        </View>
      ))}
    </>
  )
})

const GradeLines = memo(function GradeLines({
  segments,
  thickness,
}: {
  segments: MapSegment[]
  thickness: number
}) {
  return segments.map(({ from, to, tint }, i) => {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy) + 1
    return (
      <View
        key={i}
        style={{
          position: 'absolute',
          left: (from.x + to.x - length) / 2,
          top: (from.y + to.y - thickness) / 2,
          width: length,
          height: thickness,
          borderRadius: thickness / 2,
          backgroundColor: tint,
          transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
        }}
      />
    )
  })
})

function RiderMarker({
  point,
  size,
  tint = color.text,
}: {
  point: MapPoint
  size: number
  tint?: string
}) {
  return (
    <View
      style={{
        position: 'absolute',
        left: point.x - size / 2,
        top: point.y - size / 2,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tint,
        borderWidth: tint === color.text ? 2 : 1,
        borderColor: color.background,
      }}
    />
  )
}
