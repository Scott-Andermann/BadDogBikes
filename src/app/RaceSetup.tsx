import { useState } from 'react'
import { Image, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native'
import { color, displayFont, radius, space } from '../design/theme'
import { clock } from '../racing/raceDisplay'
import { raceTuning } from '../racing/raceSim'
import { raceStart, warmupDuration } from '../racing/raceStart'
import { raceCourse, raceCourses, raceLaps, raceMinutes } from './raceCourse'
import { formatKm } from './routeFormat'
import { DifficultySlider } from './DifficultySlider'
import { TrackRibbon } from './TrackRibbon'
import { ScreenHeader, Step, Toggle } from './ui'
import { Wheel } from './Wheel'
import type { RaceTrackId } from '../race/protocol'
import { raceLab } from '../race/raceMeter'

export type RacePick = {
  track: RaceTrackId
  laps: number
  warmupSeconds: number
  cardsEnabled: boolean
  fieldSize: number
  /** Fixed in the test mode, to ride the same Race again. */ seed?: number
}
export type RaceChoice = RacePick & { clock: 1 | 3; onTrainer: boolean }

/** Picks a course, a number of laps and a warm-up. A Race is never set by time. */
export function RaceSetup({
  rider,
  difficulty,
  onDifficulty,
  pick,
  onPick,
  onBack,
  onStart,
}: {
  rider: { ftp: number; riderKg: number }
  /** Kept with the Profile, unlike the rest of the pick. */
  difficulty: number
  onDifficulty: (level: number) => void
  pick: RacePick
  onPick: (pick: RacePick) => void
  onBack: () => void
  onStart: () => void
}) {
  const { width, height } = useWindowDimensions()
  const wide = width > height
  const course = raceCourse(pick.track)
  const laps = Math.min(pick.laps, course.maxLaps)
  const minutes = Math.max(1, Math.round(raceMinutes(course, laps, rider)))
  const setLaps = (laps: number) => onPick({ ...pick, laps })
  const setWarmup = (warmupSeconds: number) => onPick({ ...pick, warmupSeconds })

  const header = <ScreenHeader title="Select track" onBack={onBack} />

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      {!wide && header}
      <View
        style={{
          flex: 1,
          flexDirection: wide ? 'row' : 'column',
          width: '100%',
          maxWidth: wide ? 1000 : 560,
          alignSelf: 'center',
        }}
      >
        <View style={{ flex: 1, minHeight: 0 }}>
          {wide && header}
          <Hero course={course} />
          <Stats course={course} />
        </View>
        <View
          style={{
            padding: space.lg,
            paddingTop: space.sm,
            gap: space.sm,
            justifyContent: 'center',
            ...(wide && { flex: 1 }),
          }}
        >
          <View style={row}>
            <Label tint={course.accent}>Track</Label>
            <View style={{ flex: 1 }}>
              <Wheel
                label="Track"
                options={raceCourses}
                value={pick.track}
                tint={course.accent}
                onChange={(track) => onPick({ ...pick, track })}
              />
            </View>
          </View>
          <View style={row}>
            <Label>Laps</Label>
            <Stepper
              key={course.id}
              value={String(laps)}
              label="Laps"
              inputMode="numeric"
              less="Fewer laps"
              more="More laps"
              least={laps <= 1}
              most={laps >= course.maxLaps}
              editable={course.maxLaps > 1}
              onEdit={(text) => {
                const value = raceLaps(course, text)
                if (value !== null) setLaps(value)
              }}
              onStep={(by) => setLaps(Math.max(1, Math.min(course.maxLaps, laps + by)))}
            />
          </View>
          <View style={row}>
            <Label>Warm-up</Label>
            <Stepper
              value={clock(pick.warmupSeconds)}
              label="Warm-up in minutes and seconds"
              inputMode="text"
              less="Shorter warm-up"
              more="Longer warm-up"
              least={pick.warmupSeconds === 0}
              most={pick.warmupSeconds === raceStart.mostWarmupSeconds}
              onEdit={(text) => {
                const value = warmupDuration(text)
                if (value !== null) setWarmup(value)
              }}
              onStep={(by) =>
                setWarmup(
                  Math.max(
                    0,
                    Math.min(
                      raceStart.mostWarmupSeconds,
                      pick.warmupSeconds + by * raceStart.warmupStepSeconds,
                    ),
                  ),
                )
              }
            />
          </View>
          <View style={row}>
            <Label>Difficulty</Label>
            <DifficultySlider value={difficulty} onChange={onDifficulty} />
          </View>
          <Toggle
            label="Race cards"
            note="Earn power-ups by riding above FTP."
            on={pick.cardsEnabled}
            onPress={() => onPick({ ...pick, cardsEnabled: !pick.cardsEnabled })}
          />
          <View style={row}>
            <Label>Riders</Label>
            <Stepper
              value={String(pick.fieldSize)}
              label="Riders"
              inputMode="numeric"
              editable={false}
              onEdit={() => {}}
              less="Fewer riders"
              more="More riders"
              least={pick.fieldSize <= raceTuning.leastField}
              most={pick.fieldSize >= raceTuning.mostField}
              onStep={(by) => onPick({ ...pick, fieldSize: pick.fieldSize + by })}
            />
          </View>
          {raceLab && (
            <View style={row}>
              <Label>Seed</Label>
              <Stepper
                value={pick.seed === undefined ? 'Any' : `#${pick.seed}`}
                label="Seed"
                inputMode="numeric"
                editable={false}
                onEdit={() => {}}
                less="Lower seed"
                more="Higher seed"
                least={pick.seed === undefined}
                most={false}
                onStep={(by) => onPick({ ...pick, seed: (pick.seed ?? 0) + by || undefined })}
              />
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Race, ${formatKm(course.lapMeters * laps)}, about ${minutes} minutes`}
            onPress={onStart}
            style={({ pressed }) => ({
              minHeight: 64,
              borderRadius: radius.panel,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? color.pressed : color.primary,
            })}
          >
            <Text style={{ color: color.onPrimary, fontFamily: displayFont, fontSize: 23 }}>
              Race
            </Text>
            <Text style={{ color: color.onPrimary, fontSize: 14, fontWeight: '600' }}>
              {formatKm(course.lapMeters * laps)}, about {minutes} min
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

/** What one lap is like. */
function Stats({ course }: { course: ReturnType<typeof raceCourse> }) {
  const stats = [
    { label: 'Lap length', value: formatKm(course.lapMeters) },
    { label: 'Elevation gain per lap', value: `${Math.round(course.climbMeters)} m` },
  ]
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.xxl }}>
      {stats.map(({ label, value }) => (
        <View
          key={label}
          accessible
          accessibilityLabel={`${label}, ${value}`}
          style={{ alignItems: 'center', minWidth: 80 }}
        >
          <Text style={{ color: color.text, fontSize: 18, fontWeight: '800' }}>{value}</Text>
          <Text style={{ color: color.secondary, fontSize: 13 }}>{label}</Text>
        </View>
      ))}
    </View>
  )
}

/** A porthole onto the course's scenery, with its map lying across the bottom. */
function Hero({ course }: { course: ReturnType<typeof raceCourse> }) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  const size = Math.round(Math.min(box.width - space.lg * 2, (box.height - 24) / 1.1, 360))
  const port = Math.round(size * 0.8)
  return (
    <View
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      style={{
        flex: 1,
        minHeight: 0,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {size > 60 && (
        <View style={{ width: size, height: Math.round(size * 1.1), alignItems: 'center' }}>
          <View
            style={{
              width: port,
              height: port,
              borderRadius: port / 2,
              borderWidth: 7,
              borderColor: course.accent,
              overflow: 'hidden',
            }}
          >
            {/* The scenery above and beside the Dog in the picture. */}
            <Image
              source={course.art}
              accessible={false}
              resizeMode="cover"
              style={{
                position: 'absolute',
                left: port * -0.62,
                top: 0,
                width: port * 2.22,
                height: port * 1.37,
              }}
            />
          </View>
          <View style={{ position: 'absolute', top: Math.round(port - size * 0.5) }}>
            <TrackRibbon
              id={course.id}
              tint={course.accent}
              startTint={course.route ? color.primary : color.text}
              size={size}
            />
          </View>
        </View>
      )}
    </View>
  )
}

const row = { flexDirection: 'row', gap: space.sm } as const
const cell = { backgroundColor: color.panel, borderRadius: radius.control, minHeight: 56 } as const

function Stepper({
  value,
  label,
  inputMode,
  editable = true,
  less,
  more,
  least,
  most,
  onEdit,
  onStep,
}: {
  value: string
  label: string
  inputMode: 'numeric' | 'text'
  editable?: boolean
  less: string
  more: string
  least: boolean
  most: boolean
  onEdit: (text: string) => void
  onStep: (by: 1 | -1) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const step = (by: 1 | -1) => {
    setDraft(null)
    onStep(by)
  }
  return (
    <View
      style={[
        cell,
        {
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 4,
        },
      ]}
    >
      <Step label={less} glyph="−" disabled={least} onPress={() => step(-1)} />
      <TextInput
        accessibilityLabel={label}
        editable={editable}
        value={draft ?? value}
        inputMode={inputMode}
        enterKeyHint="done"
        selectTextOnFocus
        onChangeText={(text) => {
          setDraft(text)
          onEdit(text)
        }}
        onBlur={() => setDraft(null)}
        style={{
          flex: 1,
          minWidth: 0,
          padding: 0,
          textAlign: 'center',
          color: color.text,
          fontSize: 20,
          fontWeight: '800',
          fontVariant: ['tabular-nums'],
        }}
      />
      <Step label={more} glyph="+" disabled={most} onPress={() => step(1)} />
    </View>
  )
}

const Label = ({ tint, children }: { tint?: string; children: string }) => (
  <View
    style={[
      cell,
      { width: 96, alignItems: 'center', justifyContent: 'center' },
      tint !== undefined && { backgroundColor: tint },
    ]}
  >
    <Text
      style={{
        color: tint === undefined ? color.text : color.onPrimary,
        fontSize: 17,
        fontWeight: '800',
      }}
    >
      {children}
    </Text>
  </View>
)
