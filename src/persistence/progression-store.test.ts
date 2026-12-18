import { createRunLedger, reduceRunLedger } from '../core/run-ledger'
import { createProgressionStore } from './progression-store'

function memoryRecord() {
  let record: string | null = null
  return {
    read: jest.fn(async () => record),
    replace: jest.fn(async (value: string) => {
      record = value
    }),
  }
}

function outcome(rideId: string, ending: 'completed' | 'forfeit' = 'completed') {
  let ledger = reduceRunLedger(createRunLedger(), {
    type: 'challenge-result',
    challengeId: 'boss',
    compliance: { outcome: 'pass', compliance: 1 },
    isBoss: true,
  })
  ledger = reduceRunLedger(ledger, {
    type: 'open-recovery',
    recoveryId: 'recovery',
    offers: [{ id: 'boost', kind: 'choice', eligible: true, risk: false }],
  })
  ledger = reduceRunLedger(ledger, {
    type: 'pick-recovery',
    recoveryId: 'recovery',
    offerId: 'boost',
  })
  return {
    rideId,
    regionId: 'threshold',
    depth: 1,
    ending,
    bossChallengeId: 'boss',
    startingBones: 0,
    ledger,
  }
}

it('restores the saved ride, Bones, Region depth, and pick counts in a fresh store', async () => {
  const record = memoryRecord()
  const ride = outcome('first')
  await createProgressionStore(record).applyOutcome(ride)

  await expect(createProgressionStore(record).load()).resolves.toEqual({
    bones: 16,
    deepestByRegion: new Map([['threshold', 2]]),
    rideHistory: [
      {
        rideId: 'first',
        regionId: 'threshold',
        depth: 1,
        ending: 'completed',
        bonesDelta: 16,
        unlockedDepth: 2,
        challenges: ride.ledger.challenges,
      },
    ],
    pickCounts: new Map([['boost', 1]]),
  })
})

it('serializes overlapping rides and counts each accepted ride once', async () => {
  const record = memoryRecord()
  const store = createProgressionStore(record)
  const first = outcome('first')
  const second = outcome('second', 'forfeit')
  await Promise.all([
    store.applyOutcome(first),
    store.applyOutcome(second),
    store.applyOutcome(first),
  ])

  const saved = await createProgressionStore(record).load()
  expect(saved.bones).toBe(32)
  expect(saved.deepestByRegion).toEqual(new Map([['threshold', 2]]))
  expect(saved.rideHistory.map(({ rideId, unlockedDepth }) => [rideId, unlockedDepth])).toEqual([
    ['first', 2],
    ['second', null],
  ])
  expect(saved.pickCounts).toEqual(new Map([['boost', 2]]))
  expect(record.replace).toHaveBeenCalledTimes(2)
})

it('keeps the prior state after a failed atomic write and lets the same ride retry', async () => {
  const record = memoryRecord()
  const store = createProgressionStore(record)
  const prior = await store.applyOutcome(outcome('first'))
  const ride = outcome('second', 'forfeit')
  record.replace.mockRejectedValueOnce(new Error('disk unavailable'))

  const failed = expect(store.applyOutcome(ride)).rejects.toThrow('disk unavailable')
  const loaded = expect(store.load()).resolves.toEqual(prior)
  await Promise.all([failed, loaded])
  await expect(store.applyOutcome(ride)).resolves.toMatchObject({
    bones: 32,
    pickCounts: new Map([['boost', 2]]),
  })
})

it.each([
  [
    'unknown version',
    '{"version":2,"bones":0,"deepestByRegion":[],"pickCounts":[],"rideHistory":[]}',
  ],
  ['malformed JSON', '{'],
  [
    'invalid nested history',
    '{"version":1,"bones":0,"deepestByRegion":[],"pickCounts":[],"rideHistory":[{"rideId":"bad"}]}',
  ],
])('preserves an unreadable record with %s and can retry after recovery', async (_reason, raw) => {
  const record = memoryRecord()
  await record.replace(raw)
  record.replace.mockClear()
  const store = createProgressionStore(record)
  const ride = outcome('first')

  await expect(store.load()).rejects.toThrow()
  await expect(store.applyOutcome(ride)).rejects.toThrow()
  expect(record.replace).not.toHaveBeenCalled()
  expect(await record.read()).toBe(raw)

  await record.replace(
    '{"version":1,"bones":0,"deepestByRegion":[],"pickCounts":[],"rideHistory":[]}',
  )
  await expect(store.applyOutcome(ride)).resolves.toMatchObject({ bones: 16 })
})
