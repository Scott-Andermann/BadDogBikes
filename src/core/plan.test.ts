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

test.each(choices)('%s scales all phase targets with FTP', (levelType, [durationMinutes]) => {
  const input = { levelType, durationMinutes: durationMinutes!, depth: 4 }
  const lower = buildPlan({ ...input, ftpWatts: 100 }).phases
  const higher = buildPlan({ ...input, ftpWatts: 200 }).phases
  expect(higher.map(({ targetWatts }) => targetWatts)).toEqual(
    lower.map(({ targetWatts }) => targetWatts * 2),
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
