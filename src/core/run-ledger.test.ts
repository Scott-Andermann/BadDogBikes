import { createRunLedger, reduceRunLedger } from './run-ledger'
import type { ChallengeResult } from './run-ledger'

function score(state: ReturnType<typeof createRunLedger>, input: Partial<ChallengeResult> = {}) {
  return reduceRunLedger(state, {
    type: 'challenge-result',
    challengeId: String(state.challenges.length),
    compliance: { outcome: 'pass', compliance: 1 },
    ...input,
  })
}

test('awards the highest grade for each Pass and resets the streak on loss', () => {
  let state = createRunLedger(5)
  for (let challenge = 0; challenge < 5; challenge++) {
    state = score(state)
  }
  expect(state.streak).toBe(5)
  expect(state.challenges.map((challenge) => challenge.reward?.grade)).toEqual([
    'cyan',
    'cyan',
    'magenta',
    'magenta',
    'gold',
  ])
  expect(score(state).challenges[5]?.reward?.grade).toBe('gold')
  state = score(state, {
    isBoss: true,
    surge: 'completed-with-effort',
    compliance: { outcome: 'loss', compliance: 0.8 },
  })
  expect(state.streak).toBe(0)
  expect(state.challenges[5]).toMatchObject({ surgeWin: false, reward: { grade: 'grey' } })
  expect(state.bones).toBe(59)
  expect(
    score(state, { isBoss: true, surge: 'completed-with-effort' }).challenges[6],
  ).toMatchObject({
    surgeWin: true,
    reward: { grade: 'gold' },
  })
})

test('requires a Pass and completed demonstrated effort for a Surge win', () => {
  const activated = score(createRunLedger(), { surge: 'activated' })
  expect(activated.challenges[0]).toMatchObject({ surgeWin: false, reward: { grade: 'cyan' } })
  const completed = score(activated, { surge: 'completed-with-effort' })
  expect(completed.challenges[1]).toMatchObject({ surgeWin: true, reward: { grade: 'magenta' } })
  const unscored = score(completed, {
    surge: 'completed-with-effort',
    isBoss: true,
    compliance: { outcome: 'unscored', compliance: null },
  })
  expect(unscored.challenges[2]).toMatchObject({ surgeWin: false, reward: null })
  expect(unscored.bones).toBe(completed.bones)
  expect(unscored.streak).toBe(0)
  expect(score(unscored, { challengeId: '2' })).toBe(unscored)
})

test('timeout picks the most popular eligible free safe offer, breaking ties by offer order', () => {
  const offers = [
    { id: 'risk', kind: 'choice', risk: true, eligible: true },
    { id: 'locked', kind: 'choice', risk: false, eligible: false },
    {
      id: 'shop',
      kind: 'shop',
      risk: false,
      eligible: true,
      upgradeId: 'shop-upgrade',
      priceTier: 'standard',
    },
    { id: 'less-picked', kind: 'choice', risk: false, eligible: true },
    { id: 'first', kind: 'choice', risk: false, eligible: true, upgradeId: 'first-upgrade' },
    { id: 'second', kind: 'choice', risk: false, eligible: true, upgradeId: 'second-upgrade' },
  ] as const
  const counts = new Map([
    ['absent', 30],
    ['risk', 25],
    ['locked', 20],
    ['shop', 15],
    ['less-picked', 1],
    ['first', 5],
    ['second', 5],
  ])
  const initial = createRunLedger(30, counts)
  const opened = reduceRunLedger(initial, { type: 'open-recovery', recoveryId: 'a', offers })
  const timedOut = reduceRunLedger(opened, { type: 'recovery-timeout', recoveryId: 'a' })
  expect(timedOut).toMatchObject({ bones: 30, upgrades: ['first-upgrade'], recovery: null })
  expect(timedOut.pickCounts.get('first')).toBe(5)

  const unsafeOnly = reduceRunLedger(timedOut, {
    type: 'open-recovery',
    recoveryId: 'b',
    offers: offers.slice(0, 3),
  })
  expect(reduceRunLedger(unsafeOnly, { type: 'recovery-timeout', recoveryId: 'b' })).toMatchObject({
    bones: 30,
    upgrades: ['first-upgrade'],
    recovery: null,
  })
})

test('Shop spending requires an explicit current offer, sufficient Bones and an unheld Upgrade', () => {
  const offers = [
    {
      id: 'premium',
      kind: 'shop',
      eligible: true,
      risk: false,
      upgradeId: 'premium',
      priceTier: 'premium',
    },
    {
      id: 'standard',
      kind: 'shop',
      eligible: true,
      risk: true,
      upgradeId: 'standard',
      priceTier: 'standard',
    },
  ] as const
  const earned = score(score(createRunLedger()))
  const open = { type: 'open-recovery', recoveryId: 'shop', offers } as const
  const buy = { type: 'pick-recovery', recoveryId: 'shop', offerId: 'standard' } as const
  const opened = reduceRunLedger(earned, open)
  expect(reduceRunLedger(opened, { ...buy, recoveryId: 'old' })).toBe(opened)
  expect(reduceRunLedger(opened, { ...buy, offerId: 'absent' })).toBe(opened)
  expect(reduceRunLedger(opened, { ...buy, offerId: 'premium' })).toBe(opened)
  const bought = reduceRunLedger(opened, buy)
  expect(bought).toMatchObject({ bones: 4, upgrades: ['standard'], recovery: null })
  expect(bought.pickCounts.get('standard')).toBe(1)
  expect(reduceRunLedger(bought, buy)).toBe(bought)
  expect(reduceRunLedger(bought, open)).toBe(bought)

  const funded = score(score(bought))
  const reopened = reduceRunLedger(funded, { ...open, recoveryId: 'next-shop' })
  expect(reduceRunLedger(reopened, { ...buy, recoveryId: 'next-shop' })).toBe(reopened)
})

test('a Boss Pass earns Gold without a Surge or prior Streak', () => {
  const state = score(createRunLedger(), { isBoss: true })
  expect(state.challenges[0]).toMatchObject({ surgeWin: false, reward: { grade: 'gold' } })
})
