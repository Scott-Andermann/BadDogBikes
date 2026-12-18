import type { Plan } from './plan'
import type { TrainerClock, TrainerLink, TrainerTelemetry } from './trainer-link'

type ChallengeSample = Pick<TrainerTelemetry, 'timestampMs' | 'powerWatts' | 'cadenceRpm'> & {
  readonly targetWatts: number
}

export interface ChallengeWindow {
  readonly phaseIndex: number
  readonly challengeStartMs: number
  readonly riddenMs: number
  readonly completed: boolean
  readonly samples: readonly ChallengeSample[]
  readonly targetChangeTimesMs: readonly number[]
}

export interface RideSnapshot {
  readonly status: 'riding' | 'paused' | 'completed' | 'forfeit'
  readonly connected: boolean
  readonly riddenMs: number
  readonly phaseIndex: number | null
  readonly phaseRiddenMs: number
  readonly targetWatts: number | null
  readonly challenges: readonly ChallengeWindow[]
}

export function startRide(plan: Plan, trainer: TrainerLink, clock: TrainerClock) {
  const phases = plan.phases
  const firstPhase = phases[0]
  if (!firstPhase) throw new RangeError('A Ride requires a Plan with phases')
  let phase = firstPhase

  let status: RideSnapshot['status'] = 'riding'
  let phaseIndex = 0
  let phaseStartMs = 0
  let riddenMs = 0
  let lastMs = clock.nowMs()
  let samples: ChallengeSample[] = []
  const challenges: ChallengeWindow[] = []
  let cancelTimer: (() => void) | undefined

  function closeChallenge(completed: boolean) {
    if (phase.kind !== 'challenge') return
    challenges.push({
      phaseIndex,
      challengeStartMs: phaseStartMs,
      riddenMs: riddenMs - phaseStartMs,
      completed,
      samples,
      targetChangeTimesMs: [],
    })
    samples = []
  }

  function finish(outcome: 'completed' | 'forfeit') {
    status = outcome
    cancelTimer?.()
    unsubscribeTelemetry()
    unsubscribeConnection()
  }

  function schedule() {
    cancelTimer?.()
    const remainingMs = phaseStartMs + phase.durationMs - riddenMs
    cancelTimer = clock.every(remainingMs, sync)
  }

  function sync() {
    if (status !== 'riding') return
    const nowMs = clock.nowMs()
    const nextRiddenMs = riddenMs + nowMs - lastMs
    lastMs = nowMs
    let phaseEndMs = phaseStartMs + phase.durationMs
    let changed = false
    while (nextRiddenMs >= phaseEndMs) {
      riddenMs = phaseEndMs
      closeChallenge(true)
      phaseIndex++
      phaseStartMs = phaseEndMs
      const nextPhase = phases[phaseIndex]
      if (!nextPhase) {
        finish('completed')
        return
      }
      phase = nextPhase
      changed = true
      trainer.setTargetWatts(phase.targetWatts)
      phaseEndMs += phase.durationMs
    }
    riddenMs = nextRiddenMs
    if (changed) schedule()
  }

  function pause() {
    sync()
    if (status !== 'riding') return
    status = 'paused'
    cancelTimer?.()
  }

  trainer.setTargetWatts(phase.targetWatts)
  if (trainer.getConnectionState() === 'connected') schedule()
  else status = 'paused'

  const unsubscribeConnection = trainer.subscribeConnectionState((state) => {
    if (state !== 'connected') pause()
  })
  const unsubscribeTelemetry = trainer.subscribeTelemetry(({ powerWatts, cadenceRpm }) => {
    const previousPhaseIndex = phaseIndex
    sync()
    // Telemetry delivered at a phase transition may still reflect the previous target.
    if (status !== 'riding' || phaseIndex !== previousPhaseIndex) return
    if (phase.kind !== 'challenge') return
    // Use Ride time so pauses do not count toward Judge settle windows.
    samples.push({ timestampMs: riddenMs, powerWatts, cadenceRpm, targetWatts: phase.targetWatts })
  })

  return {
    getSnapshot(): RideSnapshot {
      sync()
      const active = status === 'riding' || status === 'paused'
      return {
        status,
        connected: trainer.getConnectionState() === 'connected',
        riddenMs,
        phaseIndex: active ? phaseIndex : null,
        phaseRiddenMs: riddenMs - phaseStartMs,
        targetWatts: active ? phase.targetWatts : null,
        challenges: challenges.slice(),
      }
    },
    pause,
    resume() {
      if (status !== 'paused' || trainer.getConnectionState() !== 'connected') return
      lastMs = clock.nowMs()
      status = 'riding'
      schedule()
    },
    forfeit() {
      sync()
      if (status !== 'riding' && status !== 'paused') return
      closeChallenge(false)
      finish('forfeit')
    },
  }
}
