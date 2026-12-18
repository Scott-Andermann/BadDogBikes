import type { Plan } from './plan'
import type { TrainerClock, TrainerLink, TrainerTelemetry } from './trainer-link'

type ChallengeSample = Pick<TrainerTelemetry, 'timestampMs' | 'powerWatts' | 'cadenceRpm'> & {
  readonly targetWatts: number
}

interface ChallengeSegment {
  startMs: number
  endMs: number
  includesEnd: boolean
  riddenStartMs: number
  targetWatts: number
  samples: ChallengeSample[]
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

export function startRide(
  plan: Plan,
  trainer: TrainerLink,
  clock: TrainerClock,
  onFinish?: () => void,
) {
  const phases = plan.phases
  const firstPhase = phases[0]
  if (!firstPhase) throw new RangeError('A Ride requires a Plan with phases')
  let phase = firstPhase

  let status: RideSnapshot['status'] = 'riding'
  let phaseIndex = 0
  let phaseStartMs = 0
  let riddenMs = 0
  let lastMs = clock.nowMs()
  let dispatching = false
  let samples: ChallengeSample[] = []
  const challenges: ChallengeWindow[] = []
  let terminalConnected: boolean | undefined
  let cancelTimer: (() => void) | undefined

  const challengeSegments: ChallengeSegment[] = []
  let activeSegment: ChallengeSegment | undefined

  function startSegment(nowMs: number) {
    if (phase.kind !== 'challenge') return
    activeSegment = {
      startMs: nowMs,
      endMs: nowMs + phaseStartMs + phase.durationMs - riddenMs,
      includesEnd: false,
      riddenStartMs: riddenMs,
      targetWatts: phase.targetWatts,
      samples,
    }
    challengeSegments.push(activeSegment)
  }

  function endSegment(nowMs: number, includesEnd = false) {
    if (!activeSegment) return
    activeSegment.includesEnd = includesEnd && nowMs < activeSegment.endMs
    activeSegment.endMs = Math.min(activeSegment.endMs, nowMs)
    activeSegment = undefined
  }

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
    endSegment(lastMs)
    // Setting the outcome closes delivery before any cleanup can invoke a queued listener.
    status = outcome
    terminalConnected = trainer.getConnectionState() === 'connected'
    cancelTimer?.()
    unsubscribeTelemetry()
    unsubscribeConnection()
    onFinish?.()
  }

  function schedule() {
    cancelTimer?.()
    const remainingMs = phaseStartMs + phase.durationMs - riddenMs
    cancelTimer = clock.every(remainingMs, sync)
  }

  function sync() {
    if (dispatching || status !== 'riding') return
    const nowMs = clock.nowMs()
    const phaseEndMs = phaseStartMs + phase.durationMs
    riddenMs = Math.min(phaseEndMs, riddenMs + nowMs - lastMs)
    lastMs = nowMs
    if (riddenMs < phaseEndMs) return

    endSegment(nowMs)
    closeChallenge(true)
    const nextPhase = phases[phaseIndex + 1]
    if (!nextPhase) {
      finish('completed')
      return
    }
    phaseIndex++
    phaseStartMs = phaseEndMs
    phase = nextPhase
    dispatchTarget()
    if (status !== 'riding') return
    startSegment(lastMs)
    schedule()
  }

  function pause() {
    sync()
    if (status !== 'riding') return
    endSegment(lastMs, true)
    status = 'paused'
    cancelTimer?.()
  }

  function dispatchTarget() {
    dispatching = true
    try {
      trainer.setTargetWatts(phase.targetWatts)
    } finally {
      lastMs = clock.nowMs()
      dispatching = false
    }
  }

  const unsubscribeConnection = trainer.subscribeConnectionState((state) => {
    if (state !== 'connected') pause()
  })
  dispatchTarget()
  if (status === 'riding' && trainer.getConnectionState() === 'connected') {
    startSegment(lastMs)
    schedule()
  } else status = 'paused'

  const unsubscribeTelemetry = trainer.subscribeTelemetry(
    ({ timestampMs, powerWatts, cadenceRpm }) => {
      if (status === 'completed' || status === 'forfeit') return

      // Starts (including resume) and phase ends are exclusive. A pause or disconnect
      // includes its endpoint so captures there count regardless of delivery order.
      const segment = challengeSegments.find(
        ({ startMs, endMs, includesEnd }) =>
          startMs < timestampMs && (timestampMs < endMs || (includesEnd && timestampMs === endMs)),
      )
      // Admit the current delivery before syncing, since sync can complete the Ride.
      if (segment && timestampMs <= clock.nowMs()) {
        segment.samples.push({
          timestampMs: segment.riddenStartMs + timestampMs - segment.startMs,
          powerWatts,
          cadenceRpm,
          targetWatts: segment.targetWatts,
        })
      }
      sync()
    },
  )

  return {
    getSnapshot(): RideSnapshot {
      sync()
      const active = status === 'riding' || status === 'paused'
      return {
        status,
        connected: terminalConnected ?? trainer.getConnectionState() === 'connected',
        riddenMs,
        phaseIndex: active ? phaseIndex : null,
        phaseRiddenMs: riddenMs - phaseStartMs,
        targetWatts: active ? phase.targetWatts : null,
        challenges: challenges.map((challenge) => ({
          ...challenge,
          samples: [...challenge.samples].sort((a, b) => a.timestampMs - b.timestampMs),
        })),
      }
    },
    pause,
    resume() {
      if (status !== 'paused' || trainer.getConnectionState() !== 'connected') return
      lastMs = clock.nowMs()
      status = 'riding'
      startSegment(lastMs)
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
