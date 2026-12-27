import { useEffect, useRef, useState } from 'react'
import { AppState, Platform, View } from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import type { PairedTrainer } from '../ble/sensors'
import { createRideRecorder } from '../core/ride-recorder'
import { createSimulatedClock } from '../core/simulated-clock'
import { color, space } from '../design/theme'
import { createRampSession, demoPace, type RampPhase, type RampView } from '../game/rampSession'
import { ramp } from '../game/rampTest'
import { useReducedMotion } from '../kennel/useReducedMotion'
import { besideRival, pacerTint, rigMessage, rivalRig } from '../race/protocol'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { advanceTrack, startTrack, track, type TrackState } from '../race/trackProgress'
import type { Profile, RampRide } from './profile'
import { Banner, Chip, DataRow, Pad, Sheet, type Cell } from './RideHud'
import { driveRideClock } from './rideClock'
import { demo } from './ridePlan'
import { rampRide } from './rideResults'
import { formatTime } from './routeFormat'
import { Bar, Button, H, P } from './ui'

const tickMs = 100
const trackId = 'blue-hour'
const phaseNames: Record<RampPhase, string> = {
  warmup: 'Warm-up',
  ramp: 'Ramp',
  cooldown: 'Cool-down',
}
/** The Dog's speed rises with the watts, relative to the rider's current FTP. */
const speedFor = (watts: number, ftp: number) => Math.min(1.5, Math.max(0.4, watts / ftp))

/** Without a trainer this is a demo: the same test sped up, ridden with the PEDAL pad. */
export function RampTestScreen({
  profile,
  trainer,
  onFinish,
}: {
  profile: Profile
  trainer: PairedTrainer | null
  onFinish: (ride: RampRide) => void
}) {
  useKeepAwake()
  const [clock] = useState(createSimulatedClock)
  const pedal = useRef(false)
  const [session] = useState(() =>
    createRampSession({
      clock,
      ftp: profile.ftp,
      ...(trainer
        ? { link: trainer.link }
        : { demo: { pedaling: () => pedal.current, legsFtp: demo.riderFtp, pace: demoPace } }),
    }),
  )
  const [recorder] = useState(() => (trainer ? createRideRecorder(Date.now) : null))
  const place = useRef<TrackState>(startTrack())
  const done = useRef(false)
  const reduceMotion = useReducedMotion()
  const reducedMotion = useRef(reduceMotion)
  reducedMotion.current = reduceMotion
  const [, render] = useState(0)
  const redraw = () => render((n) => n + 1)
  const host = useRaceHost()

  const leave = () => {
    if (done.current) return
    done.current = true
    recorder?.stop()
    onFinish(
      rampRide({
        view: session.view(),
        onTrainer: trainer !== null,
        recorder,
        virtualDistanceMeters: place.current.dogMeters,
      }),
    )
  }
  const hold = (on: boolean) => {
    pedal.current = on
    redraw()
  }
  const pause = () => {
    session.pause()
    recorder?.pause()
    redraw()
  }
  const resume = () => {
    session.resume()
    if (!session.view().paused) recorder?.resume()
    redraw()
  }
  const endRamp = () => {
    session.endRamp()
    resume()
  }

  useEffect(() => {
    host.send(rigMessage(trackId, profile.rig, []))
    let shown: RampPhase = 'warmup'
    recorder?.setDistance(0)
    const stopTrack = clock.every(tickMs, () => {
      const view = session.view()
      const still = view.paused || view.silent
      place.current = advanceTrack(
        place.current,
        still ? 0 : tickMs / 1000,
        speedFor(view.watts, profile.ftp),
      )
      recorder?.setDistance(place.current.dogMeters)
      recorder?.setContext(
        view.phase === 'warmup' ? {} : { targetWatts: view.targetWatts ?? undefined },
      )
    })
    const stopClock = driveRideClock(clock, 1, (at) => {
      const view = session.view()
      if (view.phase !== shown) {
        shown = view.phase
        host.send(rigMessage(trackId, profile.rig, shown === 'ramp' ? [rivalRig('pacer')] : []))
      }
      const racing = view.phase === 'ramp'
      host.send({
        v: 2,
        type: 'frame',
        phase: racing ? 'challenge' : view.phase === 'warmup' ? 'warmup' : 'cooldown',
        dogMeters: place.current.dogMeters,
        ...besideRival(racing ? place.current.dogMeters + 3 + pacerLead(view, !trainer) : null),
        cadence: view.cadence,
        effort: view.watts / (view.targetWatts ?? profile.ftp),
        shortcut: 'none',
        shortcutIndex: -1,
        reducedMotion: reducedMotion.current,
        at,
      })
      if (view.finished) leave()
      else redraw()
    })
    const stopTelemetry = trainer?.link.subscribeTelemetry((heard) => recorder?.hear(heard))
    const stopDistance = trainer?.link.subscribeDistance((meters) => recorder?.hearDistance(meters))
    // The session pauses itself when the connection drops; the recording follows it.
    const stopWatching = trainer?.link.subscribeConnectionState((state) => {
      if (state !== 'connected') pause()
      else redraw()
    })
    const appState =
      trainer &&
      AppState.addEventListener('change', (state) => {
        if (state !== 'active') pause()
      })
    if (session.view().paused) recorder?.pause()
    return () => {
      stopClock()
      stopTrack()
      stopTelemetry?.()
      stopDistance?.()
      stopWatching?.()
      appState?.remove()
      session.stop()
      trainer?.release()
    }
  }, [])

  useEffect(() => {
    if (trainer || Platform.OS !== 'web' || typeof document === 'undefined') return
    const key = (on: boolean) => (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      e.preventDefault()
      if (pedal.current !== on) hold(on)
    }
    const down = key(true)
    const up = key(false)
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
    }
  }, [])

  const view = session.view()
  const { phase, test, targetWatts: target, secondsLeft, result } = view
  const ramping = phase === 'ramp'
  const dropIn =
    ramping && test.shortSince !== null
      ? Math.max(0, Math.ceil(ramp.dropSeconds - (test.t - test.shortSince)))
      : null
  const lead = pacerLead(view, !trainer)
  const heartRateBpm = trainer?.link.getHeartRate()
  const nextWatts = ramp.startWatts + ramp.stepWatts * (Math.floor(test.t / ramp.stepSeconds) + 1)
  const minutesIn = `${Math.round(view.minutes)} min in`
  const cells: Cell[] = [
    {
      label: ramping ? `Step ${Math.floor(test.t / ramp.stepSeconds) + 1}` : phaseNames[phase],
      value: target === null ? 'Flat' : `${target} W`,
      tint: color.primary,
    },
    {
      label: 'Power',
      value: `${Math.round(view.watts)}`,
      tint: dropIn === null ? color.connected : color.warning,
    },
    { label: 'Cadence', value: `${Math.round(view.cadence)}`, tint: color.text },
    {
      label: minutesIn,
      value: secondsLeft > 90 ? formatTime(secondsLeft) : `${Math.ceil(secondsLeft)}s`,
      tint: color.text,
    },
  ]

  return (
    <View style={{ flex: 1 }}>
      <RaceView
        style={{ flex: 1 }}
        strip={{
          dog: 60,
          rivals: ramping ? [{ at: 63 + lead, tint: pacerTint }] : [],
          boosted: false,
        }}
      />
      <DataRow
        cells={cells}
        onQuit={trainer ? pause : leave}
        onPause={trainer && !view.paused ? pause : undefined}
        quitLabel="End Ramp Test"
        pauseLabel="Pause Ramp Test"
      >
        {ramping && <Bar value={test.t % ramp.stepSeconds} max={ramp.stepSeconds} height={4} />}
      </DataRow>
      {(ramping || heartRateBpm !== undefined) && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 68,
            left: space.sm,
            right: space.sm,
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <Chip>
            {[ramping && 'vs the Pacer', heartRateBpm !== undefined && `${heartRateBpm} bpm`]
              .filter(Boolean)
              .join(' · ')}
          </Chip>
          {ramping && <Chip>Next step {nextWatts} W</Chip>}
        </View>
      )}
      {view.paused ? (
        <Sheet>
          <H>{view.connected ? 'Paused' : 'Trainer disconnected'}</H>
          <P dim>
            {!view.connected
              ? trainer?.link.getError() || 'Your test is safe. Resume when the trainer is back.'
              : ramping
                ? `Resume goes straight back to ${target} W. A long rest makes the result less accurate.`
                : 'The test waits for you.'}
          </P>
          <Button label="Resume" disabled={!view.connected} onPress={resume} />
          {ramping && <Button kind="secondary" label="I’m done. Score my test" onPress={endRamp} />}
          <Button
            kind="secondary"
            label={phase === 'cooldown' ? 'Skip cool-down' : 'Quit without a result'}
            onPress={leave}
          />
        </Sheet>
      ) : ramping ? (
        <View
          style={{
            position: 'absolute',
            left: space.sm,
            right: space.sm,
            bottom: space.sm,
            gap: space.sm,
          }}
        >
          {view.silent ? (
            <Banner tint={color.warning}>
              No data from your trainer. The test is waiting. If you’re done, pause to score it.
            </Banner>
          ) : dropIn !== null ? (
            <Banner tint={color.warning}>
              Dropping off! Get back to {Math.ceil((target ?? 0) * ramp.holdShare)} W · {dropIn}s
            </Banner>
          ) : (
            !trainer &&
            test.freshness < 0.25 && <Banner tint={color.warning}>Almost empty. Hang on!</Banner>
          )}
          {!trainer && (
            <Pad
              label="PEDAL"
              hint={`legs ${Math.round(test.freshness * 100)}% · Space`}
              on={pedal.current}
              tint={color.connected}
              onHold={hold}
            />
          )}
        </View>
      ) : (
        <Sheet>
          {view.silent && (
            <P style={{ color: color.warning, fontWeight: '700' }}>
              No data from your trainer. Start pedaling to go on.
            </P>
          )}
          {phase === 'warmup' ? (
            <>
              <P style={{ fontWeight: '700' }}>
                Spin easy, then stay with the Pacer as long as you can
              </P>
              <P dim style={{ fontSize: 14 }}>
                The ramp starts at {ramp.startWatts} W and adds {ramp.stepWatts} W every minute.{' '}
                {trainer
                  ? 'The road is flat until then, so ride and shift as you like. In the ramp the trainer sets the load: keep your cadence steady and don’t shift. When you can’t hold on, stop pedaling: the load drops, and your best minute sets your FTP.'
                  : `Hold PEDAL${Platform.OS === 'web' ? ' (Space)' : ''} to keep up. This is a demo, so a minute takes ${ramp.stepSeconds / demoPace.ramp} s and your FTP stays as it is.`}
              </P>
            </>
          ) : (
            <>
              <P style={{ fontWeight: '700' }}>
                {result
                  ? `That’s your limit: ${result.bestMinuteWatts} W for your best minute.`
                  : 'The test is over.'}{' '}
                Spin easy.
              </P>
              {trainer && <Button kind="secondary" label="Skip cool-down" onPress={leave} />}
            </>
          )}
        </Sheet>
      )}
    </View>
  )
}

/** How far the Pacer is ahead on screen, in meters. The demo rides faster than real life, so the gap shrinks to match. */
const pacerLead = ({ test }: RampView, sped: boolean): number =>
  (test.pacerGap * track.metersPerSecond) / (sped ? demoPace.ramp : 1)
