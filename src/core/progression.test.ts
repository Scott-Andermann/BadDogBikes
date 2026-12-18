import { availableDepths, createProgression, reduceProgression } from './progression'
import { createRunLedger, reduceRunLedger } from './run-ledger'
import type { ComplianceResult } from './compliance'

function bossResult(compliance: ComplianceResult = { outcome: 'pass', compliance: 1 }) {
  return reduceRunLedger(createRunLedger(), {
    type: 'challenge-result',
    challengeId: 'final',
    isBoss: true,
    compliance,
  })
}

const ride = {
  rideId: 'first',
  regionId: 'region-a',
  depth: 1,
  ending: 'completed',
  bossChallengeId: 'final',
  startingBones: 0,
  ledger: bossResult(),
} as const

test('records a completed Boss Pass and unlocks the next Depth only in its Region', () => {
  const before = createProgression()
  const after = reduceProgression(before, ride)
  expect(availableDepths(before, ride.regionId)).toEqual([1])
  expect(availableDepths(after, ride.regionId)).toEqual([1, 2])
  expect(availableDepths(after, 'region-b')).toEqual([1])
  expect(after.bones).toBe(16)
  expect(after.rideHistory).toEqual([
    expect.objectContaining({
      rideId: ride.rideId,
      bonesDelta: 16,
      unlockedDepth: 2,
      challenges: ride.ledger.challenges,
    }),
  ])
  expect(before.rideHistory).toEqual([])
})

test('applies one outcome per Ride and requires a Pass at the deepest available Depth', () => {
  const first = reduceProgression(createProgression(), ride)
  expect(reduceProgression(first, { ...ride, depth: 2 })).toBe(first)
  expect(reduceProgression(first, { ...ride, rideId: 'locked', depth: 3 })).toBe(first)

  const replay = reduceProgression(first, { ...ride, rideId: 'replay' })
  expect(availableDepths(replay, ride.regionId)).toEqual([1, 2])
  expect(replay.bones).toBe(32)

  const deeper = reduceProgression(replay, { ...ride, rideId: 'deeper', depth: 2 })
  expect(availableDepths(deeper, ride.regionId)).toEqual([1, 2, 3])
})

test('records a Boss loss and leaves the Depth available for a retry', () => {
  const ledger = bossResult({ outcome: 'loss', compliance: 0.8 })
  const loss = reduceProgression(createProgression(), { ...ride, ledger })
  expect(availableDepths(loss, ride.regionId)).toEqual([1])
  expect(loss.bones).toBe(2)
  expect(loss.rideHistory[0]).toMatchObject({ unlockedDepth: null, challenges: ledger.challenges })
  const retry = reduceProgression(loss, { ...ride, rideId: 'retry' })
  expect(availableDepths(retry, ride.regionId)).toEqual([1, 2])
})

test('keeps the net Bones after Shop spending on a Forfeit even if the Boss passed', () => {
  const startingBones = 20
  let ledger = createRunLedger(startingBones)
  ledger = reduceRunLedger(ledger, {
    type: 'open-recovery',
    recoveryId: 'shop',
    offers: [
      {
        id: 'offer',
        eligible: true,
        risk: false,
        kind: 'shop',
        priceTier: 'standard',
        upgradeId: 'upgrade',
      },
    ],
  })
  ledger = reduceRunLedger(ledger, {
    type: 'pick-recovery',
    recoveryId: 'shop',
    offerId: 'offer',
  })
  ledger = reduceRunLedger(ledger, {
    type: 'challenge-result',
    challengeId: ride.bossChallengeId,
    isBoss: true,
    compliance: { outcome: 'pass', compliance: 1 },
  })

  const after = reduceProgression(createProgression(startingBones), {
    ...ride,
    ending: 'forfeit',
    startingBones,
    ledger,
  })
  expect(availableDepths(after, ride.regionId)).toEqual([1])
  expect(after.bones).toBe(28)
  expect(after.rideHistory[0]).toMatchObject({
    ending: 'forfeit',
    bonesDelta: 8,
    unlockedDepth: null,
  })
})

test('requires a Ledger Pass for the designated Boss Challenge', () => {
  const after = reduceProgression(createProgression(), { ...ride, bossChallengeId: 'missing' })
  expect(availableDepths(after, ride.regionId)).toEqual([1])
})
