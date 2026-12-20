import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, AppState, Image, Platform, Pressable, Text, View } from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { createRideRecorder } from '../core/ride-recorder'
import { createSimulatedClock } from '../core/simulated-clock'
import { color, space } from '../design/theme'
import { upgradeArt } from '../design/upgradeArt'
import { rigMessage, type FrameMsg } from '../race/protocol'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { card, cardTuning, type CardId } from '../racing/cards'
import { freshRider, rideDemo } from '../racing/demoRider'
import { callout, clock, npcLook, ordinal } from '../racing/raceDisplay'
import { createRaceGaps } from '../racing/raceGaps'
import { activeCard, createRace, createRouteRace, dogOf, placeOf, playCard, raceOver, raceTime, settleRace, standings, stepRace, trapRider, type RaceState } from '../racing/raceSim'
import { createTrainerRider, type TrainerRider } from '../racing/trainerRider'
import { useVoiceCards } from '../voice/useVoiceCards'
import { routeSlope } from '../route/slope'
import { penaltySeconds, stopCue, trapSigns, trapView, wallUp } from '../route/speedTraps'
import { CourseMinimap } from './CourseMinimap'
import type { PairedTrainer } from './PairingScreen'
import type { Profile, RaceResult } from './profile'
import type { RaceChoice } from './RaceSetup'
import { raceCourse } from './raceCourse'
import { driveRideClock } from './rideClock'
import { Banner, Chip, DataRow, glass, Pad, Sheet, StopBlock, type Cell } from './RideHud'
import { trapAnnouncement, trapBanner, type TrapTone } from './routeFormat'
import { Bar, Button, H, P } from './ui'

const tick = 0.1
/** How long the finish stays on screen before the summary. */
const finishSeconds = 6
const toneColor: Record<TrapTone, string> = { info: color.warning, good: color.connected, bad: color.error }

/** `trainer` is null on the demo's pads. */
export function RaceScreen({ profile, choice, trainer, onFinish }: { profile: Profile; choice: RaceChoice; trainer: PairedTrainer | null; onFinish: (r: RaceResult) => void }) {
  useKeepAwake()
  const course = raceCourse(choice.track)
  const raceRef = useRef<ReturnType<typeof createRace> | null>(null)
  raceRef.current ??= course.route ? createRouteRace(course.route, choice.laps, profile, Date.now(), trainer !== null) : createRace(course.lapMeters * choice.laps, Date.now())
  /** The Race with every rider in, once the Dog is: Time Penalties can still change the order. */
  const settled = useRef<RaceState | null>(null)
  const gaps = useRef(createRaceGaps()).current
  const riderRef = useRef(freshRider())
  const held = useRef({ pedal: false, push: false })
  const reducedMotion = useRef(false)
  const done = useRef(false)
  const sinceFinish = useRef(0)
  const legs = useRef<TrainerRider | null>(null)
  /** Real time, for the FIT file: the trainer itself runs on the Race clock. Only a real trainer has one. */
  const recorder = useRef<ReturnType<typeof createRideRecorder> | null>(null)
  const paused = useRef(false)
  const [, render] = useState(0)
  const host = useRaceHost()
  const race = raceRef.current
  const rider = riderRef.current
  const dog = dogOf(race)

  const hold = (input: 'pedal' | 'push', on: boolean) => { held.current = { ...held.current, [input]: on }; render((n) => n + 1) }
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
    recorder.current?.resume()
    render((n) => n + 1)
  }
  const play = (id: CardId) => {
    if (paused.current) return
    raceRef.current = playCard(raceRef.current!, id)
    render((n) => n + 1)
  }
  const voice = useVoiceCards(choice.voice && !paused.current && !raceOver(race), race.hand, play)

  const finish = () => {
    if (done.current) return
    done.current = true
    const r = settled.current ?? raceRef.current!
    onFinish({
      track: choice.track, laps: choice.laps, lapMeters: course.lapMeters, finished: raceOver(r), place: placeOf(r, 'dog'), seconds: raceTime(dogOf(r)) ?? r.t, cardsPlayed: r.cardsPlayed,
      standings: standings(r).map((x) => ({ name: x.name, you: x.style === null, seconds: raceTime(x), penaltySeconds: penaltySeconds(x), meters: x.meters })),
      recording: recorder.current?.recording(),
    })
  }

  const frame = (): FrameMsg => {
    const r = raceRef.current!
    const me = dogOf(r)
    const onRoad = trapRider(r, me)
    return {
      v: 2, type: 'frame', phase: 'race', dogMeters: me.meters, inLine: true, wide: me.wide,
      rivals: r.racers.slice(1).map((x) => ({ meters: x.meters, cadence: 70 + 25 * Math.min(1.4, x.effort), wide: x.wide })),
      cadence: paused.current ? 0 : legs.current ? legs.current.cadence() : held.current.push ? 100 : held.current.pedal ? 90 : 0,
      effort: paused.current ? 0 : riderRef.current.effort,
      shortcut: 'none', shortcutIndex: -1, ...(onRoad && { traps: trapSigns(onRoad) }), reducedMotion: reducedMotion.current,
    }
  }

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { reducedMotion.current = on }, () => {})
    host.send(rigMessage(choice.track, profile.rig, raceRef.current!.racers.slice(1).map((x) => npcLook[x.style!])))
    const raceClock = createSimulatedClock()
    let stopHearing: (() => void) | undefined
    if (trainer) {
      trainer.link.useClock(raceClock.nowMs)
      legs.current = createTrainerRider(trainer.link, profile.ftp, raceClock.nowMs)
      recorder.current = createRideRecorder(Date.now)
      stopHearing = trainer.link.subscribeTelemetry((heard) => recorder.current?.hear(heard))
    }
    raceClock.every(tick * 1000, () => {
      if (paused.current) return
      const r = raceRef.current!
      const resting = activeCard(r, 'autopilot') !== undefined && !raceOver(r)
      if (legs.current) {
        const onRoad = raceOver(r) ? null : trapRider(r, dogOf(r))
        legs.current.steer(resting, r.road ? routeSlope(r.road.layout, dogOf(r).meters) : 0, onRoad !== null && wallUp(onRoad))
        riderRef.current = { ...riderRef.current, effort: legs.current.effort() }
      } else {
        riderRef.current = rideDemo(riderRef.current, held.current, resting ? cardTuning.autopilotLoad : 1, tick, 0.02 * Math.sin(r.t * 2.3))
      }
      raceRef.current = stepRace(r, tick, riderRef.current.effort)
      gaps.record(raceRef.current)
      if (raceOver(raceRef.current)) {
        recorder.current?.stop()
        settled.current ??= raceRef.current.road ? settleRace(raceRef.current) : null
      }
    })
    // A real trainer only ever rides in real time.
    const stopClock = driveRideClock(raceClock, trainer ? 1 : choice.clock, () => {
      if (raceOver(raceRef.current!) && (sinceFinish.current += tick) >= finishSeconds) finish()
      host.send(frame())
      render((n) => n + 1)
    })
    // A lost trainer, a locked phone or another app in front: the Race waits for the rider.
    const stopWatching = trainer?.link.subscribeConnectionState((state) => { if (state !== 'connected') pause(); else render((n) => n + 1) })
    if (trainer && trainer.link.getConnectionState() !== 'connected') pause()
    const appState = AppState.addEventListener('change', (state) => { if (state !== 'active') pause() })
    return () => {
      stopClock()
      stopWatching?.()
      stopHearing?.()
      appState.remove()
      legs.current?.stop()
      void trainer?.disconnect()
    }
  }, [])

  // Keyboard on web: hold Space to pedal, P to push, both to sprint; 1 and 2 play a card.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const key = (on: boolean) => (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault()
      if (e.repeat) return
      if (on && e.code === 'Escape') { if (paused.current) resume(); else pause() }
      if (!trainer && !(on && paused.current)) {
        if (e.code === 'Space') hold('pedal', on)
        if (e.code === 'KeyP') hold('push', on)
      }
      const held = on ? raceRef.current!.hand[['Digit1', 'Digit2'].indexOf(e.code)] : undefined
      if (held) play(held)
    }
    const down = key(true), up = key(false)
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up) }
  }, [])

  const order = standings(settled.current ?? race)
  const behind = gaps.behind(settled.current ?? race)
  const place = placeOf(settled.current ?? race, 'dog')
  const over = raceOver(race)
  const lap = Math.min(choice.laps, Math.max(1, Math.floor(dog.meters / course.lapMeters) + 1))
  const news = callout(race)
  const aboveFtp = rider.effort > 1
  const connected = !trainer || trainer.link.getConnectionState() === 'connected'
  const onRoad = over ? null : trapRider(race, dog)
  const kmh = dog.speed * 3.6
  const cue = onRoad && stopCue(onRoad)
  const trap = onRoad && trapView(onRoad)
  const trapNews = trap && trapBanner(trap)
  const penalty = penaltySeconds(dog)
  const cells: Cell[] = [
    { label: 'Position', value: `${place} / ${race.racers.length}`, tint: place === 1 ? color.connected : color.text },
    { label: 'Lap', value: `${lap} / ${choice.laps}`, tint: color.text },
  ]

  return (
    <View style={{ flex: 1 }}>
      <RaceView style={{ flex: 1 }} strip={{ dog: dog.meters, rivals: race.racers.slice(1).map((x) => ({ at: x.meters, tint: npcLook[x.style!].tint })), boosted: race.active.length > 0, window: 30 }} />

      <DataRow cells={cells} quitLabel="Quit Race" pauseLabel="Pause Race" onQuit={finish} onPause={paused.current || over ? undefined : pause} />

      <View pointerEvents="none" style={{ position: 'absolute', top: 72, left: space.sm, right: space.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ backgroundColor: glass, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5, gap: 2 }}>
          {order.map((x, i) => (
            <Text key={x.id} numberOfLines={1} style={{ color: x.style ? npcLook[x.style].tint : color.text, fontSize: 13, fontWeight: x.style ? '600' : '900', fontVariant: ['tabular-nums'] }}>
              {i + 1} {x.name}{i > 0 ? ` +${behind[i]!.toFixed(1)} s` : ''}
            </Text>
          ))}
        </View>
        <Chip>{clock(race.t)}{penalty > 0 ? ` +${penalty.toFixed(1)} s` : ''}{race.road ? ` · ${Math.round(kmh)} km/h` : ''}{choice.clock === 3 && !trainer ? ' · ×3' : ''}</Chip>
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', top: 94, right: space.sm }}>
        <CourseMinimap courseId={choice.track} meters={dog.meters} align="flex-end" />
      </View>

      {cue && !paused.current && <StopBlock cue={cue} kmh={kmh} />}
      {/* Read out only when the trap's state changes, not on every tick. */}
      {trap && <Text accessibilityLiveRegion="polite" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>{trapAnnouncement(trap)}</Text>}

      {paused.current ? (
        <Sheet>
          <H>{connected ? 'Paused' : 'Trainer disconnected'}</H>
          <P dim>{connected ? 'The clock and your rivals wait for you.' : trainer?.link.getError() || 'Your Race is safe. Resume when the trainer is back.'}</P>
          <Button label="Resume" disabled={!connected} onPress={resume} />
          <Button kind="secondary" label="Quit Race" onPress={finish} />
        </Sheet>
      ) : (
        <View style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, gap: space.sm }}>
          {legs.current?.silent() && !over && <Banner tint={color.warning}>No data from your trainer. Your Dog has stopped.</Banner>}
          <View accessibilityLiveRegion="polite" style={{ gap: space.sm }}>
            {over ? <Banner tint={place === 1 ? color.connected : color.warning}>{place === 1 ? 'You win the Race!' : `You finish ${ordinal(place)}`}</Banner>
              : news ? <Banner tint={color.warning}>{news}</Banner> : null}
          </View>
          {trapNews && <Banner tint={toneColor[trapNews.tone]}>{trapNews.text}</Banner>}
          {race.active.map((a) => (
            <Banner key={a.id} tint={color.connected} icon={upgradeArt[a.id]}>
              {card(a.id).name}{a.target ? ` on ${race.racers.find((x) => x.id === a.target)?.name}` : ''} · {Math.ceil(a.until - race.t)} s
            </Banner>
          ))}
          {race.hand.length > 0 && (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {race.hand.map((id) => (
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Play ${card(id).name}: ${card(id).text}`} disabled={over} onPress={() => play(id)}
                  style={({ pressed }) => ({ flex: 1, minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: 16, borderWidth: 2, borderColor: color.primary, backgroundColor: pressed ? color.raised : glass })}>
                  <Image source={upgradeArt[id]} accessible={false} style={{ width: 52, height: 52, borderRadius: 8 }} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: color.text, fontSize: 16, fontWeight: '900' }}>{card(id).name}</Text>
                    <Text numberOfLines={2} style={{ color: color.secondary, fontSize: 12 }}>{card(id).text}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
          <View style={{ backgroundColor: glass, borderRadius: 10, paddingHorizontal: space.sm, paddingVertical: 6, gap: 4 }}>
            <Text style={{ color: aboveFtp ? color.warning : color.secondary, fontSize: 13, fontWeight: '700' }}>
              {race.hand.length >= cardTuning.handSize ? 'Hand full: play a card to earn more' : `Next card: ${Math.floor(race.meter)} of ${cardTuning.earnSeconds} s above FTP`}
              {voice === 'listening' ? ' · Listening' : voice === 'unavailable' ? ' · Voice unavailable, tap instead' : ''}
            </Text>
            <Bar value={race.meter} max={cardTuning.earnSeconds} height={6} tint={color.warning} />
          </View>
          {!trainer && <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Pad label="PEDAL" hint="hold a wheel · Space" on={held.current.pedal} tint={color.connected} onHold={(on) => hold('pedal', on)} />
            <Pad label="PUSH" hint={held.current.pedal && held.current.push ? `SPRINT · legs ${Math.round(rider.legs * 100)}%` : `legs ${Math.round(rider.legs * 100)}% · P · both = sprint`} on={held.current.push} tint={color.primary} onHold={(on) => hold('push', on)} />
          </View>}
        </View>
      )}
    </View>
  )
}
