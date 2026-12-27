// One Ramp Test from warm-up to cool-down. On a trainer it runs in real time: a flat road to warm up, then ERG
// (ADR 0004). The demo rides the same test sped up, with simulated legs.
import { complianceRules } from '../core/compliance'
import type {
  TrainerClock,
  TrainerControl,
  TrainerLink,
  TrainerTelemetry,
} from '../core/trainer-link'
import {
  createRamp,
  endRamp,
  ramp,
  rampResult,
  rampTarget,
  stepRamp,
  type RampResult,
  type RampState,
} from './rampTest'

export type RampPhase = 'warmup' | 'ramp' | 'cooldown'
/** How many times faster than real life each phase runs. */
type Pace = Readonly<Record<RampPhase, number>>

const easySeconds = { warmup: 300, cooldown: 300 } as const
const realPace: Pace = { warmup: 1, ramp: 1, cooldown: 1 }
export const demoPace: Pace = { warmup: 75, ramp: 6, cooldown: 100 }

const easyShare = 0.5

type Options = { clock: TrainerClock; ftp: number } & (
  | { link: TrainerLink; demo?: undefined }
  | { link?: undefined; demo: { pedaling: () => boolean; legsFtp: number; pace: Pace } }
)

export type RampView = {
  phase: RampPhase
  paused: boolean
  connected: boolean
  /** The trainer is connected but says nothing, so the test waits. */
  silent: boolean
  /** The cool-down is done. */
  finished: boolean
  test: RampState
  /** Null in the warm-up, where the rider sets the power. */
  targetWatts: number | null
  watts: number
  cadence: number
  /** Until the next step, or the end of the warm-up or cool-down, as the rider experiences it. */
  secondsLeft: number
  minutes: number
  /** Null until the ramp has ended with at least a full minute ridden. */
  result: RampResult | null
}

export type RampSession = ReturnType<typeof createRampSession>

export function createRampSession({ clock, ftp, link, demo }: Options) {
  const pace = demo?.pace ?? realPace
  // The FTP may be a guess, so the easy load never goes over the ramp's own first step.
  const easyWatts = Math.round(Math.min(ramp.startWatts, ftp * easyShare))
  const stepMs = link ? 250 : 100

  let phase: RampPhase = 'warmup'
  /** Seconds into the warm-up or cool-down. */
  let easyT = 0
  let test = createRamp({ legsFtp: demo?.legsFtp ?? ftp })
  let paused = false
  let finished = false
  let latest: TrainerTelemetry | null = null
  let heardAtMs = clock.nowMs()
  let sent: TrainerControl | null = null

  const connected = () => !link || link.getConnectionState() === 'connected'
  const silent = () => !!link && clock.nowMs() - heardAtMs > complianceRules.silentMs
  const target = () =>
    phase === 'warmup' ? null : phase === 'ramp' ? rampTarget(test.t) : easyWatts

  /** A rider who is paused, or whose trainer has just come back, never meets a hard load before they resume. */
  function aim() {
    const goal = target()
    const next: TrainerControl =
      goal === null
        ? { kind: 'slope', slope: 0 }
        : { kind: 'erg', watts: paused ? easyWatts : goal }
    if (
      !link ||
      (sent?.kind === next.kind &&
        (next.kind === 'slope' || (sent.kind === 'erg' && sent.watts === next.watts)))
    )
      return
    sent = next
    link.setControl(next)
  }

  function pause() {
    if (paused || finished) return
    paused = true
    aim()
  }

  function coolDown() {
    phase = 'cooldown'
    easyT = 0
    aim()
  }

  function step() {
    if (paused || finished || silent()) return
    const dt = (stepMs / 1000) * pace[phase]
    if (phase === 'ramp') {
      test = stepRamp(
        test,
        dt,
        demo ? { pedaling: demo.pedaling() } : { watts: latest?.powerWatts ?? 0 },
      )
      if (test.over) coolDown()
    } else {
      easyT += dt
      if (easyT >= easySeconds[phase] - 1e-6) {
        if (phase === 'warmup') phase = 'ramp'
        else finished = true
      }
    }
    aim()
  }

  const stopHearing = link?.subscribeTelemetry((sample) => {
    latest = sample
    heardAtMs = clock.nowMs()
  })
  const stopWatching = link?.subscribeConnectionState((state) => {
    if (state !== 'connected') pause()
  })
  const stopSteps = clock.every(stepMs, step)
  aim()
  if (!connected()) pause()

  return {
    pause,
    resume() {
      if (!paused || !connected()) return
      paused = false
      heardAtMs = clock.nowMs()
      // The load takes a moment to come back, and the break is no sign of a rider dropping off.
      test = { ...test, shortSince: null }
      aim()
    },
    /** The rider is done: scores what they rode, as if they had just dropped off. */
    endRamp() {
      if (phase !== 'ramp') return
      test = endRamp(test)
      coolDown()
    },
    stop() {
      stopSteps()
      stopHearing?.()
      stopWatching?.()
    },
    view(): RampView {
      const easy = phase === 'ramp' ? null : easySeconds[phase]
      const riding = !paused && !silent()
      const warmedUp = phase === 'warmup' ? easyT : easySeconds.warmup
      return {
        phase,
        paused,
        connected: connected(),
        silent: silent(),
        finished,
        test,
        targetWatts: target(),
        watts: !riding
          ? 0
          : link
            ? (latest?.powerWatts ?? 0)
            : phase === 'ramp'
              ? test.power
              : easyWatts,
        cadence: !riding
          ? 0
          : link
            ? (latest?.cadenceRpm ?? 0)
            : phase === 'ramp'
              ? test.cadence
              : 80,
        secondsLeft:
          Math.max(
            0,
            easy === null ? ramp.stepSeconds - (test.t % ramp.stepSeconds) : easy - easyT,
          ) / pace[phase],
        minutes: (warmedUp + test.t + (phase === 'cooldown' ? easyT : 0)) / 60,
        result: rampResult(test),
      }
    },
  }
}
