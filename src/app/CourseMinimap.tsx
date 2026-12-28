import { memo, useMemo, useState } from 'react'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import { color, space } from '../design/theme'
import { buildCourseMap, type MapPoint, type MapSegment } from '../race/courseMap'
import type { RaceTrackId } from '../race/protocol'
import type { TrackState } from '../race/trackProgress'
import { chipText, glass } from './RideHud'

const width = 184
const height = 120
const profileHeight = 44
export const stripHeight = 76
const gradeLegend = 'Grade runs from blue at minus 15 percent to red at plus 15 percent.'
const square = 3
const finishWidth = square * 6
type Map = NonNullable<ReturnType<typeof buildCourseMap>>
/** `lane` is the Shortcut a Ride is on. A Race or Route Ride has none, so it leaves it out. */
type Props = {
  courseId: RaceTrackId
  meters: number
  lane?: TrackState['lane']
  align?: 'flex-start' | 'flex-end'
  rivals?: Rival[]
  /** From `useElevationStrip`. The profile is then left out of the map, and gets a button here. */
  strip?: ElevationStripToggle
}
type Rival = { id: string; meters: number; tint: string }
type ElevationStripToggle = { shown: boolean; toggle: () => void }

/** On a phone, either way up, the elevation profile is its own strip. Undefined on a larger screen. */
export function useElevationStrip(): ElevationStripToggle | undefined {
  const { width, height } = useWindowDimensions()
  const [shown, setShown] = useState(true)
  if (Math.min(width, height) >= 600) return undefined
  return { shown, toggle: () => setShown((previous) => !previous) }
}

export function CourseMinimap({ align = 'flex-start', strip, ...course }: Props) {
  const [visible, setVisible] = useState(true)
  // Stacked buttons would push the map into the bottom controls of a phone held sideways.
  const short = useWindowDimensions().height < 500
  return (
    <View pointerEvents="box-none" style={{ alignItems: align }}>
      <View
        pointerEvents="box-none"
        style={{
          flexDirection: short ? 'row' : 'column',
          alignItems: short ? 'center' : align,
          gap: short ? space.xs : 0,
        }}
      >
        <ToggleChip
          label={visible ? 'Hide map' : 'Show map'}
          accessibilityLabel={visible ? 'Hide course map' : 'Show course map'}
          expanded={visible}
          onPress={() => setVisible((previous) => !previous)}
        />
        {strip && (
          <ToggleChip
            label={strip.shown ? 'Hide elevation' : 'Show elevation'}
            accessibilityLabel={strip.shown ? 'Hide elevation profile' : 'Show elevation profile'}
            expanded={strip.shown}
            onPress={strip.toggle}
          />
        )}
      </View>
      {visible && <CourseMap {...course} profile={!strip} />}
    </View>
  )
}

function ToggleChip({
  label,
  accessibilityLabel,
  expanded,
  onPress,
}: {
  label: string
  accessibilityLabel: string
  expanded: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ expanded }}
      onPress={onPress}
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
        {label}
      </Text>
    </Pressable>
  )
}

/** The rider and the rivals, on the map and on the profile. */
function place(map: Map, meters: number, lane: Props['lane'], rivals: Rival[]) {
  return {
    rider: map.rider({ dogMeters: meters, lane: lane ?? null }),
    markers: rivals.map(({ id, tint, meters }) => ({
      id,
      tint,
      ...map.rider({ dogMeters: meters, lane: null }),
    })),
  }
}

function CourseMap({
  courseId,
  meters,
  lane,
  rivals = [],
  profile,
}: Omit<Props, 'align' | 'strip'> & { profile: boolean }) {
  const withShortcuts = lane !== undefined
  const map = useMemo(
    () => buildCourseMap(courseId, withShortcuts, width, height, profileHeight),
    [courseId, withShortcuts],
  )
  if (!map) return null
  const { rider, markers } = place(map, meters, lane, rivals)
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={`Course map with your position${markers.length ? ' and your rivals' : ''}, ${profile ? 'a checkered start and finish line, and an elevation profile' : 'and a checkered start and finish line'}. ${gradeLegend}`}
      style={{
        width,
        backgroundColor: glass,
        borderRadius: 12,
        paddingBottom: profile ? space.sm : 0,
      }}
    >
      <View style={{ width, height }}>
        <CourseLines map={map} />
        {markers.map(({ id, map: point, tint }) => (
          <RiderMarker key={id} point={point} size={8} tint={tint} />
        ))}
        <RiderMarker point={rider.map} size={9} />
      </View>
      {profile && (
        <>
          <View
            style={{
              marginHorizontal: space.md,
              borderTopWidth: 1,
              borderColor: color.raised,
              paddingTop: space.xs,
            }}
          >
            <Text style={{ color: color.secondary, fontSize: 11, fontWeight: '600' }}>
              Elevation
            </Text>
          </View>
          <ElevationProfile
            map={map}
            width={width}
            height={profileHeight}
            rider={rider}
            markers={markers}
            size={7}
          />
        </>
      )}
    </View>
  )
}

/** The elevation profile across the full width, at the bottom edge of the screen. */
export function ElevationStrip({
  courseId,
  meters,
  rivals = [],
}: Pick<Props, 'courseId' | 'meters' | 'rivals'>) {
  const [stripWidth, setStripWidth] = useState(0)
  const map = useMemo(
    () =>
      stripWidth ? buildCourseMap(courseId, false, stripWidth, height, stripHeight) : undefined,
    [courseId, stripWidth],
  )
  const placed = map && place(map, meters, undefined, rivals)
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={`Elevation profile with your position${rivals.length ? ' and your rivals' : ''}. ${gradeLegend}`}
      onLayout={(e) => setStripWidth(e.nativeEvent.layout.width)}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: stripHeight,
        backgroundColor: glass,
      }}
    >
      {map && placed && (
        <ElevationProfile map={map} width={stripWidth} height={stripHeight} size={9} {...placed} />
      )}
    </View>
  )
}

/** `size` is the rider's dot; a rival's is one smaller. */
function ElevationProfile({
  map,
  width,
  height,
  rider,
  markers,
  size,
}: ReturnType<typeof place> & { map: Map; width: number; height: number; size: number }) {
  return (
    <View style={{ width, height }}>
      <GradeLines segments={map.profile.main} thickness={2} />
      {map.profile.shortcuts.map((segments, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            width,
            height,
            opacity: i === rider.shortcut ? 1 : 0.25,
          }}
        >
          <GradeLines segments={segments} thickness={2} />
        </View>
      ))}
      {markers.map(({ id, profile, tint }) => (
        <RiderMarker key={id} point={profile} size={size - 1} tint={tint} />
      ))}
      <RiderMarker point={rider.profile} size={size} />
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
