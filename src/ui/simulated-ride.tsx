import { useEffect, useState } from 'react'
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { buildPlan, type LevelType, type PlanInput } from '../core/plan'
import { availableDepths, type Progression, type RunOutcome } from '../core/progression'
import { createSimulatedClock } from '../core/simulated-clock'
import { startSimulatedRide } from '../core/simulated-ride'
import { simulatedTrainerProfiles, type SimulatedTrainerProfile } from '../core/trainer-simulator'
import { color, grades, radius, regions, space, touch, type } from '../design/theme'
import { exportRideFit } from './export-ride-fit'
import { driveRideClock } from './ride-clock'
import { profileLabels, TrainerButton } from './trainer-preview'

const levels = {
  endurance: { label: 'Endurance', minutes: [45, 60, 90, 120] },
  threshold: { label: 'Threshold', minutes: [30, 45, 60, 75] },
  vo2Max: { label: 'VO2 Max', minutes: [30, 45, 60, 75] },
} as const
const levelOptions: LevelType[] = ['endurance', 'threshold', 'vo2Max']
const phaseLabels = {
  warmUp: 'Warm-up',
  challenge: 'Challenge',
  recovery: 'Recovery',
  coolDown: 'Cool-down',
}
const outcomes = { pass: 'Pass', loss: 'Loss', unscored: 'Unscored' }
const badges = {
  grey: { label: '○ Grey', color: grades.Grey },
  cyan: { label: '◇ Cyan', color: grades.Cyan },
  magenta: { label: '▲ Magenta', color: grades.Magenta },
  gold: { label: '★ Gold', color: grades.Gold },
}
const provisionalFtp = 200

type Controller = Awaited<ReturnType<typeof startSimulatedRide>>
type Snapshot = ReturnType<Controller['getSnapshot']>

function ExportFit({ snapshot }: { snapshot: Snapshot }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  const press = async () => {
    setBusy(true)
    setMessage(undefined)
    const result = await exportRideFit(snapshot)
    setBusy(false)
    if (result !== 'shared') setMessage(result)
  }
  return (
    <>
      <TrainerButton
        label={busy ? 'Exporting…' : 'Export FIT'}
        disabled={busy}
        onPress={() => void press()}
      />
      {message && (
        <Text accessibilityRole="alert" style={styles.exportError}>
          {message}
        </Text>
      )}
    </>
  )
}

export function SimulatedRide({
  onBack,
  onOutcome,
  progression,
}: {
  onBack: () => void
  onOutcome: (outcome: RunOutcome) => void
  progression: Progression
}) {
  const [input, setInput] = useState<PlanInput>({
    levelType: 'endurance',
    durationMinutes: 45,
    depth: 1,
    ftpWatts: provisionalFtp,
  })
  const [profile, setProfile] = useState<SimulatedTrainerProfile>('perfect')
  const [accelerated, setAccelerated] = useState(false)
  const [session, setSession] = useState<{
    input: PlanInput
    profile: SimulatedTrainerProfile
    rate: number
    rideId: string
  }>()
  const level = levels[input.levelType]
  const region = regions[level.label]
  const depths = availableDepths(progression, input.levelType)
  const deepest = depths[depths.length - 1] ?? 1
  const plan = buildPlan(input)
  const challenges = plan.phases.filter(({ kind }) => kind === 'challenge')

  if (session) {
    const recorded = progression.rideHistory.find(({ rideId }) => rideId === session.rideId)
    return (
      <RideSession
        {...session}
        onOutcome={onOutcome}
        unlockedDepth={recorded?.unlockedDepth}
        onBack={() => setSession(undefined)}
      />
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <TrainerButton label="Back to home" onPress={onBack} />
      <View>
        <Text style={[styles.caption, { color: region.accent }]}>{region.name}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Simulated Ride
        </Text>
      </View>
      <Text style={styles.heading}>Level Type</Text>
      <View style={styles.row}>
        {levelOptions.map((option) => (
          <TrainerButton
            key={option}
            label={levels[option].label}
            selected={input.levelType === option}
            onPress={() =>
              setInput({
                ...input,
                levelType: option,
                durationMinutes: levels[option].minutes[0],
                depth: option === input.levelType ? input.depth : 1,
              })
            }
          />
        ))}
      </View>
      <Text style={styles.heading}>Duration</Text>
      <View style={styles.row}>
        {level.minutes.map((minutes) => (
          <TrainerButton
            key={minutes}
            label={`${minutes} min`}
            selected={input.durationMinutes === minutes}
            onPress={() => setInput({ ...input, durationMinutes: minutes })}
          />
        ))}
      </View>
      <Text style={styles.heading}>Depth {input.depth}</Text>
      <View style={styles.row}>
        <TrainerButton
          label="Decrease Depth"
          disabled={input.depth === 1}
          onPress={() =>
            setInput((previous) => ({ ...previous, depth: Math.max(1, previous.depth - 1) }))
          }
        />
        <TrainerButton
          label="Increase Depth"
          disabled={input.depth === deepest}
          onPress={() =>
            setInput((previous) => ({ ...previous, depth: Math.min(deepest, previous.depth + 1) }))
          }
        />
      </View>
      <Text style={styles.heading}>Rider profile</Text>
      <View style={styles.row}>
        {simulatedTrainerProfiles.map((option) => (
          <TrainerButton
            key={option}
            label={profileLabels[option]}
            selected={profile === option}
            onPress={() => setProfile(option)}
          />
        ))}
      </View>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.heading}>
          Plan summary
        </Text>
        <Text style={styles.body}>
          {level.label} · {input.durationMinutes} min · Depth {input.depth}
        </Text>
        <Text style={styles.caption}>Provisional FTP {provisionalFtp} W</Text>
        <Text style={styles.body}>
          {challenges.length} Challenges at {challenges[0]?.targetWatts} W
        </Text>
        <Text style={styles.caption}>
          {plan.phases
            .map(
              (phase, index) =>
                `${index ? ' · ' : ''}${phaseLabels[phase.kind]} ${time(phase.durationMs)}`,
            )
            .join('')}
        </Text>
      </View>
      {__DEV__ && (
        <TrainerButton
          label="Developer: 30× simulated time"
          selected={accelerated}
          onPress={() => setAccelerated((value) => !value)}
        />
      )}
      <TrainerButton
        primary
        label="Start Ride"
        onPress={() =>
          setSession({
            input,
            profile,
            rate: __DEV__ && accelerated ? 30 : 1,
            rideId: String(progression.rideHistory.length + 1),
          })
        }
      />
    </ScrollView>
  )
}

function RideSession({
  input,
  profile,
  rate,
  rideId,
  unlockedDepth,
  onOutcome,
  onBack,
}: {
  input: PlanInput
  profile: SimulatedTrainerProfile
  rate: number
  rideId: string
  unlockedDepth: number | null | undefined
  onOutcome: (outcome: RunOutcome) => void
  onBack: () => void
}) {
  const [controller, setController] = useState<{ ride: Controller; refresh: () => void }>()
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [failed, setFailed] = useState(false)
  const { width, height, fontScale } = useWindowDimensions()
  const landscape = width > height
  const compact = landscape || height <= 667 || width < 360 || fontScale >= 1.3

  useEffect(() => {
    let cancelled = false
    let dispose: (() => void) | undefined
    const clock = createSimulatedClock()
    void startSimulatedRide(input, clock, profile)
      .then((ride) => {
        if (cancelled) {
          ride.dispose()
          return
        }
        let recorded = false
        const refresh = () => {
          const next = ride.getSnapshot()
          setSnapshot(next)
          if (next.outcome && !recorded) {
            recorded = true
            stop()
            onOutcome({ ...next.outcome, rideId, regionId: input.levelType })
          }
        }
        const stop = driveRideClock(clock, rate, refresh)
        dispose = () => {
          stop()
          ride.dispose()
        }
        setController({ ride, refresh })
        refresh()
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      dispose?.()
    }
  }, [input, onOutcome, profile, rate, rideId])

  if (!controller || !snapshot) {
    return (
      <View style={styles.page}>
        <Text accessibilityRole="header" style={styles.title}>
          {failed ? 'Could not start the Ride' : 'Connecting Simulated Trainer…'}
        </Text>
        <TrainerButton label="Back to Plan" onPress={onBack} />
      </View>
    )
  }

  function act(action: () => void) {
    action()
    controller?.refresh()
  }

  const { summary, challenges, phase, status, connected, telemetry } = snapshot
  const paused = status === 'paused'
  const connectionLabel = !connected
    ? '⚠ Trainer disconnected. Ride paused.'
    : paused
      ? 'Trainer connected. Ride paused until you resume.'
      : 'Simulated Trainer connected'
  const results = (
    <>
      <Text accessibilityRole="header" style={styles.heading}>
        Challenge results
      </Text>
      {challenges.length === 0 && (
        <Text style={styles.caption}>Results appear after each Challenge.</Text>
      )}
      {challenges.map(({ challengeId, compliance, reward }, index) => (
        <View key={challengeId} style={[styles.panel, styles.result]}>
          <Text style={styles.body}>
            Challenge {index + 1} · {outcomes[compliance.outcome]}
          </Text>
          <Text style={[styles.caption, reward && { color: badges[reward.grade].color }]}>
            {reward ? badges[reward.grade].label : 'No Grade'}
          </Text>
        </View>
      ))}
    </>
  )

  if (summary) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={styles.title}>
          {status === 'forfeit' ? 'Ride forfeited' : 'Ride complete'}
        </Text>
        <Text style={styles.caption}>
          {levels[input.levelType].label} · Depth {input.depth} · {time(snapshot.riddenMs)} ridden
        </Text>
        <View style={styles.panel}>
          <View style={styles.row}>
            <Metric label="Passes" value={String(summary.passes)} />
            <Metric label="Streak" value={String(summary.streak)} />
            <Metric label="Bones" value={String(summary.bones)} />
          </View>
          {unlockedDepth !== undefined && (
            <Text style={styles.body}>
              {unlockedDepth === null ? 'Depth unchanged' : `Depth ${unlockedDepth} unlocked`}
            </Text>
          )}
          <Text style={styles.body}>Grades</Text>
          <Text style={styles.caption}>
            {summary.grades
              .map((grade) => (grade ? badges[grade].label : 'Unscored'))
              .join(' · ') || 'No Grades earned'}
          </Text>
        </View>
        {results}
        <ExportFit snapshot={snapshot} />
        <TrainerButton primary label="Back to Plan" onPress={onBack} />
      </ScrollView>
    )
  }

  const pauseLabel = paused ? 'Resume Ride' : 'Pause Ride'
  const togglePause = () => act(paused ? controller.ride.resume : controller.ride.pause)
  const confirmForfeit = () => {
    act(controller.ride.pause)
    if (controller.ride.getSnapshot().summary) return
    Alert.alert(
      'Forfeit this Ride?',
      'Your Ride is paused. Forfeit to end it and see your results.',
      [
        { text: 'Keep Ride', style: 'cancel' },
        { text: 'Forfeit', style: 'destructive', onPress: () => act(controller.ride.forfeit) },
      ],
    )
  }

  const controls = (
    <View style={styles.row}>
      {compact ? (
        <>
          <RideIconButton
            primary
            disabled={!connected}
            label={pauseLabel}
            icon={paused ? '▶' : 'Ⅱ'}
            onPress={togglePause}
          />
          <RideIconButton label="Forfeit" icon="■" onPress={confirmForfeit} />
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.caption,
              { flex: 1, alignSelf: 'center', color: connected ? color.text : color.warning },
            ]}
          >
            {!connected
              ? 'Disconnected'
              : paused
                ? 'Paused · Resume ▶'
                : phase
                  ? phaseLabels[phase]
                  : 'Ride'}
          </Text>
        </>
      ) : (
        <>
          <TrainerButton primary disabled={!connected} label={pauseLabel} onPress={togglePause} />
          <TrainerButton label="Forfeit" onPress={confirmForfeit} />
        </>
      )}
    </View>
  )

  const surgeActive = snapshot.surgeRemainingMs > 0
  const surgeCharges = snapshot.surgeChargesRemaining
  const surgeDisabled =
    phase !== 'challenge' || paused || !connected || surgeCharges === 0 || surgeActive
  const surgeLabel = surgeActive
    ? `Surging · ${time(snapshot.surgeRemainingMs, true)}`
    : `Surge · ${surgeCharges} left`
  const surgeButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        surgeActive
          ? `Surge active, ${time(snapshot.surgeRemainingMs, true)} remaining, ${surgeCharges} charges left`
          : `Surge, ${surgeCharges} charges left`
      }
      accessibilityState={{ disabled: surgeDisabled, selected: surgeActive }}
      disabled={surgeDisabled}
      onPress={() => act(() => void controller.ride.surge())}
      style={({ pressed }) => [
        styles.surgeButton,
        compact && styles.compactSurgeButton,
        surgeActive && styles.activeSurgeButton,
        pressed && styles.pressedIconButton,
        surgeDisabled && !surgeActive && styles.disabledIconButton,
      ]}
    >
      <Text allowFontScaling={false} style={[styles.heading, styles.primaryIcon]}>
        {surgeLabel}
      </Text>
    </Pressable>
  )

  const instruments = [
    { label: 'Elapsed', shortLabel: 'Elapsed', value: time(snapshot.riddenMs) },
    {
      label: 'Phase remaining',
      shortLabel: 'Left',
      value: snapshot.phaseRemainingMs === null ? '—' : time(snapshot.phaseRemainingMs, true),
    },
    {
      label: 'Target watts',
      shortLabel: 'Target W',
      value: snapshot.targetWatts === null ? '—' : String(snapshot.targetWatts),
    },
    {
      label: 'Actual watts',
      shortLabel: 'Actual W',
      value: telemetry ? String(telemetry.powerWatts) : '—',
    },
    {
      label: 'Cadence (RPM)',
      shortLabel: 'RPM',
      value: telemetry ? String(telemetry.cadenceRpm) : '—',
    },
  ]
  const instrument = ({ label, shortLabel, value }: (typeof instruments)[number]) => (
    <Metric key={label} label={label} value={value} shortLabel={compact ? shortLabel : label} />
  )
  const statusDetails = (
    <View style={styles.statusDetails}>
      <Text
        style={[styles.caption, { color: connected ? color.connected : color.warning }]}
        accessibilityLiveRegion="polite"
      >
        {connectionLabel}
        {rate > 1 ? ' · 30× time' : ''}
      </Text>
      <Text accessibilityRole="header" style={styles.heading}>
        {phase ? phaseLabels[phase] : 'Ride'}
      </Text>
      {!telemetry && (
        <Text style={styles.caption}>
          {connected ? 'Waiting for telemetry…' : 'Telemetry unavailable'}
        </Text>
      )}
    </View>
  )

  return (
    <View style={[styles.livePage, compact && styles.compactPage]}>
      {controls}
      <View style={[styles.panel, compact && styles.compactPanel]}>
        {!compact && statusDetails}
        {landscape ? (
          <View style={styles.metricRow}>{instruments.map(instrument)}</View>
        ) : (
          <>
            <View style={styles.metricRow}>{instruments.slice(0, 2).map(instrument)}</View>
            <View style={styles.metricRow}>{instruments.slice(2).map(instrument)}</View>
          </>
        )}
      </View>
      {surgeButton}
      <ScrollView style={styles.rideScroll} contentContainerStyle={styles.resultsContent}>
        {compact && statusDetails}
        {results}
      </ScrollView>
    </View>
  )
}

function Metric({
  label,
  value,
  shortLabel,
}: {
  label: string
  value: string
  shortLabel?: string
}) {
  const live = shortLabel !== undefined
  return (
    <View
      style={live ? styles.liveMetric : styles.metric}
      accessible
      accessibilityLabel={`${label}, ${value === '—' ? 'unavailable' : value}`}
    >
      <Text adjustsFontSizeToFit={live} numberOfLines={live ? 2 : undefined} style={styles.caption}>
        {shortLabel ?? label}
      </Text>
      <Text adjustsFontSizeToFit={live} numberOfLines={live ? 1 : undefined} style={styles.number}>
        {value}
      </Text>
    </View>
  )
}

function RideIconButton({
  label,
  icon,
  primary,
  disabled,
  onPress,
}: {
  label: string
  icon: string
  primary?: boolean
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        primary && styles.primaryIconButton,
        pressed && styles.pressedIconButton,
        disabled && styles.disabledIconButton,
      ]}
    >
      <Text allowFontScaling={false} style={[styles.heading, primary && styles.primaryIcon]}>
        {icon}
      </Text>
    </Pressable>
  )
}

function time(ms: number, roundUp = false) {
  const seconds = roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: space.lg, gap: space.md },
  livePage: {
    flex: 1,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    padding: space.lg,
    gap: space.md,
  },
  compactPage: { padding: space.sm, gap: space.sm },
  compactPanel: { padding: space.sm, gap: space.xs },
  metricRow: { flexDirection: 'row', gap: space.sm },
  liveMetric: { flex: 1, minWidth: 0 },
  iconButton: {
    width: touch.minimum,
    height: touch.minimum,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: color.raised,
    borderWidth: 1,
    borderColor: color.outline,
  },
  primaryIconButton: { backgroundColor: color.primary, borderColor: color.primary },
  surgeButton: {
    minHeight: touch.recovery,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: grades.Magenta,
    borderWidth: 1,
    borderColor: grades.Magenta,
  },
  compactSurgeButton: { minHeight: touch.minimum },
  activeSurgeButton: { backgroundColor: color.primary, borderColor: color.focus, borderWidth: 2 },
  primaryIcon: { color: color.onPrimary },
  pressedIconButton: { borderColor: color.focus },
  disabledIconButton: { opacity: 0.5 },
  statusDetails: { gap: space.xs },
  rideScroll: { flex: 1 },
  resultsContent: { gap: space.md, paddingBottom: space.lg },
  title: { ...type.title, color: color.text },
  heading: { ...type.heading, color: color.text },
  body: { ...type.body, color: color.text },
  exportError: { ...type.caption, color: color.error },
  caption: { ...type.caption, color: color.secondary },
  number: { ...type.heading, fontVariant: ['tabular-nums'], color: color.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  panel: {
    backgroundColor: color.panel,
    borderRadius: radius.panel,
    padding: space.md,
    gap: space.sm,
  },
  metric: { flexGrow: 1, flexShrink: 1, paddingRight: space.xs },
  result: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    flexWrap: 'wrap',
  },
})
