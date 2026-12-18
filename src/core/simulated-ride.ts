import { judgeCompliance } from './compliance'
import { buildPlan } from './plan'
import type { PlanInput } from './plan'
import { startRide } from './ride-engine'
import { createRunLedger, reduceRunLedger } from './run-ledger'
import type { RewardGrade } from './run-ledger'
import type { TrainerClock, TrainerTelemetry } from './trainer-link'
import { createSimulatedTrainer } from './trainer-simulator'
import type { SimulatedTrainerProfile } from './trainer-simulator'

export async function startSimulatedRide(
  input: PlanInput,
  clock: TrainerClock,
  profile: SimulatedTrainerProfile = 'perfect',
) {
  const plan = buildPlan(input)
  const trainer = createSimulatedTrainer(clock, profile)
  const [device] = await trainer.scan()
  if (!device) throw new Error('Simulated Trainer is unavailable')
  await trainer.connect(device.id)

  const bossPhaseIndex = plan.phases.map(({ kind }) => kind).lastIndexOf('challenge')
  const startingLedger = createRunLedger()
  let ledger = startingLedger
  let telemetry: TrainerTelemetry | null = null
  const samples: TrainerTelemetry[] = []
  const startedAtMs = Date.now()

  const unsubscribeTelemetry = trainer.subscribeTelemetry((sample) => {
    telemetry = sample
    samples.push(sample)
  })
  const unsubscribeConnection = trainer.subscribeConnectionState((state) => {
    if (state !== 'connected') telemetry = null
  })

  function cleanup() {
    unsubscribeTelemetry()
    unsubscribeConnection()
    telemetry = null
    void trainer.disconnect()
  }

  const ride = startRide(plan, trainer, clock, cleanup)

  function getSnapshot() {
    const { challenges, ...state } = ride.getSnapshot()
    for (const challenge of challenges.slice(ledger.challenges.length)) {
      if (!challenge.completed) break
      ledger = reduceRunLedger(ledger, {
        type: 'challenge-result',
        challengeId: String(challenge.phaseIndex),
        compliance: judgeCompliance(challenge),
        surge: challenge.surgeCompletedWithEffort ? 'completed-with-effort' : undefined,
        isBoss: challenge.phaseIndex === bossPhaseIndex,
      })
    }

    const ending = state.status
    const terminal = ending === 'completed' || ending === 'forfeit'
    const phase = state.phaseIndex === null ? undefined : plan.phases[state.phaseIndex]
    return {
      ...state,
      connected: !terminal && state.connected,
      phase: phase?.kind ?? null,
      phaseRemainingMs: phase ? phase.durationMs - state.phaseRiddenMs : null,
      telemetry,
      startedAtMs,
      samples: terminal ? [...samples] : [],
      challenges: ledger.challenges,
      outcome: terminal
        ? {
            ending,
            depth: input.depth,
            bossChallengeId: String(bossPhaseIndex),
            startingBones: startingLedger.bones,
            ledger,
          }
        : null,
      summary: terminal
        ? {
            passes: ledger.challenges.filter(({ compliance }) => compliance.outcome === 'pass')
              .length,
            streak: ledger.streak,
            grades: ledger.challenges.map(
              ({ reward }): RewardGrade | null => reward?.grade ?? null,
            ),
            bones: ledger.bones,
          }
        : null,
    }
  }

  return {
    getSnapshot,
    surge: ride.surge,
    pause: ride.pause,
    resume: ride.resume,
    forfeit: ride.forfeit,
    dispose: ride.forfeit,
  }
}
