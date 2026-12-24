import {
  createDraftTest,
  draftReading,
  draftReport,
  draftResult,
  stepDraftTest,
  type DraftTest,
} from './draftTest'

const ftp = 270

/** Rides at steady watts, as long as asked. */
function ride(test: DraftTest, watts: number, seconds = 120): DraftTest {
  for (let i = 0; i < seconds * 10; i++) test = stepDraftTest(test, 0.1, watts / ftp)
  return test
}

it('holds the wheel at the drafted watts, saving 30% of the air drag', () => {
  const end = draftReading(ride(createDraftTest('wheel', ftp), 202))
  expect(end.gap).toBeCloseTo(3.4, 1)
  expect(end.draft).toBeCloseTo(0.3, 5)
})

it('takes full power to hold the pace alone, from 20 m back', () => {
  const end = draftReading(ride(createDraftTest('alone', ftp), 270))
  expect(end.gap).toBeCloseTo(20, 0)
  expect(end.draft).toBe(0)
})

it('loses the wheel and the Draft when the rider eases off too far', () => {
  const end = draftReading(ride(createDraftTest('dropBack', ftp), 180))
  expect(end.gap).toBeGreaterThan(13.2)
  expect(end.draft).toBe(0)
})

// The table in #117, worked out from the Route physics: 270 W FTP, 75 kg rider.
it.each([
  { slope: 0, one: 202, line: 183 },
  { slope: 0.03, one: 249, line: 244 },
  { slope: 0.06, one: 264, line: 262 },
])('matches the issue table on a $slope slope', ({ slope, one, line }) => {
  for (const [wheels, watts] of [
    [1, one],
    [2, line],
  ] as const) {
    const test = createDraftTest('wheel', ftp, { slope, riderKg: 75, wheels })
    // 2 W over the table holds the wheel; 2 W under lets it go.
    expect(draftReading(ride(test, watts + 2)).gap).toBeLessThan(3.6)
    expect(draftReading(ride(test, watts - 2)).gap).toBeGreaterThan(4)
  }
})

it('averages only the last minute of a two minute run, then stands still', () => {
  // 300 W for the first minute must not show up in the result.
  let test = ride(createDraftTest('wheel', ftp), 300, 60)
  test = ride(test, 202, 59)
  expect(draftResult(test)).toBeNull()
  test = ride(test, 202, 1)
  const result = draftResult(test)!
  expect(result.watts).toBeCloseTo(202, 0)
  expect(draftResult(ride(test, 400, 30))).toEqual(result)
})

// 37.1 km/h is the road speed of a 250 W reference rider on a flat Region track, which the pacer rides at.
it('records watts, speed, gap and Draft share, live and in the result', () => {
  const test = ride(createDraftTest('wheel', ftp), 202)
  for (const recorded of [draftReading(test), draftResult(test)!]) {
    expect(recorded.watts).toBeCloseTo(202, 0)
    expect(recorded.kmh).toBeCloseTo(37.1, 1)
    expect(recorded.gap).toBeCloseTo(3.4, 1)
    expect(recorded.draft).toBeCloseTo(0.3, 5)
  }
})

it('writes every attempt out to be copied, numbered in the order ridden', () => {
  const first = { run: 'wheel' as const, watts: 230.2, kmh: 37.14, gap: 3.42, draft: 0.3 }
  expect(draftReport([first, { ...first, watts: 204.6 }])).toBe(
    '#\tRun\tWatts\tkm/h\tGap (m)\tDraft\n' +
      '1\tOn the wheel\t230\t37.1\t3.4\t30%\n' +
      '2\tOn the wheel\t205\t37.1\t3.4\t30%',
  )
})
