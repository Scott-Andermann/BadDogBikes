// One Ride: the engine's phases, time and samples, joined to the race, the track and the Run's ledger.
// The screen draws `view()` and passes on taps; nothing here knows about React or Unity.
import { creditedMinutes, rideTypes, type BuiltRide } from '../app/ridePlan'
import type { RideResult } from '../app/profile'
import { complianceRules, judgeCompliance, type ComplianceResult } from '../core/compliance'
import type { PlanPhase } from '../core/plan'
import { createRideDistance } from '../core/ride-distance'
import type { MomentKind, RideMoment, RideSample } from '../core/ride-fit'
import { startRide, type ChallengeWindow, type RideSnapshot } from '../core/ride-engine'
import type {
  SimulatedLink,
  TrainerClock,
  TrainerControl,
  TrainerLink,
  TrainerTelemetry,
} from '../core/trainer-link'
import { item } from '../progression/catalog'
import type { Rig } from '../progression/rig'
import { tuning } from '../progression/tuning'
import {
  advanceTrack,
  offerShortcut,
  slopeAt,
  startTrack,
  takeLane,
  type TrackState,
} from '../race/trackProgress'
import {
  createChallenge,
  finishChallenge,
  onAutopilot,
  slopeSpeed,
  startAutopilot,
  stepChallenge,
  takeShortcut,
  targetWatts,
  type ChallengeState,
} from './challengeSim'
import { newLedger, pickUpgrade, resolveChallenge, type Ledger } from './ledger'
import { offerUpgrades, raceBoosts, type UpgradeId } from './upgrades'

const stepMs = 100
/** The Dog's speed outside Challenges, where 1 is riding the Plan. */
const cruiseSpeed = 0.75
/** A looked-at Upgrade is chosen by itself after this long. */
const autoConfirmMs = 5000
/** Smallest slope change worth sending to the trainer. */
const slopeStep = 0.005

type Recovery = {
  offer: UpgradeId[]
  preview?: UpgradeId
  choice: UpgradeId | null
  confirmInMs?: number
}
type ChallengeFinish = { meters: number; shortcutIndex: number }

export type RideView = {
  status: RideSnapshot['status']
  connected: boolean
  phase: { kind: PlanPhase['kind']; remainingMs: number } | null
  /** The Challenge being ridden, or the next one. */
  challengeIndex: number
  targetWatts: number | null
  /** Null until the trainer speaks, and once it has fallen silent. */
  telemetry: TrainerTelemetry | null
  /** Riding, but a connected trainer has stopped sending: it counts as 0 W. */
  trainerSilent: boolean
  race: ChallengeState | null
  finish: ChallengeFinish | null
  compliance: ComplianceResult | null
  /** Null once the choice has closed. `confirmInMs` counts down to choosing the previewed card. */
  recovery: (Recovery & { closesInMs: number }) | null
  /** The latest finished Challenge had no power data to judge. */
  lastUnscored: boolean
  ledger: Ledger
  track: TrackState
  minutes: number
  result: RideResult | null
}

export type RideSession = ReturnType<typeof createRideSession>

/** Starts the Ride at once, on a trainer that is already connected. It steps itself with the clock. */
export function createRideSession({
  ride: built,
  rig,
  ftp,
  trainer,
  clock,
  random,
  now,
}: {
  ride: BuiltRide
  rig: Rig
  ftp: number
  trainer: TrainerLink & Partial<Pick<SimulatedLink, 'cue'>>
  clock: TrainerClock
  random: () => number
  /** Real time, which goes on while the app is suspended and `clock` stands still. */
  now: () => number
}) {
  const { layout } = rideTypes[built.type]
  const { phases } = built.plan
  const perk = item(rig.move).perk

  let phaseIndex = 0
  let phaseStartMs = 0
  let riddenMs = 0
  let challengeIndex = 0
  let race: ChallengeState | null = null
  let finish: { watts: number; position: ChallengeFinish } | null = null
  let budget = 0
  let shortcutTakenThisRun = false
  /** Parts of this Challenge the judge leaves out, in ridden time. */
  let excluded: { startMs: number; endMs: number }[] = []
  let recovery: Recovery | null = null
  let lastUnscored = false
  let ledger = newLedger(perk)
  let track = startTrack()
  let sent: TrainerControl = { kind: 'slope', slope: 0 }
  let latest: TrainerTelemetry | null = null
  /** When the trainer last spoke, or riding last resumed: a pause is not the trainer's silence. */
  let heardAtMs = clock.nowMs()
  // The recording is in real time, so a Ride exports with its true times.
  const startedAtMs = now()
  let toRealMs = startedAtMs - clock.nowMs()
  const samples: RideSample[] = []
  const moments: RideMoment[] = []
  const mark = (kind: MomentKind) => moments.push({ kind, atMs: clock.nowMs() + toRealMs })
  const distance = createRideDistance()
  const pauses: { startMs: number; endMs: number }[] = []
  let pausedAtMs: number | null = null
  let result: RideResult | null = null

  const engine = startRide(built.plan, trainer, clock)
  let snapshot = engine.getSnapshot()
  const stopDistance = trainer.subscribeDistance?.((meters) => {
    if (engine.getSnapshot().status === 'riding') distance.hear(meters)
  })
  const stopWatchingDistance = trainer.subscribeConnectionState((state) => {
    if (state !== 'connected') distance.breakSegment()
  })

  const unsubscribe = trainer.subscribeTelemetry((heard) => {
    latest = heard
    heardAtMs = Math.max(heardAtMs, heard.timestampMs)
    if (snapshot.status !== 'riding') return
    const sample = {
      ...heard,
      timestampMs: heard.timestampMs + toRealMs,
      distanceMeters: track.dogMeters,
      targetWatts: phases[phaseIndex]!.targetWatts,
    }
    // One per second is all a FIT file holds.
    const last = samples[samples.length - 1]
    if (!last || Math.floor(sample.timestampMs / 1000) > Math.floor(last.timestampMs / 1000))
      samples.push(sample)
  })
  const stopSteps = clock.every(stepMs, step)

  function enter(index: number) {
    const phase = phases[index]!
    // A Challenge ends for a reader of the recording where the next thing starts, the cool-down included.
    if (phase.kind === 'challenge') mark('challenge')
    else if (phase.kind === 'recovery' || phases[index - 1]?.kind === 'challenge') mark('recovery')
    if (phase.kind === 'recovery') {
      recovery = {
        offer: offerUpgrades(ledger.upgrades, random, { size: ledger.offerSize }),
        choice: null,
      }
    }
    if (phase.kind !== 'challenge') return
    const rival = built.rivals[challengeIndex]!
    const isLast = challengeIndex === built.rivals.length - 1
    const boosts = raceBoosts(ledger.upgrades)
    budget =
      tuning.baseShortcuts +
      boosts.extraShortcuts +
      (rival.isBoss && perk === 'bossExtraShortcut' ? 1 : 0)
    excluded = [{ startMs: phaseStartMs, endMs: phaseStartMs + complianceRules.settleMs }]
    sent = { kind: 'slope', slope: 0 } // what the engine sends as a Challenge starts
    race = createChallenge({
      planWatts: phase.targetWatts,
      ftp,
      durationS: phase.durationMs / 1000,
      // Shortcuts open as the Dog nears a Shortcut corner on the track (offerShortcut), up to this budget.
      shortcuts: [],
      burstMultiplier:
        boosts.burst * (perk === 'lastChallengeDouble' && isLast ? tuning.lastChallengePerk : 1),
      firstShortcutDouble: perk === 'firstShortcutDouble' && !shortcutTakenThisRun,
      rivalPace: rival.rivalPace,
      rivalQuirk: rival.quirk,
      boosts,
    })
    steerTrainer()
  }

  function leave(index: number) {
    if (phases[index]!.kind === 'recovery') closeRecovery()
    if (!race) return
    const window = snapshot.challenges.find((c) => c.phaseIndex === index)
    const judged = window ? judge(window, race) : null
    lastUnscored = !judged || judged.outcome === 'unscored'
    if (!lastUnscored) {
      const outcome = finishChallenge(race, judged!.outcome === 'pass')
      ledger = resolveChallenge(ledger, {
        ...outcome,
        isBoss: built.rivals[challengeIndex]!.isBoss,
      })
    }
    race = null
    finish = null
    // A Shortcut still being ridden carries on into Recovery; the Dog leaves it at its exit.
    track = { ...track, offered: null }
    challengeIndex++
  }

  const judge = (window: ChallengeWindow, s: ChallengeState) =>
    judgeCompliance({
      samples: window.samples,
      floorWatts: s.planWatts,
      excluded,
      startMs: window.challengeStartMs,
      endMs: window.challengeStartMs + window.riddenMs,
    })

  const silent = () => clock.nowMs() - heardAtMs > complianceRules.silentMs
  const heard = () => (silent() ? null : latest)

  function updateFinish() {
    if (!race || snapshot.status !== 'riding') return
    const watts = heard()?.powerWatts ?? 0
    if (finish?.watts === watts) return
    let projectedRace = race
    let projectedTrack = track
    const remainingMs = phaseStartMs + phases[phaseIndex]!.durationMs - riddenMs
    // Ride out the interval at the measured watts with the choices already made.
    for (let left = remainingMs; left > 0; left -= stepMs) {
      const seconds = Math.min(left, stepMs) / 1000
      projectedRace = stepChallenge(projectedRace, seconds, {
        watts,
        cadence: race.cadence,
        slope: slopeAt(projectedTrack, layout),
      })
      projectedTrack = advanceTrack(projectedTrack, seconds, projectedRace.groundSpeed)
    }
    finish = {
      watts,
      position: {
        meters: projectedTrack.dogMeters,
        shortcutIndex: projectedTrack.lane?.index ?? -1,
      },
    }
  }

  /** The race, track and Recovery over `ms` of riding inside the current phase. */
  function advance(ms: number) {
    for (let left = ms; left > 0; left -= stepMs) {
      const slice = Math.min(left, stepMs)
      const seconds = slice / 1000
      if (race) {
        const sample = heard()
        race = stepChallenge(race, seconds, {
          watts: sample?.powerWatts ?? 0,
          cadence: sample?.cadenceRpm ?? 0,
          slope: slopeAt(track, layout),
        })
        track = advanceTrack(track, seconds, race.groundSpeed)
        ;({ s: race, state: track } = offerShortcut(race, track, layout, budget))
      } else {
        track = advanceTrack(track, seconds, cruiseSpeed * slopeSpeed(slopeAt(track, layout)))
      }
      riddenMs += slice
      if (recovery) {
        if (recovery.preview && recovery.confirmInMs !== undefined) {
          const confirmInMs = recovery.confirmInMs - slice
          recovery =
            confirmInMs > 0
              ? { ...recovery, confirmInMs }
              : { ...recovery, choice: recovery.preview, confirmInMs: undefined }
        }
        if (closesInMs() <= 0) closeRecovery()
      }
    }
  }

  const closesInMs = () =>
    phaseStartMs + phases[phaseIndex]!.durationMs - riddenMs - built.choiceLeadMs

  /** Keeps the chosen Upgrade, or the one being looked at, or the first one if the rider did nothing. */
  function closeRecovery() {
    if (!recovery) return
    const pick = recovery.choice ?? recovery.preview ?? recovery.offer[0]
    if (pick) ledger = pickUpgrade(ledger, pick)
    recovery = null
  }

  /** Tells the trainer, and a simulated rider, what this moment of the Challenge asks for. */
  function steerTrainer() {
    if (!race) return
    const target = targetWatts(race)
    trainer.cue?.({ targetWatts: target, planWatts: race.planWatts })
    const next: TrainerControl = onAutopilot(race)
      ? { kind: 'erg', watts: Math.round(target) }
      : { kind: 'slope', slope: slopeAt(track, layout) }
    const same =
      next.kind === 'erg'
        ? sent.kind === 'erg' && sent.watts === next.watts
        : sent.kind === 'slope' && Math.abs(sent.slope - next.slope) < slopeStep
    if (!same && engine.setChallengeControl(next)) sent = next
  }

  function step() {
    if (result) return
    const wasRiding = snapshot.status === 'riding'
    snapshot = engine.getSnapshot()
    if (wasRiding && snapshot.status === 'paused') {
      pausedAtMs = clock.nowMs() + toRealMs
      distance.breakSegment()
    }
    if (!wasRiding && snapshot.status === 'riding') {
      heardAtMs = clock.nowMs()
      // Never backwards, or samples from before the pause could land after it.
      toRealMs = Math.max(toRealMs, now() - clock.nowMs())
      if (pausedAtMs !== null) pauses.push({ startMs: pausedAtMs, endMs: clock.nowMs() + toRealMs })
      pausedAtMs = null
    }
    for (;;) {
      const phaseEndMs = phaseStartMs + phases[phaseIndex]!.durationMs
      advance(Math.min(snapshot.riddenMs, phaseEndMs) - riddenMs)
      const over =
        snapshot.status === 'completed' ||
        (snapshot.phaseIndex !== null && snapshot.phaseIndex > phaseIndex)
      if (!over) break
      leave(phaseIndex)
      if (phaseIndex === phases.length - 1) break
      phaseIndex++
      phaseStartMs = phaseEndMs
      enter(phaseIndex)
    }
    steerTrainer()
    updateFinish()
    if (snapshot.status !== 'completed' && snapshot.status !== 'forfeit') return
    unsubscribe()
    stopDistance?.()
    stopWatchingDistance()
    stopSteps()
    const lastSample = samples[samples.length - 1]
    if (lastSample) {
      const at = pausedAtMs ?? clock.nowMs() + toRealMs
      if (Math.floor(at / 1000) > Math.floor(lastSample.timestampMs / 1000))
        samples.push({
          ...lastSample,
          timestampMs: at,
          distanceOnly: true,
          distanceMeters: track.dogMeters,
        })
      else lastSample.distanceMeters = track.dogMeters
    }
    result = {
      type: built.type,
      records: ledger.records,
      repScale: built.repScale,
      minutesRidden: Math.round(creditedMinutes(built, riddenMs)),
      forfeited: snapshot.status === 'forfeit',
      trainerActiveSeconds: trainer.subscribeDistance ? riddenMs / 1000 : undefined,
      trainerDistanceMeters: distance.meters(),
      virtualDistanceMeters: track.dogMeters,
      recording: { startedAtMs, samples, pauses, moments, distanceMeters: track.dogMeters },
    }
  }

  const riding = () => snapshot.status === 'riding'

  return {
    view(): RideView {
      const phase = snapshot.phaseIndex === null ? null : phases[phaseIndex]!
      const current = snapshot.currentChallenge
      return {
        status: snapshot.status,
        connected: snapshot.connected,
        phase: phase && {
          kind: phase.kind,
          remainingMs: phaseStartMs + phase.durationMs - riddenMs,
        },
        challengeIndex,
        targetWatts: race ? targetWatts(race) : snapshot.targetWatts,
        telemetry: heard(),
        trainerSilent: riding() && silent(),
        race,
        finish: finish?.position ?? null,
        compliance: race && current ? judge(current, race) : null,
        recovery: recovery && { ...recovery, closesInMs: closesInMs() },
        lastUnscored,
        ledger,
        track,
        minutes: creditedMinutes(built, riddenMs),
        result,
      }
    },
    takeShortcut() {
      if (!race || !riding()) return
      const next = takeShortcut(race)
      if (next === race) return
      // Taking a Shortcut ends Autopilot early, so judging starts again as soon as the trainer has settled.
      if (onAutopilot(race))
        excluded[excluded.length - 1]!.endMs = riddenMs + complianceRules.settleMs
      race = next
      shortcutTakenThisRun = true
      mark('shortcut')
      track = takeLane(track)
      steerTrainer()
    },
    startAutopilot() {
      if (!race || !riding()) return
      const next = startAutopilot(race)
      if (next === race) return
      const restMs = (next.autopilot!.until - race.t) * 1000
      excluded.push({ startMs: riddenMs, endMs: riddenMs + restMs + complianceRules.settleMs })
      race = next
      steerTrainer()
    },
    /** Looks at a card; a second tap on the same card chooses it. */
    chooseUpgrade(index: number) {
      const card = recovery?.offer[index]
      if (!recovery || !card) return
      recovery =
        card === recovery.preview
          ? { ...recovery, choice: card, confirmInMs: undefined }
          : { ...recovery, preview: card, choice: null, confirmInMs: autoConfirmMs }
    },
    confirmUpgrade() {
      if (recovery?.preview)
        recovery = { ...recovery, choice: recovery.preview, confirmInMs: undefined }
    },
    /** Swaps the whole Offer for new cards, dropping whatever was being looked at. */
    redraw() {
      if (!recovery || ledger.redrawsLeft === 0) return
      ledger = { ...ledger, redrawsLeft: ledger.redrawsLeft - 1 }
      recovery = {
        offer: offerUpgrades(ledger.upgrades, random, {
          size: ledger.offerSize,
          refused: recovery.offer,
        }),
        choice: null,
      }
    },
    /** A time on the Ride's clock as the recording dates it. */
    realTimeMs: (clockMs: number) => clockMs + toRealMs,
    pause() {
      engine.pause()
      step()
    },
    resume() {
      engine.resume()
      step()
    },
    forfeit() {
      engine.forfeit()
      step()
    },
  }
}
