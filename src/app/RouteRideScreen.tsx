import { useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Image, Platform, Pressable, Text, View } from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import type { PairedTrainer } from '../ble/sensors'
import { createRideDistance } from '../core/ride-distance'
import { createRideRecorder } from '../core/ride-recorder'
import type { RideRecording } from '../core/ride-fit'
import { createSimulatedClock } from '../core/simulated-clock'
import { art } from '../design/art'
import { color, space } from '../design/theme'
import { useReducedMotion } from '../kennel/useReducedMotion'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { rigMessage, routeFrame, type RaceTrackId } from '../race/protocol'
import type { RouteLayout } from '../race/routes'
import { currentLap, rideMeters, routeSlope, startRoute, type RouteState } from '../route/routeSim'
import { createRouteTrainer } from '../route/routeTrainer'
import { nearTrap, type TrapResult } from '../route/speedTraps'
import { CourseMinimap } from './CourseMinimap'
import { routeBestKey, type Profile, type RouteResult, type TrapSoundSettings } from './profile'
import { Banner, Chip, DataRow, Pad, Sheet, glass, type Cell } from './RideHud'
import { driveRideClock } from './rideClock'
import { demoStep, demoTick } from './routeDemo'
import { formatKm, formatTime, routeProfile } from './routeFormat'
import { trapCard } from './trapCard'
import { TrapCardView, useCardCoversCorners } from './TrapCardView'
import { SpeakerButton } from './TrapSoundControls'
import { useTrapSounds } from './useTrapSounds'
import { Bar, Button, H } from './ui'

/** What the Route Ride hands back: the result the profile needs, plus the trap results the summary shows. */
export type RouteRideEnd = {
  result: RouteResult
  traps: TrapResult[]
  recording?: RideRecording
  /** Saved separately on older Rides whose finish times included penalties. */
  ridingSeconds?: number
}

export function RouteRideScreen({ profile, layout, laps, trainer, onTrapSounds, onFinish }: { profile: Profile; layout: RouteLayout; laps: number; trainer: PairedTrainer | null; onTrapSounds: (change: Partial<TrapSoundSettings>) => void; onFinish: (end: RouteRideEnd) => void }) {
  useKeepAwake()
  const host = useRaceHost()
  const sim = useRef<RouteState>(startRoute(layout, { ftp: profile.ftp, riderKg: profile.riderKg }, laps, { seed: Date.now(), easeOff: profile.brakeOnEase }))
  const [, render] = useState(0)
  const lapTimes = useRef<number[]>([])
  const held = useRef({ pedal: false, push: false })
  const [fast, setFastState] = useState(false)
  const fastRef = useRef(false)
  const reduceMotion = useReducedMotion()
  const reducedMotion = useRef(reduceMotion)
  reducedMotion.current = reduceMotion
  const cardCovers = useCardCoversCorners()
  const done = useRef(false)
  const distance = useRef(createRideDistance()).current
  const recorder = useRef<ReturnType<typeof createRideRecorder> | null>(null)
  const paused = useRef(false)
  const [silent, setSilent] = useState(false)
  const hearTraps = useTrapSounds(profile, paused.current)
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

  const hold = (input: 'pedal' | 'push', on: boolean) => { held.current = { ...held.current, [input]: on }; render((n) => n + 1) }
  const setFast = (on: boolean) => { fastRef.current = on; setFastState(on) }

  /** Reports the Ride once, whether it ends at the line or by Forfeit, and stops the clock. */
  const finish = (forfeited: boolean) => {
    if (done.current) return
    done.current = true
    const s = sim.current
    recorder.current?.stop()
    const finished = !forfeited && s.finished
    report.current({
      result: {
        lapTimes: [...lapTimes.current],
        routeId: layout.id,
        laps: s.laps,
        minutesRidden: Math.round(s.seconds / 60),
        finishSeconds: finished ? s.seconds : null,
        lengthMeters: rideMeters(s),
        climbMeters: layout.climbMeters * s.laps,
        trainerActiveSeconds: trainer ? s.seconds : undefined,
        trainerDistanceMeters: distance.meters(),
        virtualDistanceMeters: s.meters,
      },
      traps: s.traps.results,
      recording: recorder.current?.recording(),
    })
  }

  useEffect(() => {
    host.send({ ...rigMessage(trackId, profile.rig, []), startsRide: true })
    const clock = createSimulatedClock()
    if (trainer) {
      recorder.current = createRideRecorder(Date.now)
      recorder.current.setDistance(0)
    }
    const stopTelemetry = trainer?.link.subscribeTelemetry((heard) => recorder.current?.hear(heard))
    const routeTrainer = trainer && createRouteTrainer(trainer.link, profile.ftp, Date.now)
    const step = () => {
      if (done.current || paused.current || sim.current.finished) return
      const previous = sim.current
      const next = routeTrainer
        ? routeTrainer.step(sim.current, demoTick)
        : demoStep(sim.current, { pedaling: held.current.pedal || held.current.push, push: held.current.push }, fastRef.current)
      while (lapTimes.current.length < next.laps) {
        const line = (lapTimes.current.length + 1) * layout.lengthMeters
        if (next.meters < line || next.meters <= previous.meters) break
        const at = previous.seconds + (next.seconds - previous.seconds) * (line - previous.meters) / (next.meters - previous.meters)
        lapTimes.current.push(at - lapTimes.current.reduce((sum, value) => sum + value, 0))
      }
      sim.current = next
      hearTraps(next)
      recorder.current?.setDistance(next.meters)
    }
    const stopStep = clock.every(demoTick * 1000, step)
    const stopClock = driveRideClock(clock, 1, (at) => {
      if (done.current) return
      host.send({ ...routeFrame(sim.current, reducedMotion.current, paused.current), at })
      if (sim.current.finished) { finish(false); return }
      if (routeTrainer) setSilent(routeTrainer.silent())
      render((n) => n + 1)
    })
    const stopWatching = trainer?.link.subscribeConnectionState((state) => {
      if (state !== 'connected') pause()
      else render((n) => n + 1)
    })
    const stopDistance = trainer?.link.subscribeDistance((meters) => {
      if (!paused.current && !done.current) distance.hear(meters)
    })
    const appState = trainer && AppState.addEventListener('change', (state) => {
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
      if (e.code === 'Space') { e.preventDefault(); if (!held.current.pedal) hold('pedal', true) }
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
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); window.removeEventListener('blur', release) }
  }, [])

  const s = sim.current
  const kmh = s.speed * 3.6
  const slope = Math.round(routeSlope(layout, s.meters) * 100)
  const card = trapCard(s, profile.brakePrompts)
  const best = profile.routeBests[routeBestKey(layout.id, s.laps)]
  const slowed = fast && nearTrap(s)
  const cells: Cell[] = [
    { label: 'km/h', value: `${Math.round(kmh)}`, tint: color.text },
    { label: 'Watts', value: `${Math.round(s.power)}`, tint: color.text },
    { label: 'Slope', value: slope === 0 ? '0%' : `${slope > 0 ? '▲' : '▼'}${Math.abs(slope)}%`, tint: slope > 0 ? color.warning : color.text },
    { label: 'Time', value: formatTime(s.seconds), tint: color.text },
  ]

  return (
    <View style={{ flex: 1 }}>
      <RaceView style={{ flex: 1 }} fallback={
        <>
          <Image source={art.blueHour} style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.24 }} resizeMode="cover" />
          <RouteProgress layout={layout} meters={s.finished ? layout.lengthMeters : s.meters % layout.lengthMeters} />
        </>
      } />

      <DataRow cells={cells} onQuit={() => finish(true)} onPause={trainer && !paused.current ? pause : undefined}>
        <Bar value={s.meters} max={rideMeters(s)} height={4} />
      </DataRow>

      <View pointerEvents="none" style={{ position: 'absolute', top: 72, left: space.sm, right: space.sm, flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
        <Chip>{layout.name}{s.laps > 1 ? ` · Lap ${currentLap(s)}/${s.laps}` : ''} · {formatKm(Math.max(0, rideMeters(s) - s.meters))} left</Chip>
        <Chip>{best === undefined ? 'No best yet' : `Best ${formatTime(best)}`}</Chip>
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', top: 94, left: space.sm, display: card && !paused.current && cardCovers ? 'none' : 'flex' }}>
        <CourseMinimap courseId={trackId} meters={s.meters} />
      </View>

      <TrapCardView card={paused.current ? null : card} reducedMotion={reduceMotion} />
      <SpeakerButton on={profile.trapSounds} onPress={() => onTrapSounds({ trapSounds: !profile.trapSounds })} />

      {paused.current ? (
        <Sheet>
          <H>{connected ? 'Paused' : 'Trainer disconnected'}</H>
          <Button label="Resume" disabled={!connected} onPress={resume} />
          <Button kind="secondary" label="Quit Ride" onPress={() => finish(true)} />
        </Sheet>
      ) : <View style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, gap: space.sm }}>
        {silent && <Banner tint={color.warning}>No data from your trainer.</Banner>}
        {!trainer && <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Pad label="PEDAL" hint="ride 75% FTP · Space" on={held.current.pedal} tint={color.connected} onHold={(on) => hold('pedal', on)} />
          <Pad label="PUSH" hint={`legs ${Math.round(s.legs * 100)}% · P`} on={held.current.push} tint={color.primary} onHold={(on) => hold('push', on)} />
          <Pressable accessibilityRole="button" accessibilityState={{ selected: fast }} accessibilityLabel={fast ? 'Demo speed ×5 on' : 'Demo speed ×5 off'} onPress={() => setFast(!fast)}
            style={{ width: 76, borderRadius: 16, backgroundColor: fast ? color.warning : glass, borderWidth: 2, borderColor: color.warning, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: fast ? color.onPrimary : color.warning, fontSize: 22, fontWeight: '900' }}>{slowed ? '×1' : '×5'}</Text>
            <Text style={{ color: fast ? color.onPrimary : color.secondary, fontSize: 12, fontWeight: '600' }}>{slowed ? 'trap' : fast ? 'on · F' : 'F'}</Text>
          </Pressable>
        </View>}
      </View>}
    </View>
  )
}

/** The fallback when Unity is unavailable: the road's ups and downs, the Speed Traps on it, and the Dog's place. */
function RouteProgress({ layout, meters }: { layout: RouteLayout; meters: number }) {
  const [width, setWidth] = useState(300)
  const height = 120
  const columns = Math.max(20, Math.min(160, Math.floor(width / 4)))
  const { heights, traps } = useMemo(() => routeProfile(layout, columns), [layout, columns])
  const at = Math.min(1, meters / layout.lengthMeters)
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: space.md, right: space.md, top: 344 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: height + 34, justifyContent: 'flex-end' }}>
        <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: 1 }}>
          {heights.map((h, i) => (
            <View key={i} style={{ flex: 1, height: 10 + h * (height - 10), borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: i / (columns - 1) <= at ? color.primary : color.raised }} />
          ))}
        </View>
        {traps.map((x, i) => (
          <Text key={i} style={{ position: 'absolute', left: `${x * 100}%`, bottom: 10 + (heights[Math.round(x * (columns - 1))] ?? 0) * (height - 10) + 2, marginLeft: -6, color: color.warning, fontSize: 14, fontWeight: '800' }}>◆</Text>
        ))}
        <Image source={art.rider} style={{ position: 'absolute', left: `${at * 100}%`, bottom: 10 + (heights[Math.round(at * (columns - 1))] ?? 0) * (height - 10) + 2, width: 34, height: 34, marginLeft: -17 }} />
      </View>
      <Text style={{ color: color.secondary, fontSize: 13, fontWeight: '600' }}>◆ Speed Trap · {formatKm(layout.lengthMeters)} · {Math.round(layout.climbMeters)} m climb</Text>
    </View>
  )
}
