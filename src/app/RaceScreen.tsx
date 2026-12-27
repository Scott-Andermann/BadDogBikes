import { useContext, useEffect, useRef, useState } from 'react'
import { AppState, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import type { Peaks } from '../core/ride-metrics'
import { createRideRecorder } from '../core/ride-recorder'
import { createSimulatedClock } from '../core/simulated-clock'
import { color, space } from '../design/theme'
import { upgradeArt } from '../design/upgradeArt'
import { rigMessage, spillFrame, type FrameMsg } from '../race/protocol'
import { createRaceMeter, raceLab, type RaceMeter } from '../race/raceMeter'
import { useReducedMotion } from '../kennel/useReducedMotion'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { card, cardTuning, type CardId } from '../racing/cards'
import { freshRider, rideDemo } from '../racing/demoRider'
import { callout, clock, leaderboard, ordinal } from '../racing/raceDisplay'
import { createLapTimer } from '../racing/lapTimer'
import { createRaceGaps } from '../racing/raceGaps'
import {
  activeCard,
  createRace,
  createRouteRace,
  dogOf,
  placeOf,
  playCard,
  raceOver,
  setBrakeOnEase,
  setDifficulty,
  settleRace,
  standings,
  stepRace,
  trapRider,
  type RaceState,
} from '../racing/raceSim'
import { darkness, endWarmup, startOf, stepStart, warmupFor } from '../racing/raceStart'
import { rankForRep } from '../progression/club'
import { fieldTraits, npcTint, rivalLook, rivalRigs } from '../racing/rivalGear'
import { createTrainerRider, type TrainerRider } from '../racing/trainerRider'
import { useVoiceCards } from '../voice/useVoiceCards'
import { routeElevation, routeSlope } from '../route/slope'
import { riddenMeters } from '../race/routes'
import { nearingCorner, trapSigns, wallUp } from '../route/speedTraps'
import type { PairedTrainer, Sensors } from '../ble/sensors'
import { CourseMinimap } from './CourseMinimap'
import { createNotices, lapBannerText, visibleLapTime } from './lapTimeBanner'
import { calloutText, createLiveWatts, recordLive } from './peakWatch'
import { PauseMenu } from './PauseMenu'
import type { Profile, RaceResult } from './profile'
import type { RaceSettingsValues } from './RaceSettings'
import type { RaceChoice } from './RaceSetup'
import { raceCourse } from './raceCourse'
import { Countdown } from './Countdown'
import { driveRideClock } from './rideClock'
import {
  Banner,
  Chip,
  DataRow,
  glass,
  Notice,
  NoticeVoice,
  Pad,
  type Cell,
  webKey,
} from './RideHud'
import { raceResult } from './rideResults'
import { trapCard } from './trapCard'
import { belowCard, TrapCardView, useCardCoversCorners } from './TrapCardView'
import { SpeakerButton } from './TrapSoundControls'
import { useRideRecords } from './useRideRecords'
import { AchievementPopup } from './AchievementPopup'
import { AchievementPopupsContext } from './achievementPopups'
import { liveAchievements } from './achievements'
import { useTrapSounds } from './useTrapSounds'
import { Bar, Button } from './ui'

const tick = 0.1
/** How long the finish stays on screen before the summary. */
const finishSeconds = raceLab ? 600 : 6
/** How long GO! stays up, in race time. */
const goSeconds = 1.2

/** `trainer` is null on the demo's pads. */
export function RaceScreen({
  profile,
  choice,
  trainer,
  sensors,
  pendingRideSaves,
  onSettings,
  onFinish,
}: {
  profile: Profile
  choice: RaceChoice
  trainer: PairedTrainer | null
  sensors: Sensors
  pendingRideSaves: Promise<void>
  onSettings: (change: Partial<RaceSettingsValues & Pick<Profile, 'raceDifficulty'>>) => void
  onFinish: (r: RaceResult) => void
}) {
  useKeepAwake()
  const course = raceCourse(choice.track)
  const raceRef = useRef<ReturnType<typeof createRace> | null>(null)
  const rivals = useRef<ReturnType<typeof rivalRigs> | null>(null)
  if (!raceRef.current) {
    const seed = choice.seed ?? Date.now()
    rivals.current = rivalRigs(rankForRep(profile.rep), seed)
    const traits = fieldTraits(profile.rig, rivals.current)
    const race = course.route
      ? createRouteRace(
          course.route,
          choice.laps,
          profile,
          seed,
          trainer !== null,
          traits,
          choice.fieldSize,
          profile.brakeOnEase,
          course.route.widthMeters,
          profile.raceDifficulty,
        )
      : createRace(
          course.lapMeters * choice.laps,
          seed,
          traits,
          choice.fieldSize,
          course.widthMeters,
          course.lapMeters,
          { difficulty: profile.raceDifficulty },
        )
    raceRef.current = { ...race, cardsEnabled: choice.cardsEnabled }
  }
  const startRef = useRef(startOf(choice.warmupSeconds))
  /** The rider alone on the road, before the Race. */
  const warmup = useRef(warmupFor(raceRef.current))
  /** The Race with every rider in, once the Dog is, for the others' finish times. */
  const settled = useRef<RaceState | null>(null)
  const gaps = useRef(createRaceGaps()).current
  const [lapTimer] = useState(() => createLapTimer(course.lapMeters, choice.laps))
  const [notices] = useState(createNotices)
  const { popups } = useContext(AchievementPopupsContext)
  const [peakBests] = useState<Peaks>({})
  const [liveWatts] = useState(() => createLiveWatts(peakBests))
  const records = useRideRecords(pendingRideSaves, choice.track)
  Object.assign(peakBests, records?.peaks)
  /** Shows the lap just timed. The clock's handler is set up once, so it calls the latest one. */
  const showLap = useRef(() => {})
  showLap.current = () => {
    const averageWatts = liveWatts.endLap(lapTimer.times.at(-1)!)
    const seconds = visibleLapTime(profile.lapTimeDisplay, lapTimer.times, records?.bestLapSeconds)
    // Pad watts are made up, so a lap on them isn't held against a real one.
    if (seconds !== undefined)
      notices.offer(
        'lap',
        lapBannerText(
          lapTimer.times.length,
          seconds,
          averageWatts,
          trainer ? records?.bestLapSeconds : null,
        ),
        performance.now(),
      )
  }

  const riderRef = useRef(freshRider())
  const held = useRef({ pedal: false, push: false })
  const reduceMotion = useReducedMotion()
  const reducedMotion = useRef(reduceMotion)
  reducedMotion.current = reduceMotion
  const cardCovers = useCardCoversCorners()
  // The clock keeps the first `finish`, but the profile can change on the way: the rider may mute the sounds.
  const report = useRef(onFinish)
  report.current = onFinish
  // The key handler is set up once, and saving must build on the latest Profile.
  const save = useRef(onSettings)
  save.current = onSettings
  const done = useRef(false)
  const sinceFinish = useRef(0)
  const legs = useRef<TrainerRider | null>(null)
  /** Real time, for the FIT file: the trainer itself runs on the Race clock. Only a real trainer has one. */
  const recorder = useRef<ReturnType<typeof createRideRecorder> | null>(null)
  const virtualDistance = useRef(0)
  const paused = useRef(false)
  /** The pause menu is asking whether to quit. */
  const confirmingQuit = useRef(false)
  const [meter] = useState(() => (raceLab ? createRaceMeter() : null))
  const { hear: hearTraps, chime } = useTrapSounds(
    profile,
    paused.current,
    profile.voiceCards && choice.cardsEnabled,
  )
  const [, render] = useState(0)
  const host = useRaceHost()
  // A real trainer only ever rides in real time.
  const clockRate = trainer ? 1 : choice.clock
  const start = startRef.current
  const racing = start.phase === 'race'
  const warmingUp = start.phase === 'warmup' || start.phase === 'fade'
  const race = raceRef.current
  const rider = riderRef.current
  const dog = dogOf(race)

  const hold = (input: 'pedal' | 'push', on: boolean) => {
    held.current = { ...held.current, [input]: on }
    render((n) => n + 1)
  }
  const pause = () => {
    if (raceOver(raceRef.current!)) return
    paused.current = true
    recorder.current?.pause()
    held.current = { pedal: false, push: false }
    render((n) => n + 1)
  }
  const resume = () => {
    if (trainer && trainer.link.getConnectionState() !== 'connected') return
    paused.current = false
    confirmingQuit.current = false
    legs.current?.resend()
    recorder.current?.resume()
    render((n) => n + 1)
  }
  const play = (id: CardId) => {
    if (paused.current || startRef.current.phase !== 'race') return
    const before = raceRef.current!
    raceRef.current = playCard(before, id)
    if (raceRef.current !== before) recorder.current?.mark('card', card(id).name)
    render((n) => n + 1)
  }
  const confirmQuit = (confirming: boolean) => {
    confirmingQuit.current = confirming
    render((n) => n + 1)
  }
  // Only from the pause menu, so it works before the start too: nothing has been raced yet.
  const changeDifficulty = (level: number) => {
    const before = raceRef.current!
    const next = setDifficulty(before, level)
    if (next === before) return
    raceRef.current = next
    save.current({ raceDifficulty: next.difficulty })
    render((n) => n + 1)
  }
  useEffect(() => {
    raceRef.current = setBrakeOnEase(raceRef.current!, profile.brakeOnEase)
  }, [profile.brakeOnEase])
  const voice = useVoiceCards(
    race.cardsEnabled && profile.voiceCards && racing && !paused.current && !raceOver(race),
    race.hand,
    play,
  )

  const finish = () => {
    if (done.current) return
    done.current = true
    const warmupSeconds = startRef.current.warmedSeconds
    recorder.current?.stop()
    report.current(
      raceResult({
        race: settled.current ?? raceRef.current!,
        track: choice.track,
        laps: choice.laps,
        lapMeters: course.lapMeters,
        lapTimes: lapTimer.times,
        warmupSeconds,
        onTrainer: trainer !== null,
        recorder: recorder.current,
        virtualDistanceMeters: virtualDistance.current,
      }),
    )
  }

  /** What the recording keeps of one step, between the Race before it and after it. */
  const recordMoment = (before: RaceState, after: RaceState) => {
    const log = recorder.current
    if (!log) return
    const me = dogOf(after)
    const place = placeOf(after, me.id)
    log.setContext({
      rideSeconds: after.t,
      courseMeters: me.meters,
      speedKmh: me.speed * 3.6,
      ...(after.road && { elevationMeters: routeElevation(after.road.layout, me.meters) }),
      // In standings order, like the places.
      gapSeconds: gaps.behind(after)[place - 1],
      place,
    })
    after.racers.forEach((x, i) => {
      if (x !== me && x.move.kind === 'attack' && before.racers[i]!.move.kind !== 'attack')
        log.mark('rivalAttack', x.name)
    })
    if (me.traps.spill && !dogOf(before).traps.spill) log.mark('spill')
  }

  const frame = (): FrameMsg => {
    const { phase } = startRef.current
    const alone = phase === 'warmup' || phase === 'fade'
    const waiting = phase === 'countdown'
    const r = alone ? warmup.current : raceRef.current!
    const me = dogOf(r)
    const onRoad = alone ? null : trapRider(r, me)
    return {
      v: 2,
      type: 'frame',
      phase: 'race',
      dogMeters: me.meters,
      inLine: true,
      wide: me.wide,
      ...(me.lateral !== undefined && { hasLateral: true, lateral: me.lateral }),
      rivals: r.racers.slice(1).map((x) => ({
        meters: x.meters,
        cadence: waiting ? 0 : 70 + 25 * Math.min(1.4, x.effort),
        wide: x.wide,
        lateral: x.lateral,
        ...spillFrame(x.traps),
      })),
      cadence:
        paused.current || waiting
          ? 0
          : legs.current
            ? legs.current.cadence()
            : held.current.push
              ? 100
              : held.current.pedal
                ? 90
                : 0,
      effort: paused.current || waiting ? 0 : riderRef.current.effort,
      shortcut: 'none',
      shortcutIndex: -1,
      ...(onRoad && { traps: trapSigns(onRoad) }),
      ...spillFrame(me.traps),
      reducedMotion: reducedMotion.current,
    }
  }

  useEffect(() => {
    host.send({
      ...rigMessage(
        choice.track,
        profile.rig,
        raceRef
          .current!.racers.slice(1)
          .map((x) => rivalLook(x.profile!.id, rivals.current![x.profile!.id])),
        dogOf(raceRef.current!).traits.corner,
      ),
      startsRide: true,
      ...(meter && { measure: true }),
    })
    // Only the Race counts: not loading, the countdown, a pause or the roll-out.
    if (meter)
      host.onPerf((w) => {
        if (startRef.current.phase === 'race' && !paused.current && !raceOver(raceRef.current!))
          meter.unity(w)
      })
    const raceClock = createSimulatedClock()
    let stopHearing: (() => void) | undefined
    let stopDistance: (() => void) | undefined
    if (trainer) {
      trainer.link.useClock(raceClock.nowMs)
      legs.current = createTrainerRider(trainer.link, profile.ftp, raceClock.nowMs)
      recorder.current = recordLive(createRideRecorder(Date.now), liveWatts, Date.now, (best) =>
        notices.offer('best', calloutText(best), performance.now()),
      )
      recorder.current.setDistance(0)
      stopHearing = trainer.link.subscribeTelemetry((heard) => {
        const { phase } = startRef.current
        if (phase === 'warmup' || phase === 'race') recorder.current?.hear(heard)
      })
      stopDistance = trainer.link.subscribeDistance((meters) => {
        const { phase } = startRef.current
        if (phase === 'warmup' || phase === 'race') recorder.current?.hearDistance(meters)
      })
    }
    raceClock.every(tick * 1000, () => {
      if (paused.current) return
      const { phase } = startRef.current
      const alone = phase === 'warmup' || phase === 'fade'
      if (phase === 'warmup' || phase === 'race') recorder.current?.resume()
      else recorder.current?.pause()
      const r = alone ? warmup.current : raceRef.current!
      const resting = activeCard(r, 'autopilot') !== undefined && !raceOver(r)
      if (legs.current) {
        const onRoad = phase !== 'race' || raceOver(r) ? null : trapRider(r, dogOf(r))
        legs.current.steer(
          resting,
          r.road ? routeSlope(r.road.layout, dogOf(r).meters) : 0,
          onRoad && wallUp(onRoad) ? dogOf(r).traits.brakeSlope : 0,
          onRoad !== null && !!onRoad.traps.spill,
        )
        riderRef.current = { ...riderRef.current, effort: legs.current.effort() }
      } else {
        riderRef.current = rideDemo(
          riderRef.current,
          held.current,
          resting ? cardTuning.autopilotLoad : 1,
          tick,
          0.02 * Math.sin(r.t * 2.3),
        )
      }
      if (phase !== 'race') {
        if (phase === 'warmup' && !raceOver(r)) {
          warmup.current = stepRace(r, tick / clockRate, riderRef.current.effort)
          virtualDistance.current += riddenMeters(
            course.route,
            Math.max(0, dogOf(warmup.current).meters - dogOf(r).meters),
          )
          recorder.current?.setDistance(virtualDistance.current)
          recorder.current?.setContext({ speedKmh: dogOf(warmup.current).speed * 3.6 })
        }
        startRef.current = stepStart(startRef.current, tick / clockRate)
        if (phase === 'warmup' && startRef.current.phase !== 'warmup')
          recorder.current?.breakDistanceSegment()
        if (startRef.current.phase === 'race') {
          riderRef.current = { ...riderRef.current, legs: 1, tired: false }
          // The warm-up is no part of the first lap.
          liveWatts.endLap(0)
        }
        return
      }
      const stepping = performance.now()
      raceRef.current = stepRace(r, tick, riderRef.current.effort, legs.current?.cadence())
      if (!raceOver(r)) meter?.sim(performance.now() - stepping)
      const onRoad = raceOver(r) ? null : trapRider(raceRef.current, dogOf(raceRef.current))
      if (onRoad) hearTraps(onRoad)
      const corners = dogOf(raceRef.current).traps.results
      if (corners.length > dogOf(r).traps.results.length)
        popups.offer(liveAchievements(corners, choice.track, profile.achievements))
      virtualDistance.current += riddenMeters(
        course.route,
        Math.max(0, dogOf(raceRef.current).meters - dogOf(r).meters),
      )
      recorder.current?.setDistance(virtualDistance.current)
      const previousLaps = lapTimer.times.length
      lapTimer.record(r, raceRef.current)
      if (lapTimer.times.length > previousLaps) showLap.current()
      gaps.record(raceRef.current)
      recordMoment(r, raceRef.current)
      if (raceOver(raceRef.current)) {
        recorder.current?.stop()
        settled.current ??= raceRef.current.road ? settleRace(raceRef.current) : null
      }
    })
    const stopClock = driveRideClock(raceClock, clockRate, (at) => {
      if (raceOver(raceRef.current!) && (sinceFinish.current += tick) >= finishSeconds) finish()
      const message = { ...frame(), at }
      const sending = performance.now()
      const bytes = host.send(message)
      if (startRef.current.phase === 'race' && !raceOver(raceRef.current!))
        meter?.bridge(performance.now() - sending, bytes)
      render((n) => n + 1)
    })
    // A lost trainer, a locked phone or another app in front: the Race waits for the rider.
    const stopWatching = trainer?.link.subscribeConnectionState((state) => {
      if (state !== 'connected') pause()
      else render((n) => n + 1)
    })
    if (trainer && trainer.link.getConnectionState() !== 'connected') pause()
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pause()
    })
    return () => {
      host.onPerf(null)
      stopClock()
      stopWatching?.()
      stopHearing?.()
      stopDistance?.()
      appState.remove()
      legs.current?.stop()
      trainer?.release()
    }
  }, [])

  // Keyboard on web: hold Space to pedal, P to push, both to sprint; 1 and 2 play a card.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const key = (on: boolean) => (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault()
      if (e.repeat) return
      if (on && e.code === 'Escape') {
        if (confirmingQuit.current) confirmQuit(false)
        else if (paused.current) resume()
        else pause()
      }
      if (!trainer && !(on && paused.current)) {
        if (e.code === 'Space') hold('pedal', on)
        if (e.code === 'KeyP') hold('push', on)
      }
      const step =
        on && paused.current && !confirmingQuit.current
          ? [-1, 1][['BracketLeft', 'BracketRight'].indexOf(e.code)]
          : undefined
      if (step) changeDifficulty(raceRef.current!.difficulty + step)
      const held = on ? raceRef.current!.hand[['Digit1', 'Digit2'].indexOf(e.code)] : undefined
      if (held) play(held)
    }
    const down = key(true),
      up = key(false)
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
    }
  }, [])

  const rows = leaderboard(standings(settled.current ?? race), dog.id)
  const behind = gaps.behind(settled.current ?? race)
  const place = placeOf(settled.current ?? race, 'dog')
  const over = raceOver(race)
  const lap = Math.min(choice.laps, Math.max(1, Math.floor(dog.meters / course.lapMeters) + 1))
  const news = callout(race)
  const aboveFtp = rider.effort > 1
  const connected = !trainer || trainer.link.getConnectionState() === 'connected'
  const onRoad = over ? null : trapRider(race, dog)
  const kmh = dog.speed * 3.6
  const solo = dogOf(warmup.current)
  const skipWarmup = () => {
    if (startRef.current.phase === 'warmup') recorder.current?.breakDistanceSegment()
    startRef.current = endWarmup(startRef.current)
    render((n) => n + 1)
  }
  const shownCard =
    onRoad && racing && !paused.current ? trapCard(onRoad, profile.brakePrompts) : null
  const covered = shownCard !== null && cardCovers
  if (profile.lapTimeDisplay === 'off') notices.drop('lap')
  // A crash is news at once; only the next corner comes first.
  const cornering = onRoad !== null && nearingCorner(onRoad)
  const popup = popups.view(performance.now(), cornering || paused.current || !racing)
  const notice = notices.view(
    performance.now(),
    popup !== null || shownCard !== null || paused.current || !(racing || start.phase === 'warmup'),
  )
  const watts = legs.current?.reading() ?? null
  const heartRate = trainer?.link.getHeartRate()
  const cells: Cell[] = warmingUp
    ? [
        {
          label: 'Warm-up',
          value: clock(Math.ceil(start.phase === 'warmup' ? start.left : 0)),
          tint: color.warning,
        },
        { label: 'Power', value: `${Math.round(rider.effort * profile.ftp)} W`, tint: color.text },
        {
          label: 'Ridden',
          value: `${(riddenMeters(course.route, solo.meters) / 1000).toFixed(1)} km`,
          tint: color.text,
        },
      ]
    : [
        {
          label: 'Position',
          value: `${place} / ${race.racers.length}`,
          tint: place === 1 ? color.connected : color.text,
        },
        // No reading takes no room: a silent trainer's last watts would look like now.
        ...(watts === null
          ? []
          : [{ label: 'Watts', value: `${Math.round(watts)}`, tint: color.text }]),
        ...(heartRate === undefined
          ? []
          : [{ label: 'Heart rate', value: `${heartRate}`, tint: color.text }]),
        { label: 'Lap', value: `${lap} / ${choice.laps}`, tint: color.text },
      ]

  return (
    <View style={{ flex: 1 }}>
      <RaceView
        style={{ flex: 1 }}
        strip={
          warmingUp
            ? { dog: solo.meters, rivals: [], boosted: false, window: 30 }
            : {
                dog: dog.meters,
                lateral: dog.lateral,
                lapMeters: !course.route || course.route.loop ? course.lapMeters : undefined,
                rivals: race.racers
                  .slice(1)
                  .map((x) => ({ at: x.meters, lateral: x.lateral, tint: npcTint(x.profile!.id) })),
                boosted: race.active.length > 0,
                window: 30,
              }
        }
      />

      {/* In the top row, which has the room: anything added lower down pushes something else over on a short screen. */}
      <DataRow
        cells={cells}
        pauseLabel="Pause Race"
        onPause={paused.current || over ? undefined : pause}
        pauseKey="Esc"
      />

      {racing && (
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
          }}
        >
          <View
            style={{
              marginTop: covered ? belowCard - 72 : 0,
              backgroundColor: glass,
              borderRadius: 10,
              paddingHorizontal: 8,
              paddingVertical: 5,
              gap: 2,
            }}
          >
            {rows.map(({ place, racer: x }) => (
              <Text
                key={x.id}
                numberOfLines={1}
                style={{
                  color: x.profile ? npcTint(x.profile.id) : color.text,
                  fontSize: 13,
                  fontWeight: x.profile ? '600' : '900',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {place} {x.name}
                {place > 1 ? ` +${behind[place - 1]!.toFixed(1)} s` : ''}
              </Text>
            ))}
          </View>
          <Chip>
            {clock(race.t)}
            {race.road ? ` · ${Math.round(kmh)} km/h` : ''}
            {choice.clock === 3 && !trainer ? ' · ×3' : ''}
          </Chip>
        </View>
      )}

      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: 94,
          right: space.sm,
          display: covered ? 'none' : 'flex',
        }}
      >
        <CourseMinimap
          courseId={choice.track}
          meters={warmingUp ? solo.meters : dog.meters}
          align="flex-end"
          rivals={
            warmingUp
              ? []
              : race.racers.slice(1).map((rival) => ({
                  id: rival.id,
                  meters: rival.meters,
                  tint: npcTint(rival.profile!.id),
                }))
          }
        />
      </View>

      <NoticeVoice said={notice.said} />
      {meter && racing && (
        <LabReadout meter={meter} riders={race.racers.length} seed={choice.seed} />
      )}
      <TrapCardView card={shownCard} reducedMotion={reduceMotion} />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: color.background, opacity: darkness(start) },
        ]}
      />
      {start.phase === 'countdown' && (
        <Countdown
          key={Math.ceil(start.left - 1e-6)}
          value={Math.ceil(start.left - 1e-6)}
          still={reduceMotion}
        />
      )}
      {racing && race.t < goSeconds * clockRate && (
        <Countdown key="GO!" value="GO!" still={reduceMotion} />
      )}

      {course.route && (
        <SpeakerButton
          on={profile.trapSounds}
          onPress={() => onSettings({ trapSounds: !profile.trapSounds })}
        />
      )}

      {paused.current ? (
        <PauseMenu
          settings={profile}
          onSettings={onSettings}
          sensors={sensors}
          onTrainer={trainer !== null}
          connected={connected}
          trainerError={trainer?.link.getError()}
          cards={race.cardsEnabled}
          difficulty={race.difficulty}
          locked={race.levelLocked}
          onDifficulty={changeDifficulty}
          confirmingQuit={confirmingQuit.current}
          onConfirmQuit={confirmQuit}
          onResume={resume}
          onQuit={finish}
        />
      ) : (
        <View
          style={{
            position: 'absolute',
            left: space.sm,
            right: space.sm,
            bottom: space.sm,
            gap: space.sm,
          }}
        >
          {legs.current?.silent() && !over && (
            <Banner tint={color.warning}>No data from your trainer. Your Dog has stopped.</Banner>
          )}
          {/* The measuring mode holds the finish screen for minutes. */}
          {over && raceLab && <Button label="Continue to summary" onPress={finish} />}
          {start.phase === 'warmup' && (
            <Button
              kind="secondary"
              label="Skip to the start"
              onPress={skipWarmup}
              style={{ backgroundColor: glass }}
            />
          )}
          <AchievementPopup id={popup} chime={chime} still={reduceMotion} />
          {notice.shown && <Notice notice={notice.shown} />}
          <View accessibilityLiveRegion="polite" style={{ gap: space.sm }}>
            {over ? (
              <Banner tint={place === 1 ? color.connected : color.warning}>
                {place === 1 ? 'You win the Race!' : `You finish ${ordinal(place)}`}
              </Banner>
            ) : news ? (
              <Banner tint={color.warning}>{news}</Banner>
            ) : null}
          </View>
          {race.active.map((a) => (
            <Banner key={a.id} tint={color.connected} icon={upgradeArt[a.id]}>
              {card(a.id).name}
              {a.target ? ` on ${race.racers.find((x) => x.id === a.target)?.name}` : ''} ·{' '}
              {Math.ceil(a.until - race.t)} s
            </Banner>
          ))}
          {race.hand.length > 0 && (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {race.hand.map((id, i) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={`Play ${card(id).name}: ${card(id).text}`}
                  disabled={over}
                  onPress={() => play(id)}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 76,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.sm,
                    padding: space.sm,
                    borderRadius: 16,
                    borderWidth: 2,
                    borderColor: color.primary,
                    backgroundColor: pressed ? color.raised : glass,
                  })}
                >
                  <Image
                    source={upgradeArt[id]}
                    accessible={false}
                    style={{ width: 52, height: 52, borderRadius: 8 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={{ color: color.text, fontSize: 16, fontWeight: '900' }}
                    >
                      {card(id).name}
                      {webKey(`${i + 1}`)}
                    </Text>
                    <Text numberOfLines={2} style={{ color: color.secondary, fontSize: 12 }}>
                      {card(id).text}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
          {racing && race.cardsEnabled && (
            <View
              style={{
                backgroundColor: glass,
                borderRadius: 10,
                paddingHorizontal: space.sm,
                paddingVertical: 6,
                gap: 4,
              }}
            >
              <Text
                style={{
                  color: aboveFtp ? color.warning : color.secondary,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                {race.hand.length >= cardTuning.handSize
                  ? 'Hand full: play a card to earn more'
                  : `Next card: ${Math.floor(race.meter)} of ${Math.round(dog.traits.cardSeconds)} s above FTP`}
                {voice === 'listening'
                  ? ' · Listening'
                  : voice === 'unavailable'
                    ? ' · Voice unavailable, tap instead'
                    : ''}
              </Text>
              <Bar
                value={race.meter}
                max={dog.traits.cardSeconds}
                height={6}
                tint={color.warning}
              />
            </View>
          )}
          {!trainer && (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Pad
                label="PEDAL"
                hint="hold a wheel · Space"
                on={held.current.pedal}
                tint={color.connected}
                onHold={(on) => hold('pedal', on)}
              />
              <Pad
                label="PUSH"
                hint={
                  held.current.pedal && held.current.push
                    ? `SPRINT · legs ${Math.round(rider.legs * 100)}%${webKey('P')}`
                    : `legs ${Math.round(rider.legs * 100)}% · P · both = sprint`
                }
                on={held.current.push}
                tint={color.primary}
                onHold={(on) => hold('push', on)}
              />
            </View>
          )}
        </View>
      )}
    </View>
  )
}

/** The test mode's measurements, kept on screen after the finish so they can be written down. */
function LabReadout({ meter, riders, seed }: { meter: RaceMeter; riders: number; seed?: number }) {
  const m = meter.summary()
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: '38%',
        left: space.sm,
        backgroundColor: glass,
        borderRadius: 10,
        padding: 8,
      }}
    >
      <Text
        style={{
          color: m.passes ? color.connected : color.warning,
          fontSize: 12,
          fontVariant: ['tabular-nums'],
        }}
      >
        {`${riders} riders · ${seed === undefined ? 'random seed' : `seed ${seed}`}\n`}
        {`${m.fps.toFixed(1)} fps over ${m.seconds.toFixed(0)} s · worst ${m.worstMs.toFixed(0)} ms\n`}
        {`${m.late} frames over 20 ms · ${m.slow} over 33 ms\n`}
        {`sim ${m.simMs.toFixed(2)} ms, worst ${m.simWorstMs.toFixed(1)}\n`}
        {`bridge ${m.bridgeMs.toFixed(2)} ms, worst ${m.bridgeWorstMs.toFixed(1)} · ${m.bytes.toFixed(0)} chars`}
      </Text>
    </View>
  )
}
