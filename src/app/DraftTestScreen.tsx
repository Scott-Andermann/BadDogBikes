// The race lab's Draft test (#117). Nothing here is saved to Ride history or earns Rep.
import { useEffect, useRef, useState } from 'react'
import { AppState, Platform, Text, View } from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import type { PairedTrainer } from '../ble/sensors'
import { createSimulatedClock } from '../core/simulated-clock'
import { color, space } from '../design/theme'
import { useReducedMotion } from '../kennel/useReducedMotion'
import { rigMessage, rivalRig } from '../race/protocol'
import { useRaceHost } from '../race/RaceHost'
import { RaceView } from '../race/RaceView'
import { freshRider, rideDemo } from '../racing/demoRider'
import {
  createDraftTest,
  draftColumns,
  draftHeadings,
  draftReading,
  draftReport,
  draftResult,
  draftRuns,
  draftTestDone,
  draftTestSeconds,
  stepDraftTest,
  type DraftResult,
  type DraftRun,
} from '../racing/draftTest'
import { clock } from '../racing/raceDisplay'
import { dogOf } from '../racing/raceSim'
import { raceStart } from '../racing/raceStart'
import { createTrainerRider, type TrainerRider } from '../racing/trainerRider'
import { Countdown } from './Countdown'
import type { Profile } from './profile'
import { driveRideClock } from './rideClock'
import { Banner, Chip, DataRow, Pad, Sheet, webKey } from './RideHud'
import { Button, H, P } from './ui'

const tick = 0.1
/** A Region track: flat, with no Speed Traps. */
const track = 'furnace'

/** `trainer` is null on the demo's pads. */
export function DraftTestScreen({ profile, run, trainer, onDone }: { profile: Profile; run: DraftRun; trainer: PairedTrainer | null; onDone: () => void }) {
  useKeepAwake()
  const host = useRaceHost()
  const reduceMotion = useReducedMotion()
  // The frames are built by the clock set up on the first render, when the setting isn't known yet.
  const reducedMotion = useRef(reduceMotion)
  reducedMotion.current = reduceMotion
  const test = useRef(createDraftTest(run, profile.ftp))
  /** Time to get up to watts before the run starts. */
  const countdown = useRef<number>(raceStart.countdownSeconds)
  const rider = useRef(freshRider())
  const held = useRef({ pedal: false, push: false })
  const legs = useRef<TrainerRider | null>(null)
  const paused = useRef(false)
  /** The latest result of each run ridden on this visit. */
  const results = useRef<DraftResult[]>([])
  /** Set when a run is over or given up: the results are on screen. */
  const showing = useRef(false)
  const [copied, setCopied] = useState<boolean | null>(null)
  const [, render] = useState(0)
  const redraw = () => render((n) => n + 1)

  const hold = (input: 'pedal' | 'push', on: boolean) => { held.current = { ...held.current, [input]: on }; redraw() }
  const pause = () => {
    if (showing.current) return
    paused.current = true
    held.current = { pedal: false, push: false }
    redraw()
  }
  const resume = () => {
    if (trainer && trainer.link.getConnectionState() !== 'connected') return
    paused.current = false
    redraw()
  }
  const quit = () => {
    if (showing.current || results.current.length === 0) return onDone()
    paused.current = false
    showing.current = true
    redraw()
  }
  const again = (next: DraftRun) => {
    test.current = createDraftTest(next, profile.ftp)
    // The results cover the pads, so a pad held then never hears its release. Each run also starts on fresh demo legs.
    held.current = { pedal: false, push: false }
    rider.current = freshRider()
    countdown.current = raceStart.countdownSeconds
    showing.current = false
    setCopied(null)
    // The trainer can drop while the results are up.
    if (trainer && trainer.link.getConnectionState() !== 'connected') pause()
    else redraw()
  }
  const copy = () => {
    // A browser without a clipboard rejects here too, so the rider is told either way.
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(draftReport(results.current)))
      .then(() => setCopied(true), () => setCopied(false))
  }

  useEffect(() => {
    host.send({ ...rigMessage(track, profile.rig, [rivalRig('pacer')]), startsRide: true })
    const rideClock = createSimulatedClock()
    if (trainer) {
      trainer.link.useClock(rideClock.nowMs)
      legs.current = createTrainerRider(trainer.link, profile.ftp, rideClock.nowMs)
    }
    rideClock.every(tick * 1000, () => {
      if (paused.current || showing.current) return
      if (legs.current) {
        legs.current.steer(false)
        rider.current = { ...rider.current, effort: legs.current.effort() }
      } else {
        rider.current = rideDemo(rider.current, held.current, 1, tick)
      }
      if (countdown.current > 0) {
        countdown.current = countdown.current - tick > 1e-6 ? countdown.current - tick : 0
        return
      }
      test.current = stepDraftTest(test.current, tick, rider.current.effort)
      const result = draftResult(test.current)
      if (result) {
        results.current = [...results.current.filter((x) => x.run !== result.run), result]
        showing.current = true
      }
    })
    const stopClock = driveRideClock(rideClock, 1, (at) => {
      const { race } = test.current
      const dog = dogOf(race)
      const still = paused.current || showing.current || countdown.current > 0
      host.send({
        v: 2, type: 'frame', phase: 'race', at, dogMeters: dog.meters, inLine: true, wide: dog.wide,
        rivals: race.racers.slice(1).map((x) => ({ meters: x.meters, cadence: still ? 0 : 90, wide: false })),
        cadence: still ? 0 : legs.current ? legs.current.cadence() : held.current.push ? 100 : held.current.pedal ? 90 : 0, effort: still ? 0 : rider.current.effort,
        shortcut: 'none', shortcutIndex: -1, reducedMotion: reducedMotion.current,
      })
      redraw()
    })
    const stopWatching = trainer?.link.subscribeConnectionState((state) => { if (state !== 'connected') pause(); else redraw() })
    if (trainer && trainer.link.getConnectionState() !== 'connected') pause()
    const appState = AppState.addEventListener('change', (state) => { if (state !== 'active') pause() })
    return () => {
      stopClock()
      stopWatching?.()
      appState.remove()
      legs.current?.stop()
      trainer?.release()
    }
  }, [])

  // Keyboard on web: hold Space to pedal and P to push, as in a Race.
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
    }
    const down = key(true), up = key(false)
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up) }
  }, [])

  const now = draftReading(test.current)
  const running = draftRuns.find((x) => x.id === test.current.run)!
  const dog = dogOf(test.current.race)
  const connected = !trainer || trainer.link.getConnectionState() === 'connected'
  const counting = countdown.current > 0

  return (
    <View style={{ flex: 1 }}>
      <RaceView style={{ flex: 1 }} strip={{ dog: dog.meters, rivals: test.current.race.racers.slice(1).map((x) => ({ at: x.meters, tint: rivalRig('pacer').tint })), boosted: false, window: 30 }} />
      <DataRow quitLabel="Quit Draft test" pauseLabel="Pause Draft test" onQuit={quit} onPause={paused.current || showing.current ? undefined : pause} pauseKey="Esc"
        cells={[
          { label: 'Power', value: `${Math.round(legs.current ? legs.current.watts() : rider.current.effort * profile.ftp)} W`, tint: color.text },
          { label: 'km/h', value: now.kmh.toFixed(1), tint: color.text },
          { label: 'Gap', value: `${now.gap.toFixed(1)} m`, tint: color.text },
          { label: 'Draft', value: `${Math.round(now.draft * 100)}%`, tint: now.draft > 0 ? color.connected : color.text },
        ]} />
      {!showing.current && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 72, left: space.sm, right: space.sm, alignItems: 'center', gap: space.xs }}>
          <Chip>{running.label} · {clock(Math.ceil(draftTestSeconds - test.current.race.t))} left</Chip>
          <Chip>{running.hint(profile.ftp)}</Chip>
          {legs.current?.silent() && <Banner tint={color.warning}>No data from your trainer. Your Dog has stopped.</Banner>}
        </View>
      )}
      {counting && !showing.current && !paused.current && <Countdown key={Math.ceil(countdown.current - 1e-6)} value={Math.ceil(countdown.current - 1e-6)} still={reduceMotion} />}

      {showing.current ? (
        <Sheet tall>
          <H>{draftTestDone(test.current) ? 'Run finished' : 'Draft test results'}</H>
          <P dim>Averages over the last minute of each run.</P>
          <View>
            {[draftHeadings, ...results.current.map(draftColumns)].map((row, i) => (
              <View key={row[0]} style={{ flexDirection: 'row', gap: space.xs }}>
                {row.map((value, j) => (
                  <Text key={j} selectable style={{ flex: j === 0 ? 2 : 1, textAlign: j === 0 ? 'left' : 'right', color: i === 0 ? color.secondary : color.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Text>
                ))}
              </View>
            ))}
          </View>
          {Platform.OS === 'web' && <Button label="Copy results" onPress={copy} />}
          {copied !== null && <P>{copied ? 'Copied.' : 'Couldn’t copy. Select the results above instead.'}</P>}
          {draftRuns.map((x) => <Button key={x.id} kind="secondary" label={`Ride: ${x.label}`} onPress={() => again(x.id)} />)}
          <Button kind="secondary" label="Done" onPress={onDone} />
        </Sheet>
      ) : paused.current ? (
        <Sheet>
          <H>{connected ? 'Paused' : 'Trainer disconnected'}</H>
          <P dim>{connected ? 'The test waits for you.' : trainer?.link.getError() || 'Resume when the trainer is back.'}</P>
          <Button label={`Resume${webKey('Esc')}`} disabled={!connected} onPress={resume} />
          <Button kind="secondary" label="Quit Draft test" onPress={quit} />
        </Sheet>
      ) : !trainer && (
        <View style={{ position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, flexDirection: 'row', gap: space.sm }}>
          <Pad label="PEDAL" hint="hold a wheel · Space" on={held.current.pedal} tint={color.connected} onHold={(on) => hold('pedal', on)} />
          <Pad label="PUSH" hint="P · both = sprint" on={held.current.push} tint={color.primary} onHold={(on) => hold('push', on)} />
        </View>
      )}
    </View>
  )
}
