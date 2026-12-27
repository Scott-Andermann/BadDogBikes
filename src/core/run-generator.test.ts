import { buildPlan } from './plan'
import { generateRunMap } from './run-generator'

test.each([
  ['endurance', 45, 'breakwater'],
  ['threshold', 30, 'foundry'],
  ['vo2Max', 30, 'skyline'],
] as const)(
  'maps each %s Challenge to one Node and ends at its Region Boss',
  (region, durationMinutes, bossId) => {
    const plan = buildPlan({ levelType: region, durationMinutes, depth: 1, ftpWatts: 200, seed: 0 })
    const original = JSON.parse(JSON.stringify(plan))
    plan.phases.forEach(Object.freeze)
    plan.drills.forEach(Object.freeze)
    Object.freeze(plan.phases)
    Object.freeze(plan.drills)
    Object.freeze(plan)

    const map = generateRunMap({ plan, region, depth: 1, seed: 'test ride' })
    const challengeIndices = plan.phases.flatMap((phase, index) =>
      phase.kind === 'challenge' ? [index] : [],
    )
    expect(map.nodes.map((node) => node.phaseIndex)).toEqual(challengeIndices)
    expect(map.nodes.slice(0, -1).every((node) => node.kind === 'rival')).toBe(true)
    expect(map.nodes[map.nodes.length - 1]).toMatchObject({ kind: 'boss', boss: { id: bossId } })
    expect(plan).toEqual(original)
  },
)

test('the Recovery before the final Challenge offers choices even on a two-Challenge Plan', () => {
  const region = 'threshold'
  const depth = 1
  const plan = buildPlan({ levelType: region, durationMinutes: 30, depth, ftpWatts: 200, seed: 0 })
  const { nodes } = generateRunMap({ plan, region, depth, seed: 'short ride' })

  expect(nodes[0]).toMatchObject({
    branches: [expect.objectContaining({ rival: expect.anything() })],
  })
  expect(nodes[0]?.branches[0]?.stop).toBeUndefined()
  expect(nodes[1]!.branches).toHaveLength(3)
  expect(new Set(nodes[1]!.branches.map((branch) => branch.rewardType)).size).toBe(3)
})

test('the same seed reproduces the Map across calls and different seeds vary the choices', () => {
  const region = 'endurance'
  const plan = buildPlan({
    levelType: region,
    durationMinutes: 90,
    depth: 2,
    ftpWatts: 200,
    seed: 0,
  })
  const input = { plan, region, depth: 2, seed: 'canal' } as const
  const first = generateRunMap(input)
  const second = generateRunMap({ ...input, seed: 'waterfront' })
  expect(second.nodes).not.toEqual(first.nodes)
  expect(generateRunMap(input)).toEqual(first)

  for (const node of first.nodes) {
    if (node.kind === 'rival') {
      expect(new Set(node.branches.map((branch) => branch.rival.id)).size).toBe(
        node.branches.length,
      )
    }
  }
})

test('Depth raises the Region Boss difficulty without increasing the Node count', () => {
  const region = 'vo2Max'
  const plan = buildPlan({
    levelType: region,
    durationMinutes: 30,
    depth: 1,
    ftpWatts: 200,
    seed: 0,
  })
  const shallow = generateRunMap({ plan, region, depth: 1, seed: 42 })
  const deeper = generateRunMap({ plan, region, depth: 3, seed: 42 })
  expect(deeper.nodes).toHaveLength(shallow.nodes.length)
  const firstBoss = shallow.nodes.find((node) => node.kind === 'boss')!
  const deeperBoss = deeper.nodes.find((node) => node.kind === 'boss')!
  expect(deeperBoss.boss).toEqual(firstBoss.boss)
  expect(deeperBoss.difficulty).toBeGreaterThan(firstBoss.difficulty)
})
