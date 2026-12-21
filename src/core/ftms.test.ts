import {
  parseControlPointIndication,
  parseIndoorBikeData,
  parseHeartRateMeasurement,
  encodeControlPointCommand,
} from './ftms'
import type { ControlPointCommand } from './ftms'

// Synthetic vectors derived from FTMS 1.0.1 §4.9 and the GATT Specification Supplement.
describe('Indoor Bike Data', () => {
  test.each([
    [[0, 0, 0xc4, 9], { speedKph: 25 }],
    [[0x41, 0, 0x38, 0xff], { watts: -200 }],
    [[0x11, 0, 0x34, 0x12, 1], { totalDistanceMeters: 70_196 }],
    [
      [
        0xff, 0x1f, 1, 2, 181, 0, 3, 4, 5, 6, 7, 8, 200, 0, 10, 11, 12, 13, 14, 15, 16, 149, 17, 18,
        19, 20, 21,
      ],
      { cadenceRpm: 90.5, totalDistanceMeters: 460_293, watts: 200, heartRateBpm: 149 },
    ],
  ])('decodes the fields present in %j', (bytes, sample) => {
    expect(parseIndoorBikeData(Uint8Array.from(bytes))).toEqual(sample)
    for (let length = 0; length < bytes.length; length++) {
      expect(parseIndoorBikeData(Uint8Array.from(bytes.slice(0, length)))).toBeNull()
    }
  })

  test('rejects a nonstandard extra resistance byte before power', () => {
    expect(parseIndoorBikeData(Uint8Array.of(0x61, 0, 8, 0, 200, 0))).toBeNull()
  })

  test('respects the bounds of a byte view', () => {
    const bytes = Uint8Array.of(99, 0x44, 0, 0xc4, 9, 180, 0, 150, 0, 99)
    expect(parseIndoorBikeData(bytes.subarray(1, -1))).toEqual({
      speedKph: 25,
      cadenceRpm: 90,
      watts: 150,
    })
  })
})

describe('Heart Rate Measurement', () => {
  test.each([
    [[0x06, 149], 149],
    [[0x19, 0x2c, 1, 7, 0, 0, 4, 0, 3], 300],
  ])('decodes bpm from %j', (bytes, bpm) => {
    expect(parseHeartRateMeasurement(Uint8Array.from(bytes))).toBe(bpm)
  })

  test.each([[[]], [[0]], [[1, 0x2c]], [[8, 149, 1]], [[16, 149]], [[16, 149, 0, 4, 1]]])(
    'rejects truncated measurement %j',
    (bytes) => {
      expect(parseHeartRateMeasurement(Uint8Array.from(bytes))).toBeNull()
    },
  )
})

describe('Control Point indications', () => {
  test.each([
    [[0x80, 0x05, 0x01], { requestOpCode: 5, resultCode: 1, success: true }],
    [[0x80, 0x08, 0x05], { requestOpCode: 8, resultCode: 5, success: false }],
    [
      [0x80, 0x13, 0x01, 0xa0, 0x0f, 0xd0, 0x07],
      { requestOpCode: 0x13, resultCode: 1, success: true },
    ],
    [[0x80, 0x05, 0xff], { requestOpCode: 5, resultCode: 255, success: false }],
    [[0x80, 0x05], null],
    [[0x05, 0x05, 0x01], null],
  ])('decodes the response header of %j', (bytes, response) => {
    expect(parseControlPointIndication(Uint8Array.from(bytes))).toEqual(response)
  })
})

// Synthetic vectors derived from FTMS 1.0.1 §4.16.1 and §4.16.2.9.
describe('Control Point commands', () => {
  test.each<[ControlPointCommand, number[]]>([
    [{ type: 'requestControl' }, [0x00]],
    [{ type: 'reset' }, [0x01]],
    [{ type: 'setTargetPower', watts: 150 }, [0x05, 0x96, 0]],
    [{ type: 'setTargetPower', watts: -300 }, [0x05, 0xd4, 0xfe]],
    [{ type: 'startOrResume' }, [0x07]],
    [{ type: 'stop' }, [0x08, 0x01]],
    [{ type: 'pause' }, [0x08, 0x02]],
  ])('encodes %j', (command, bytes) => {
    expect(encodeControlPointCommand(command)).toEqual(Uint8Array.from(bytes))
  })

  test.each([32768, -32769, 150.5, NaN, Infinity])(
    'rejects unencodable target power %s',
    (watts) => {
      expect(() => encodeControlPointCommand({ type: 'setTargetPower', watts })).toThrow(RangeError)
    },
  )
})
