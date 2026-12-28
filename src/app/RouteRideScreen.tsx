import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Image, Platform, Pressable, Text, View } from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import type { PairedTrainer } from '../ble/sensors'
import { createRideDistance } from '../core/ride-distance'
import type { Peaks } from '../core/ride-metrics'
import { createRideRecorder } from '../core/ride-recorder'
import type { RideRecording } from '../core/ride-fit'
import { createSimulatedClock } from '../core/simulated-clock'
import { art } from '../design/art'
import { color, space } from '../design/theme'
import { useReducedMotion } from '../kennel/useReducedMotion'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { rigMessage, routeFrame, type RaceTrackId } from '../race/protocol'
import { riddenMeters, type RouteLayout } from '../race/routes'
import { createLapChase, type GhostView } from '../route/lapChase'
import type { GhostLap } from '../route/ghost'
import {
  currentLap,
  rideMeters,
  routeSlope,
  startMeters,
  startRoute,
  type RouteState,
} from '../route/routeSim'
import { createRouteTrainer } from '../route/routeTrainer'
import { routeElevation } from '../route/slope'
import { nearingCorner, nearTrap, type TrapResult } from '../route/speedTraps'
import { CourseMinimap, ElevationStrip, stripHeight, useElevationStrip } from './CourseMinimap'
import { openGhost } from './ghostStore'
import { createNotices, lapBannerText, visibleLapTime } from './lapTimeBanner'
import { calloutText, createLiveWatts, recordLive } from './peakWatch'
import { routeBestKey, type Profile, type RouteResult, type TrapSoundSettings } from './profile'
import {
  Banner,
  Chip,
  DataRow,
  Notice,
  NoticeVoice,
  Pad,
  Sheet,
  glass,
  type Cell,
  webKey,
} from './RideHud'
import { driveRideClock } from './rideClock'
import { demoStep, demoTick } from './routeDemo'
import { formatGap, formatKm, formatTime, routeProfile } from './routeFormat'
import { addLapTimes, routeRideEnd } from './rideResults'
import { trapCard } from './trapCard'
import { TrapCardView, useCardCoversCorners } from './TrapCardView'
import { useRideRecords } from './useRideRecords'
import { AchievementPopup } from './AchievementPopup'
import { AchievementPopupsContext } from './achievementPopups'
import { liveAchievements } from './achievements'
import { useTrapSounds } from './useTrapSounds'
import { Bar, Button, H, Toggle } from './ui'

/** What the Route Ride hands back: the result the profile needs, plus the trap results the summary shows. */
/** How far before the line a Time Trial starts, so every timed lap is a rolling one. */
const runUpMeters = 200
const ghostTint = '#B9E9FF'

export type RouteRideEnd = {
  result: RouteResult
  traps: TrapResult[]
  recording?: RideRecording
  /** The Ghost as the Ride started, for the chart file only. */
  ghostBefore?: GhostLap | null
  /** Where and when the Ride ended, on the recording's scale, for timing the climbs. */
  courseEnd?: { rideSeconds: number; courseMeters: number }
  /** Saved separately on older Rides whose finish times included penalties. */
  ridingSeconds?: number
}

export function RouteRideScreen({
  profile,
  layout,
  laps,
  timeTrial = false,
  trainer,
  pendingRideSaves,
  onTrapSounds,
  onFinish,
}: {
  profile: Profile
  layout: RouteLayout
  laps: number
  timeTrial?: boolean
  trainer: PairedTrainer | null
  pendingRideSaves: Promise<void>
  onTrapSounds: (change: Partial<TrapSoundSettings>) => void
  onFinish: (end: RouteRideEnd) => void
}) {
  useKeepAwake()
  const host = useRaceHost()
  const sim = useRef<RouteState>(
    startRoute(layout, { ftp: profile.ftp, riderKg: profile.riderKg }, laps, {
      seed: Date.now(),
      easeOff: profile.brakeOnEase,
      runUp: timeTrial ? runUpMeters : undefined,
    }),
  )
  const [ghost] = useState(() => openGhost(layout, trainer ? 'trainer' : 'pads'))
  const [chase] = useState(() => createLapChase(ghost, timeTrial))
  const ghostBefore = useRef<GhostLap | null>(null)
  const [, render] = useState(0)
  const lapTimes = useRef<number[]>([])
  const [notices] = useState(createNotices)
  const { popups } = useContext(AchievementPopupsContext)
  const [peakBests] = useState<Peaks>({})
  const [liveWatts] = useState(() => createLiveWatts(peakBests))
  const records = useRideRecords(pendingRideSaves, layout.id as RaceTrackId)
  Object.assign(peakBests, records?.peaks)
  /** Shows the lap just timed. The clock's handler is set up once, so it calls the latest one. */
  const showLap = useRef(() => {})
  showLap.current = () => {
    const averageWatts = liveWatts.endLap(lapTimes.current.at(-1)!)
    // The run-up to a Time Trial is not a lap.
    const times = lapTimes.current.slice(timeTrial ? 1 : 0)
    const seconds =
      laps < 2 ? undefined : visibleLapTime(profile.lapTimeDisplay, times, records?.bestLapSeconds)
    // Pad watts are made up, so a lap on them isn't held against a real one.
    if (seconds !== undefined)
      notices.offer(
        'lap',
        lapBannerText(
          times.length,
          seconds,
          averageWatts,
          trainer ? records?.bestLapSeconds : null,
          // The time beside the distance is the Ghost's, not this one.
          timeTrial ? 'your best' : undefined,
        ),
        performance.now(),
      )
  }
  const held = useRef({ pedal: false, push: false })
  const [fast, setFastState] = useState(false)
  const fastRef = useRef(false)
  const reduceMotion = useReducedMotion()
  const reducedMotion = useRef(reduceMotion)
  reducedMotion.current = reduceMotion
  const cardCovers = useCardCoversCorners()
  const strip = useElevationStrip()
  const done = useRef(false)
  const distance = useRef(createRideDistance()).current
  const recorder = useRef<ReturnType<typeof createRideRecorder> | null>(null)
  const paused = useRef(false)
  const [silent, setSilent] = useState(false)
  const [reading, setReading] = useState<number | null>(null)
  /** A long name, many laps and a heart rate take two lines on a phone, which moves the map down. */
  const [chipHeight, setChipHeight] = useState(22)
  const { hear: hearTraps, chime } = useTrapSounds(profile, paused.current)
  const connected = !trainer || trainer.link.getConnectionState() === 'connected'

  const pause = () => {
    paused.current = true
    distance.breakSegment()
    recorder.current?.pause()
    render((n) => n + 1)
  }
  const resume = () => {
    if (trainer?.link.getConnectionState() !== 'connected') return
    paused.current = false
    recorder.current?.resume()
    render((n) => n + 1)
  }
  const report = useRef(onFinish)
  report.current = onFinish
  const trackId = layout.id as RaceTrackId

  const hold = (input: 'pedal' | 'push', on: boolean) => {
    held.current = { ...held.current, [input]: on }
    render((n) => n + 1)
  }
  const setFast = (on: boolean) => {
    fastRef.current = on
    setFastState(on)
  }

  /** Reports the Ride once, whether it ends at the line or by Forfeit, and stops the clock. */
  const finish = (forfeited: boolean) => {
    if (done.current) return
    done.current = true
    const s = sim.current
    recorder.current?.stop()
    report.current(
      routeRideEnd({
        state: s,
        forfeited,
        lapTimes: lapTimes.current,
        onTrainer: trainer !== null,
        record: {
          bestLapSeconds: ghost.best()?.seconds ?? null,
          attempts: ghost.record().attempts,
        },
        trainerDistanceMeters: distance.meters(),
        recording: recorder.current?.recording(),
        ghostBefore: ghostBefore.current,
      }),
    )
  }

  useEffect(() => {
    // Asked for before any lap can be offered, so it runs first and sees the Ghost this Ride set out against.
    void ghost.ready().then(() => {
      ghostBefore.current = ghost.best()
    })
    host.send({
      ...rigMessage(trackId, profile.rig, []),
      startsRide: true,
      ...(timeTrial && { ghost: true }),
    })
    const clock = createSimulatedClock()
    if (trainer) {
      recorder.current = recordLive(createRideRecorder(Date.now), liveWatts, Date.now, (best) =>
        notices.offer('best', calloutText(best), performance.now()),
      )
      recorder.current.setDistance(0)
    }
    const stopTelemetry = trainer?.link.subscribeTelemetry((heard) => recorder.current?.hear(heard))
    const routeTrainer = trainer && createRouteTrainer(trainer.link, profile.ftp, Date.now)
    const step = () => {
      if (done.current || paused.current || sim.current.finished) return
      const previous = sim.current
      const next = routeTrainer
        ? routeTrainer.step(sim.current, demoTick)
        : demoStep(
            sim.current,
            { pedaling: held.current.pedal || held.current.push, push: held.current.push },
            fastRef.current,
          )
      const previousLaps = lapTimes.current.length
      addLapTimes(lapTimes.current, previous, next)
      if (lapTimes.current.length > previousLaps) showLap.current()
      chase.step(previous, next)
      sim.current = next
      hearTraps(next)
      recorder.current?.setDistance(riddenMeters(layout, next.meters - startMeters(next)))
      recorder.current?.setContext({
        rideSeconds: next.seconds,
        courseMeters: next.meters,
        speedKmh: next.speed * 3.6,
        elevationMeters: routeElevation(layout, next.meters),
      })
      if (next.traps.results.length > previous.traps.results.length) {
        recorder.current?.mark('trap')
        popups.offer(liveAchievements(next.traps.results, layout.id, profile.achievements))
      }
      if (next.traps.spill && !previous.traps.spill) recorder.current?.mark('spill')
    }
    const stopStep = clock.every(demoTick * 1000, step)
    const stopClock = driveRideClock(clock, 1, (at) => {
      if (done.current) return
      host.send({
        ...routeFrame(
          sim.current,
          reducedMotion.current,
          paused.current,
          chase.view(sim.current)?.meters,
        ),
        at,
      })
      if (sim.current.finished) {
        finish(false)
        return
      }
      if (routeTrainer) {
        setSilent(routeTrainer.silent())
        setReading(routeTrainer.reading())
      }
      render((n) => n + 1)
    })
    const stopWatching = trainer?.link.subscribeConnectionState((state) => {
      if (state !== 'connected') pause()
      else render((n) => n + 1)
    })
    const stopDistance = trainer?.link.subscribeDistance((meters) => {
      if (!paused.current && !done.current) distance.hear(meters)
    })
    const appState =
      trainer &&
      AppState.addEventListener('change', (state) => {
        if (state !== 'active') pause()
      })
    if (trainer && trainer.link.getConnectionState() !== 'connected') pause()
    return () => {
      stopClock()
      stopStep()
      stopWatching?.()
      stopDistance?.()
      stopTelemetry?.()
      appState?.remove()
      routeTrainer?.stop()
      trainer?.release()
    }
  }, [])

  // Keyboard on web: hold Space to pedal, hold P to push, F for ×5.
  useEffect(() => {
    if (trainer || Platform.OS !== 'web' || typeof document === 'undefined') return
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        if (!held.current.pedal) hold('pedal', true)
      }
      if (e.code === 'KeyP' && !held.current.push) hold('push', true)
      if (e.code === 'KeyF' && !e.repeat) setFast(!fastRef.current)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') hold('pedal', false)
      if (e.code === 'KeyP') hold('push', false)
    }
    const release = () => {
      held.current = { pedal: false, push: false }
      render((n) => n + 1)
    }
    window.addEventListener('blur', release)
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
    }
  }, [])

  const s = sim.current
  const kmh = s.speed * 3.6
  const slope = Math.round(routeSlope(layout, s.meters) * 100)
  const card = trapCard(s, profile.brakePrompts)
  const best = timeTrial
    ? ghost.best()?.seconds
    : profile.routeBests[routeBestKey(layout.id, s.laps)]
  const chasing = chase.view(s)
  const runUp = s.meters < layout.lengthMeters && timeTrial
  const lapLabel = !timeTrial
    ? s.laps > 1
      ? ` · Lap ${currentLap(s)}/${s.laps}`
      : ''
    : runUp
      ? ' · Run-up'
      : ` · Lap ${currentLap(s) - 1}/${s.laps - 1}`
  const metersLeft = runUp ? layout.lengthMeters - s.meters : rideMeters(s) - s.meters
  const slowed = fast && nearTrap(s)
  const heartRate = trainer?.link.getHeartRate()
  // A crash is news at once; only the next corner comes first.
  const cornering = nearingCorner(s)
  const popup = popups.view(performance.now(), cornering || paused.current)
  const notice = notices.view(performance.now(), popup !== null || card !== null || paused.current)
  const watts = trainer ? reading : s.power
  const cells: Cell[] = [
    { label: 'km/h', value: `${Math.round(kmh)}`, tint: color.text },
    // No reading takes no room: 0 W would look like one.
    ...(watts === null
      ? []
      : [{ label: 'Watts', value: `${Math.round(watts)}`, tint: color.text }]),
    {
      label: 'Slope',
      value: slope === 0 ? '0%' : `${slope > 0 ? '▲' : '▼'}${Math.abs(slope)}%`,
      tint: slope > 0 ? color.warning : color.text,
    },
    { label: 'Time', value: formatTime(s.seconds), tint: color.text },
  ]

  const onCourse = {
    courseId: trackId,
    meters: s.meters,
    rivals:
      chasing?.meters == null ? [] : [{ id: 'ghost', meters: chasing.meters, tint: ghostTint }],
  }
  const showStrip = strip?.shown && !paused.current

  return (
    <View style={{ flex: 1 }}>
      <RaceView
        style={{ flex: 1 }}
        fallback={
          <>
            <Image
              source={art.blueHour}
              style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.24 }}
              resizeMode="cover"
            />
            <RouteProgress
              layout={layout}
              meters={s.finished ? layout.lengthMeters : s.meters % layout.lengthMeters}
              ghostMeters={chasing?.meters == null ? null : chasing.meters % layout.lengthMeters}
            />
          </>
        }
      />

      <DataRow
        cells={cells}
        onQuit={() => finish(true)}
        onPause={trainer && !paused.current ? pause : undefined}
      >
        <Bar value={s.meters - startMeters(s)} max={rideMeters(s) - startMeters(s)} height={4} />
      </DataRow>

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 72,
          left: space.sm,
          right: space.sm,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: space.sm,
        }}
      >
        <View
          style={{ flexShrink: 1 }}
          onLayout={(e) => setChipHeight(e.nativeEvent.layout.height)}
        >
          <Chip>
            {layout.name}
            {lapLabel} ·{' '}
            {runUp
              ? `${Math.ceil(metersLeft)} m to the line`
              : `${formatKm(Math.max(0, metersLeft))} left`}
            {heartRate === undefined ? '' : ` · ${heartRate} bpm`}
          </Chip>
        </View>
        <View style={{ alignItems: 'flex-end', gap: space.xs }}>
          <Chip>
            {best === undefined
              ? timeTrial
                ? 'No ghost yet'
                : 'No best yet'
              : `${timeTrial ? 'Ghost lap' : 'Best'} ${formatTime(best)}`}
          </Chip>
          {chasing && <GapChip chasing={chasing} />}
        </View>
      </View>

      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: 72 + chipHeight,
          left: space.sm,
          display: card && !paused.current && cardCovers ? 'none' : 'flex',
        }}
      >
        <CourseMinimap {...onCourse} strip={strip} />
      </View>

      <TrapCardView card={paused.current ? null : card} reducedMotion={reduceMotion} />
      <NoticeVoice said={notice.said} />
      {showStrip && <ElevationStrip {...onCourse} />}

      {paused.current ? (
        <Sheet>
          <H>{connected ? 'Paused' : 'Trainer disconnected'}</H>
          <Button label="Resume" disabled={!connected} onPress={resume} />
          <Button kind="secondary" label="Quit Ride" onPress={() => finish(true)} />
          <Toggle
            label="Speed Trap sounds"
            on={profile.trapSounds}
            onPress={() => onTrapSounds({ trapSounds: !profile.trapSounds })}
            note="Hear a Speed Trap coming, and whether you cleared it."
          />
        </Sheet>
      ) : (
        <View
          style={{
            position: 'absolute',
            left: space.sm,
            right: space.sm,
            bottom: space.sm + (showStrip ? stripHeight : 0),
            gap: space.sm,
          }}
        >
          {silent && <Banner tint={color.warning}>No data from your trainer.</Banner>}
          <AchievementPopup id={popup} chime={chime} still={reduceMotion} />
          {notice.shown && <Notice notice={notice.shown} />}
          {!trainer && (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Pad
                label="PEDAL"
                hint="ride 75% FTP · Space"
                on={held.current.pedal}
                tint={color.connected}
                onHold={(on) => hold('pedal', on)}
              />
              <Pad
                label="PUSH"
                hint={`legs ${Math.round(s.legs * 100)}% · P`}
                on={held.current.push}
                tint={color.primary}
                onHold={(on) => hold('push', on)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: fast }}
                accessibilityLabel={fast ? 'Demo speed ×5 on' : 'Demo speed ×5 off'}
                onPress={() => setFast(!fast)}
                style={{
                  width: 76,
                  borderRadius: 16,
                  backgroundColor: fast ? color.warning : glass,
                  borderWidth: 2,
                  borderColor: color.warning,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    color: fast ? color.onPrimary : color.warning,
                    fontSize: 22,
                    fontWeight: '900',
                  }}
                >
                  {slowed ? '×1' : '×5'}
                </Text>
                <Text
                  style={{
                    color: fast ? color.onPrimary : color.secondary,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {slowed ? `trap${webKey('F')}` : fast ? 'on · F' : 'F'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  )
}

/** The time between the rider and the ghost at the rider's spot: plus is behind. The word says it without color. */
function GapChip({ chasing: { gap } }: { chasing: GhostView }) {
  const behind = gap > 0
  return (
    <Chip>
      <Text style={{ color: behind ? color.warning : color.connected }}>
        {formatGap(gap)} {behind ? 'behind' : 'ahead'}
      </Text>
    </Chip>
  )
}

/** The fallback when Unity is unavailable: the road's ups and downs, the Speed Traps on it, and the Dog's place. */
function RouteProgress({
  layout,
  meters,
  ghostMeters,
}: {
  layout: RouteLayout
  meters: number
  ghostMeters: number | null
}) {
  const [width, setWidth] = useState(300)
  const height = 120
  const columns = Math.max(20, Math.min(160, Math.floor(width / 4)))
  const { heights, traps } = useMemo(() => routeProfile(layout, columns), [layout, columns])
  const at = Math.min(1, meters / layout.lengthMeters)
  const riderAt = (share: number) => ({
    position: 'absolute' as const,
    left: `${share * 100}%` as const,
    bottom: 10 + (heights[Math.round(share * (columns - 1))] ?? 0) * (height - 10) + 2,
    width: 34,
    height: 34,
    marginLeft: -17,
  })
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: space.md, right: space.md, top: 344 }}
    >
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: height + 34, justifyContent: 'flex-end' }}
      >
        <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: 1 }}>
          {heights.map((h, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 10 + h * (height - 10),
                borderTopLeftRadius: 2,
                borderTopRightRadius: 2,
                backgroundColor: i / (columns - 1) <= at ? color.primary : color.raised,
              }}
            />
          ))}
        </View>
        {traps.map((x, i) => (
          <Text
            key={i}
            style={{
              position: 'absolute',
              left: `${x * 100}%`,
              bottom: 10 + (heights[Math.round(x * (columns - 1))] ?? 0) * (height - 10) + 2,
              marginLeft: -6,
              color: color.warning,
              fontSize: 14,
              fontWeight: '800',
            }}
          >
            ◆
          </Text>
        ))}
        {ghostMeters !== null && (
          <Image
            accessibilityLabel="Your Ghost"
            source={art.rider}
            style={[
              riderAt(ghostMeters / layout.lengthMeters),
              { tintColor: ghostTint, opacity: 0.5 },
            ]}
          />
        )}
        <Image source={art.rider} style={riderAt(at)} />
      </View>
      <Text style={{ color: color.secondary, fontSize: 13, fontWeight: '600' }}>
        ◆ Speed Trap · {formatKm(layout.lengthMeters)} · {Math.round(layout.climbMeters)} m climb
      </Text>
    </View>
  )
}
