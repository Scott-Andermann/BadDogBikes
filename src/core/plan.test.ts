import { buildPlan, type LevelType } from './plan'

const choices: ReadonlyArray<[LevelType, readonly number[]]> = [
  ['endurance', [45, 60, 90, 120]],
  ['threshold', [30, 45, 60, 75]],
  ['vo2Max', [30, 45, 60, 75]],
]
const seeds = [0, 1, 2]

test.each(choices)(
  '%s Plans fill every offered duration with ordered phases',
  (levelType, durations) => {
    for (const durationMinutes of durations) {
      const { phases } = buildPlan({ levelType, durationMinutes, depth: 1, ftpWatts: 240, seed: 0 })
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
      const input = { levelType, durationMinutes, ftpWatts: 240, seed: 0 }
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
  ['endurance', 45],
  ['threshold', 30],
  ['vo2Max', 30],
] as const)('%s scales all phase targets with FTP', (levelType, durationMinutes) => {
  const input = { levelType, durationMinutes, depth: 4, seed: 0 }
  const low = buildPlan({ ...input, ftpWatts: 100 }).phases
  const high = buildPlan({ ...input, ftpWatts: 200 }).phases
  const support = { warmUp: 55, recovery: 50, coolDown: 45 }
  for (const [index, { kind, targetWatts }] of low.entries()) {
    if (kind === 'challenge') {
      expect(Math.abs(high[index]!.targetWatts - 2 * targetWatts)).toBeLessThanOrEqual(1)
    } else {
      expect(targetWatts).toBe(support[kind])
      expect(high[index]!.targetWatts).toBe(2 * support[kind])
    }
  }
})

test.each([1, 100])('rejects unrepresentable Endurance FTP at Depth %i', (depth) => {
  expect(() =>
    buildPlan({ levelType: 'endurance', durationMinutes: 45, depth, ftpWatts: 2, seed: 0 }),
  ).toThrow(RangeError)
})

test.each([1, 100])(
  'rejects FTP that makes Endurance support equal to Challenges at Depth %i',
  (depth) => {
    expect(() =>
      buildPlan({ levelType: 'endurance', durationMinutes: 45, depth, ftpWatts: 5, seed: 0 }),
    ).toThrow(RangeError)
  },
)

test.each([1, 100])('keeps representable low FTP in zone 2 at Depth %i', (depth) => {
  for (const seed of seeds) {
    const { phases } = buildPlan({
      levelType: 'endurance',
      durationMinutes: 45,
      depth,
      ftpWatts: 6,
      seed,
    })
    expect(phases.map(({ targetWatts }) => targetWatts)).toEqual([3, 4, 3, 4, 3, 4, 3])
  }
})

test.each([1, Number.MAX_VALUE])('rejects FTP %s with invalid whole-watt targets', (ftpWatts) => {
  expect(() =>
    buildPlan({ levelType: 'vo2Max', durationMinutes: 30, depth: 1, ftpWatts, seed: 0 }),
  ).toThrow(RangeError)
})

test('Drills mark short segments inside Endurance Challenges at steady zone 2 power', () => {
  for (const [levelType, durations] of choices) {
    for (const durationMinutes of durations) {
      const { phases, drills } = buildPlan({
        levelType,
        durationMinutes,
        depth: 100,
        ftpWatts: 100,
        seed: 0,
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
      for (const seed of seeds) {
        const plan = buildPlan({
          levelType: 'endurance',
          durationMinutes,
          depth,
          ftpWatts: 240,
          seed,
        })
        for (const phase of plan.phases) {
          if (phase.kind !== 'challenge') continue
          expect(phase.targetWatts).toBeGreaterThanOrEqual(135)
          expect(phase.targetWatts).toBeLessThanOrEqual(180)
        }
      }
    }
  }
})

const challenges = (input: Parameters<typeof buildPlan>[0]) =>
  buildPlan(input).phases.filter(({ kind }) => kind === 'challenge')

const sixtyVo2 = { levelType: 'vo2Max', durationMinutes: 60, depth: 1, ftpWatts: 200 } as const

test('a VO2 Max Ladder gets shorter and harder every Challenge', () => {
  const input = { ...sixtyVo2, seed: 1 }
  const hard = challenges(input)
  expect(buildPlan(input).shape).toBe('ladder')
  expect(hard.map((p) => Math.round(p.durationMs / 1000))).toEqual([
    378, 347, 316, 285, 255, 224, 193, 162,
  ])
  expect(hard.map((p) => p.targetWatts)).toEqual([204, 208, 212, 216, 220, 224, 228, 232])
})

test.each([
  ['endurance', [45, 60, 90, 120], 65, 71],
  ['threshold', [30, 45, 60, 75], 95, 102],
  ['vo2Max', [30, 45, 60, 75], 108, 115],
] as const)(
  "%s shapes keep today's Challenge time and average power",
  (levelType, durations, start, cap) => {
    for (const durationMinutes of durations) {
      for (const depth of [1, 4, 7, 8])
        for (const ftpWatts of [240, 400, 574]) {
          for (const seed of seeds) {
            const { phases } = buildPlan({ levelType, durationMinutes, depth, ftpWatts, seed })
            expect(phases.reduce((sum, p) => sum + p.durationMs, 0)).toBe(durationMinutes * 60_000)
            const hard = phases.filter(({ kind }) => kind === 'challenge')
            const average =
              hard.reduce((sum, p) => sum + p.durationMs * p.targetWatts, 0) /
              hard.reduce((sum, p) => sum + p.durationMs, 0)
            const flat = Math.round((ftpWatts * Math.min(start + depth - 1, cap)) / 100)
            expect(Math.abs(average - flat)).toBeLessThanOrEqual(1)
          }
        }
    }
  },
)

test('takes turns between shapes', () => {
  expect(seeds.map((seed) => buildPlan({ ...sixtyVo2, seed }).shape)).toEqual([
    'pyramid',
    'ladder',
    'mixed',
  ])
  expect(['pyramid', 'ladder', 'mixed']).toContain(
    buildPlan({ ...sixtyVo2, seed: Number.MAX_SAFE_INTEGER }).shape,
  )
})

test('a two-Challenge Ride alternates Ladder and Mixed, which differ', () => {
  const input = { levelType: 'threshold', durationMinutes: 30, depth: 1, ftpWatts: 200 } as const
  expect([0, 1].map((seed) => buildPlan({ ...input, seed }).shape)).toEqual(['ladder', 'mixed'])
  expect(challenges({ ...input, seed: 1 }).map((p) => p.targetWatts)).not.toEqual(
    challenges({ ...input, seed: 0 }).map((p) => p.targetWatts),
  )
})

test('a Pyramid peaks in the middle', () => {
  const watts = challenges({ ...sixtyVo2, seed: 0 }).map((p) => p.targetWatts)
  expect(watts.slice(0, 4)).toEqual([...watts.slice(0, 4)].sort((a, b) => a - b))
  expect(new Set(watts.slice(0, 4)).size).toBe(4)
  expect(watts.slice(4)).toEqual(watts.slice(0, 4).reverse())
})
