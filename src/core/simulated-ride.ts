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

  const ride = startRide(plan, trainer, clock)
  const bossPhaseIndex = plan.phases.map(({ kind }) => kind).lastIndexOf('challenge')
  let ledger = createRunLedger()
  let telemetry: TrainerTelemetry | null = null
  let cleanedUp = false

  const unsubscribeTelemetry = trainer.subscribeTelemetry((sample) => {
    telemetry = sample
  })
  const unsubscribeConnection = trainer.subscribeConnectionState((state) => {
    if (state !== 'connected') telemetry = null
  })

  function cleanup() {
    if (cleanedUp) return
    cleanedUp = true
    unsubscribeTelemetry()
    unsubscribeConnection()
    telemetry = null
    void trainer.disconnect()
  }

  function getSnapshot() {
    const { challenges, ...state } = ride.getSnapshot()
    for (const challenge of challenges.slice(ledger.challenges.length)) {
      if (!challenge.completed) break
      ledger = reduceRunLedger(ledger, {
        type: 'challenge-result',
        challengeId: String(challenge.phaseIndex),
        compliance: judgeCompliance(challenge),
        isBoss: challenge.phaseIndex === bossPhaseIndex,
      })
    }

    const terminal = state.status === 'completed' || state.status === 'forfeit'
    if (terminal) cleanup()
    const phase = state.phaseIndex === null ? undefined : plan.phases[state.phaseIndex]
    return {
      ...state,
      connected: !terminal && state.connected,
      phase: phase?.kind ?? null,
      phaseRemainingMs: phase ? phase.durationMs - state.phaseRiddenMs : null,
      telemetry,
      challenges: ledger.challenges,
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

  function forfeit() {
    ride.forfeit()
    cleanup()
  }

  return {
    getSnapshot,
    pause: ride.pause,
    resume: ride.resume,
    forfeit,
    dispose: forfeit,
  }
}
