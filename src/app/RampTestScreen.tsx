import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Platform, View } from 'react-native'
import { color, space } from '../design/theme'
import { createRamp, ramp, rampResult, rampStep, rampTarget, stepRamp, type RampState } from '../game/rampTest'
import { layouts } from '../race/layouts'
import { pacerTint, rigMessage } from '../race/protocol'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { advanceTrack, startTrack, track, type TrackState } from '../race/trackProgress'
import type { Profile, RampRide } from './profile'
import { Banner, Chip, DataRow, Pad, Sheet, type Cell } from './RideHud'
import { demo } from './ridePlan'
import { Bar, P } from './ui'

type Phase = { kind: 'warmup'; t: number } | { kind: 'ramp' } | { kind: 'cooldown'; t: number }

const tick = 0.1
const trackId = 'blue-hour'
const layout = layouts[trackId]
/** The Dog's speed rises with the watts, relative to the rider's current FTP. */
const speedFor = (watts: number, ftp: number) => Math.min(1.5, Math.max(0.4, watts / ftp))

export function RampTestScreen({ profile, onFinish }: { profile: Profile; onFinish: (ride: RampRide) => void }) {
  const phase = useRef<Phase>({ kind: 'warmup', t: 0 })
  const test = useRef<RampState>(createRamp({ legsFtp: demo.riderFtp }))
  const place = useRef<TrackState>(startTrack())
  const pedal = useRef(false)
  const done = useRef(false)
  const reducedMotion = useRef(false)
  const [, render] = useState(0)
  const host = useRaceHost()

  const minutes = () => {
    const p = phase.current
    const easy = p.kind === 'warmup' ? (p.t / demo.warmupSeconds) * demo.rampMinutes.warmup
      : demo.rampMinutes.warmup + (p.kind === 'cooldown' ? (p.t / demo.cooldownSeconds) * demo.rampMinutes.cooldown : 0)
    return easy + test.current.t / 60
  }
  const leave = () => {
    if (done.current) return
    done.current = true
    // Null when the rider quit before the ramp ended: the minutes still count, but nothing was measured.
    const result = rampResult(test.current)
    onFinish({ minutesRidden: Math.round(minutes()), ftp: result?.ftp ?? null, bestMinuteWatts: result?.bestMinuteWatts ?? null })
  }
  const hold = (on: boolean) => { pedal.current = on; render((n) => n + 1) }

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { reducedMotion.current = on }, () => {})
    host.send(rigMessage(trackId, profile.rig, null))
    const id = setInterval(() => {
      const p = phase.current
      if (p.kind === 'ramp') {
        test.current = stepRamp(test.current, tick * demo.rampSpeedup, { pedaling: pedal.current })
        if (test.current.over) { phase.current = { kind: 'cooldown', t: 0 }; host.send(rigMessage(trackId, profile.rig, null)) }
      } else {
        const t = p.t + tick
        phase.current = { ...p, t }
        if (p.kind === 'warmup' && t >= demo.warmupSeconds) { phase.current = { kind: 'ramp' }; host.send(rigMessage(trackId, profile.rig, 'pacer')) }
        if (p.kind === 'cooldown' && t >= demo.cooldownSeconds) { leave(); return }
      }
      const s = test.current
      const racing = phase.current.kind === 'ramp'
      const watts = racing ? s.power : profile.ftp * 0.5
      place.current = advanceTrack(place.current, tick, speedFor(watts, profile.ftp))
      host.send({
        v: 1, type: 'frame', phase: phase.current.kind === 'ramp' ? 'challenge' : phase.current.kind,
        dogMeters: place.current.dogMeters,
        rivalMeters: racing ? place.current.dogMeters + 3 + pacerLead(s) : null,
        cadence: racing ? s.cadence : 80,
        effort: racing ? s.power / rampTarget(s.t) : 0.7,
        shortcut: 'none', shortcutIndex: -1, reducedMotion: reducedMotion.current,
      })
      render((n) => n + 1)
    }, tick * 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const key = (on: boolean) => (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      e.preventDefault()
      if (pedal.current !== on) hold(on)
    }
    const down = key(true)
    const up = key(false)
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up) }
  }, [])

  const p = phase.current
  const s = test.current
  const target = rampTarget(s.t)
  const left = ramp.stepSeconds - (s.t % ramp.stepSeconds)
  const dropIn = s.shortSince === null ? null : Math.max(0, Math.ceil(ramp.dropSeconds - (s.t - s.shortSince)))
  const ridden = `${Math.round(minutes())} min ridden`
  const cells: Cell[] = p.kind === 'ramp' ? [
    { label: `Step ${rampStep(s.t) + 1}`, value: `${target} W`, tint: color.primary },
    { label: 'Power', value: `${Math.round(s.power)}`, tint: dropIn === null ? color.connected : color.warning },
    { label: 'Cadence', value: `${Math.round(s.cadence)}`, tint: color.text },
    { label: `${Math.round(minutes())} min in`, value: `${Math.ceil(left)}s`, tint: color.text },
  ] : [
    { label: 'Ramp Test', value: p.kind === 'warmup' ? 'Warm-up' : 'Cool-down', tint: color.text },
    { label: ridden, value: `${Math.ceil((p.kind === 'warmup' ? demo.warmupSeconds : demo.cooldownSeconds) - p.t)}s`, tint: color.text },
  ]

  return (
    <View style={{ flex: 1 }}>
      <RaceView style={{ flex: 1 }} strip={{ dog: 60, rival: p.kind === 'ramp' ? 63 + pacerLead(s) : null, rivalTint: pacerTint, boosted: false }} />
      <DataRow cells={cells} onQuit={leave}>
        {p.kind === 'ramp' && <Bar value={ramp.stepSeconds - left} max={ramp.stepSeconds} height={4} />}
      </DataRow>
      {p.kind === 'ramp' ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', top: 68, left: space.sm, right: space.sm, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Chip>vs the Pacer</Chip>
            <Chip>Next step {target + ramp.stepWatts} W</Chip>
          </View>
          <View style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, gap: space.sm }}>
            {dropIn !== null
              ? <Banner tint={color.warning}>Dropping off! Get back to {Math.ceil(target * ramp.holdShare)} W · {dropIn}s</Banner>
              : s.freshness < 0.25 && <Banner tint={color.warning}>Almost empty. Hang on!</Banner>}
            <Pad label="PEDAL" hint={`legs ${Math.round(s.freshness * 100)}% · Space`} on={pedal.current} tint={color.connected} onHold={hold} />
          </View>
        </>
      ) : p.kind === 'warmup' ? (
        <Sheet>
          <P style={{ fontWeight: '700' }}>Stay with the Pacer as long as you can</P>
          <P dim style={{ fontSize: 14 }}>The trainer starts at {ramp.startWatts} W and adds {ramp.stepWatts} W every minute. Hold PEDAL to keep up. When you can’t, the test ends and your best minute sets your FTP. In the demo, a minute takes {ramp.stepSeconds / demo.rampSpeedup} s.</P>
        </Sheet>
      ) : (
        <Sheet><P style={{ fontWeight: '700' }}>That’s your limit. Spin easy.</P></Sheet>
      )}
    </View>
  )
}

/** How far the Pacer is ahead on screen, in meters. The demo rides faster than real life, so the gap shrinks to match. */
const pacerLead = (s: RampState): number => (s.pacerGap * track.metersPerSecond) / demo.rampSpeedup
