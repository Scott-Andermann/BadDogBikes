import { useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Image, Platform, Pressable, Text, View } from 'react-native'
import { art } from '../design/art'
import { color, space } from '../design/theme'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { rigMessage, routeFrame, type RaceTrackId } from '../race/protocol'
import type { RouteLayout } from '../race/routes'
import { currentLap, rideMeters, routeSlope, startRoute, type RouteState } from '../route/routeSim'
import { nearTrap, stopCue, trapView, type TrapResult } from '../route/speedTraps'
import { CourseMinimap } from './CourseMinimap'
import { routeBestKey, type Profile, type RouteResult } from './profile'
import { Chip, DataRow, Pad, StopBlock, TrapStatus, glass, type Cell } from './RideHud'
import { demoStep, demoTick } from './routeDemo'
import { formatKm, formatTime, routeProfile, trapAnnouncement, trapBanner } from './routeFormat'
import { useTrapSounds } from './useTrapSounds'
import { Bar } from './ui'

/** What the Route Ride hands back: the result the profile needs, plus the trap results the summary shows. */
export type RouteRideEnd = {
  result: RouteResult
  traps: TrapResult[]
  /** Saved separately on older Rides whose finish times included penalties. */
  ridingSeconds?: number
}


export function RouteRideScreen({ profile, layout, laps, onFinish }: { profile: Profile; layout: RouteLayout; laps: number; onFinish: (end: RouteRideEnd) => void }) {
  const host = useRaceHost()
  const sim = useRef<RouteState>(startRoute(layout, { ftp: profile.ftp, riderKg: profile.riderKg }, laps))
  const [, render] = useState(0)
  const held = useRef({ pedal: false, push: false })
  const [fast, setFastState] = useState(false)
  const fastRef = useRef(false)
  const reducedMotion = useRef(false)
  const trapAudio = useTrapSounds(profile.trapSounds)
  const done = useRef(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const report = useRef(onFinish)
  report.current = onFinish
  const trackId = layout.id as RaceTrackId

  useEffect(() => {
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => { reducedMotion.current = on })
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { reducedMotion.current = on }, () => {})
    return () => motion.remove()
  }, [])

  const hold = (input: 'pedal' | 'push', on: boolean) => { held.current = { ...held.current, [input]: on }; render((n) => n + 1) }
  const setFast = (on: boolean) => { fastRef.current = on; setFastState(on) }

  /** Reports the Ride once, whether it ends at the line or by Forfeit, and stops the clock. */
  const finish = (forfeited: boolean) => {
    if (done.current) return
    done.current = true
    if (timer.current) clearInterval(timer.current)
    const s = sim.current
    const finished = !forfeited && s.finished
    report.current({
      result: {
        routeId: layout.id,
        laps: s.laps,
        minutesRidden: Math.round(s.seconds / 60),
        finishSeconds: finished ? s.seconds : null,
        lengthMeters: rideMeters(s),
        climbMeters: layout.climbMeters * s.laps,
      },
      traps: s.traps.results,
    })
  }

  useEffect(() => {
    trapAudio.observe(sim.current)
    host.send(rigMessage(trackId, profile.rig, []))
    timer.current = setInterval(() => {
      if (done.current) return
      const next = demoStep(sim.current, { pedaling: held.current.pedal || held.current.push, push: held.current.push }, fastRef.current)
      sim.current = next
      trapAudio.observe(next)
      host.send(routeFrame(next, reducedMotion.current))
      render((n) => n + 1)
      if (next.finished) finish(false)
    }, demoTick * 1000)
    return () => { if (timer.current) clearInterval(timer.current) }
  }, [])

  // Keyboard on web: hold Space to pedal, hold P to push, F for ×5.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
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
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up) }
  }, [])

  const s = sim.current
  const kmh = s.speed * 3.6
  const slope = Math.round(routeSlope(layout, s.meters) * 100)
  const view = trapView(s)
  const banner = trapBanner(view)
  const cue = stopCue(s)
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

      <DataRow cells={cells} onQuit={() => finish(true)}>
        <Bar value={s.meters} max={rideMeters(s)} height={4} />
      </DataRow>

      <View pointerEvents="none" style={{ position: 'absolute', top: 72, left: space.sm, right: space.sm, flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
        <Chip>{layout.name}{s.laps > 1 ? ` · Lap ${currentLap(s)}/${s.laps}` : ''} · {formatKm(Math.max(0, rideMeters(s) - s.meters))} left</Chip>
        <Chip>{best === undefined ? 'No best yet' : `Best ${formatTime(best)}`}</Chip>
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', top: 94, left: space.sm }}>
        <CourseMinimap courseId={trackId} meters={s.meters} />
      </View>

      {/* Read out by a screen reader only when the trap's state changes, not on every tick. */}
      <Text accessibilityLiveRegion="polite" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>{trapAnnouncement(view)}</Text>

      {cue && <StopBlock cue={cue} kmh={kmh} />}

      <View style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, gap: space.sm }}>
        {banner && <TrapStatus banner={banner} />}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Pad label="PEDAL" hint="ride 75% FTP · Space" on={held.current.pedal} tint={color.connected} onHold={(on) => hold('pedal', on)} />
          <Pad label="PUSH" hint={`legs ${Math.round(s.legs * 100)}% · P`} on={held.current.push} tint={color.primary} onHold={(on) => hold('push', on)} />
          <Pressable accessibilityRole="button" accessibilityState={{ selected: fast }} accessibilityLabel={fast ? 'Demo speed ×5 on' : 'Demo speed ×5 off'} onPress={() => setFast(!fast)}
            style={{ width: 76, borderRadius: 16, backgroundColor: fast ? color.warning : glass, borderWidth: 2, borderColor: color.warning, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: fast ? color.onPrimary : color.warning, fontSize: 22, fontWeight: '900' }}>{slowed ? '×1' : '×5'}</Text>
            <Text style={{ color: fast ? color.onPrimary : color.secondary, fontSize: 12, fontWeight: '600' }}>{slowed ? 'trap' : fast ? 'on · F' : 'F'}</Text>
          </Pressable>
        </View>
      </View>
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
