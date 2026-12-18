import { buildPlan, type LevelType } from './plan'

const choices: ReadonlyArray<[LevelType, readonly number[]]> = [
  ['endurance', [45, 60, 90, 120]],
  ['threshold', [30, 45, 60, 75]],
  ['vo2Max', [30, 45, 60, 75]],
]

test.each(choices)(
  '%s Plans fill every offered duration with ordered phases',
  (levelType, durations) => {
    for (const durationMinutes of durations) {
      const { phases } = buildPlan({ levelType, durationMinutes, depth: 1, ftpWatts: 240 })
      expect(phases.map(({ kind }) => kind)).toEqual([
        'warmUp',
        ...Array.from({ length: (phases.length - 3) / 2 }, () => ['challenge', 'recovery']).flat(),
        'challenge',
        'coolDown',
      ])
      expect(phases.filter(({ kind }) => kind === 'challenge').length).toBeGreaterThan(1)
      expect(phases.reduce((sum, phase) => sum + phase.durationMs, 0)).toBe(
        durationMinutes * 60_000,
      )
      for (const phase of phases) {
        expect(phase.durationMs).toBeGreaterThan(phase.kind === 'recovery' ? 30_000 : 0)
        expect(Number.isInteger(phase.durationMs)).toBe(true)
        expect(Number.isInteger(phase.targetWatts)).toBe(true)
      }
    }
  },
)

test.each(choices)(
  '%s increases Challenge power with Depth while preserving phase times',
  (levelType, durations) => {
    for (const durationMinutes of durations) {
      const input = { levelType, durationMinutes, ftpWatts: 240 }
      const baseline = buildPlan({ ...input, depth: 1 }).phases
      let previous = baseline
      for (const depth of [2, 3, 4, 5, 6, 7, 8, 100]) {
        const current = buildPlan({ ...input, depth }).phases
        expect(current.map(({ kind, durationMs }) => [kind, durationMs])).toEqual(
          baseline.map(({ kind, durationMs }) => [kind, durationMs]),
        )
        for (const [index, phase] of current.entries()) {
          const prior = previous[index]!
          if (phase.kind === 'challenge') {
            expect(phase.targetWatts).toBeGreaterThanOrEqual(prior.targetWatts)
            if (depth === 2) expect(phase.targetWatts).toBeGreaterThan(prior.targetWatts)
            if (depth === 100) expect(phase.targetWatts).toBe(prior.targetWatts)
          } else {
            expect(phase.targetWatts).toBe(prior.targetWatts)
          }
        }
        previous = current
      }
    }
  },
)

test.each([
  ['endurance', 45, 68, 136],
  ['threshold', 30, 98, 196],
  ['vo2Max', 30, 111, 222],
] as const)('%s scales all phase targets with FTP', (levelType, durationMinutes, lower, higher) => {
  const input = { levelType, durationMinutes, depth: 4 }
  for (const [ftpWatts, targets] of [
    [100, { warmUp: 55, challenge: lower, recovery: 50, coolDown: 45 }],
    [200, { warmUp: 110, challenge: higher, recovery: 100, coolDown: 90 }],
  ] as const) {
    for (const { kind, targetWatts } of buildPlan({ ...input, ftpWatts }).phases) {
      expect(targetWatts).toBe(targets[kind])
    }
  }
})

test.each([1, 100])('rejects unrepresentable Endurance FTP at Depth %i', (depth) => {
  expect(() =>
    buildPlan({ levelType: 'endurance', durationMinutes: 45, depth, ftpWatts: 2 }),
  ).toThrow(RangeError)
})

test.each([1, 100])(
  'rejects FTP that makes Endurance support equal to Challenges at Depth %i',
  (depth) => {
    expect(() =>
      buildPlan({ levelType: 'endurance', durationMinutes: 45, depth, ftpWatts: 5 }),
    ).toThrow(RangeError)
  },
)

test.each([1, 100])('keeps representable low FTP in zone 2 at Depth %i', (depth) => {
  const { phases } = buildPlan({ levelType: 'endurance', durationMinutes: 45, depth, ftpWatts: 6 })
  expect(phases.map(({ targetWatts }) => targetWatts)).toEqual([3, 4, 3, 4, 3, 4, 3])
})

test.each([1, Number.MAX_VALUE])('rejects FTP %s with invalid whole-watt targets', (ftpWatts) => {
  expect(() => buildPlan({ levelType: 'vo2Max', durationMinutes: 30, depth: 1, ftpWatts })).toThrow(
    RangeError,
  )
})

test('Drills mark short segments inside Endurance Challenges at steady zone 2 power', () => {
  for (const [levelType, durations] of choices) {
    for (const durationMinutes of durations) {
      const { phases, drills } = buildPlan({
        levelType,
        durationMinutes,
        depth: 100,
        ftpWatts: 100,
      })
      if (levelType !== 'endurance') {
        expect(drills).toEqual([])
        continue
      }
      expect(drills.length).toBeGreaterThan(0)
      for (const drill of drills) {
        const phase = phases[drill.phaseIndex]!
        expect(phase.kind).toBe('challenge')
        expect(drill.offsetMs).toBeGreaterThan(0)
        expect(drill.durationMs).toBeGreaterThan(0)
        expect(drill.offsetMs + drill.durationMs).toBeLessThan(phase.durationMs)
        expect(phase.targetWatts).toBeGreaterThanOrEqual(56)
        expect(phase.targetWatts).toBeLessThanOrEqual(75)
      }
    }
  }
})

test('every Endurance Challenge stays in zone 2, including those without Drills', () => {
  for (const durationMinutes of [45, 60, 90, 120]) {
    for (const depth of [1, 2, 3, 4, 5, 6, 7, 8, 100]) {
      const plan = buildPlan({ levelType: 'endurance', durationMinutes, depth, ftpWatts: 240 })
      for (const phase of plan.phases) {
        if (phase.kind !== 'challenge') continue
        expect(phase.targetWatts).toBeGreaterThanOrEqual(135)
        expect(phase.targetWatts).toBeLessThanOrEqual(180)
      }
    }
  }
})
