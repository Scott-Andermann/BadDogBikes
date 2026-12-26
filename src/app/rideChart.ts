// What a Ride's charts are drawn from: one file beside its FIT file, read back as strictly as a Backup.
import type { MomentKind, RideRecording } from '../core/ride-fit'
import { maxCountedWatts } from '../core/ride-metrics'
import { rideClock, rideSeconds, type RideSecond } from '../core/ride-seconds'
import type { GhostLap } from '../route/ghost'
import {
  array,
  check,
  integer,
  literal,
  nullable,
  number,
  object,
  oneOf,
  optional,
  text,
  type Parse,
} from './backupParse'
import { deviceFiles } from './deviceFiles'
import type { RideFiles } from './rideHistory'

export type ChartMoment = { kind: MomentKind; t: number; label?: string }
export type GhostTrace = {
  seconds: number
  points: { t: number; meters: number; watts: number; speedKmh: number }[]
}
export type RideChart = {
  rideId: number
  rows: RideSecond[]
  moments: ChartMoment[]
  ghostBefore?: GhostTrace
}

export const chartFileName = (rideId: number): string => `badDogBikes-ride-${rideId}.json`
export const chartFilePattern = /^badDogBikes-ride-\d+\.json$/

const maxBytes = 8 * 1024 * 1024
const maxRows = 86_400
const maxMoments = 10_000
const maxLabel = 100

type Field = Exclude<keyof RideSecond, 't' | 'broken'>
type Limit = { min: number; max: number; decimals: number }
const limit = (min: number, max: number, decimals = 0): Limit => ({ min, max, decimals })

/** What a reading may be, and how finely it is kept: an hour stays well under 1 MB. */
const limits: Record<Field, Limit> = {
  watts: limit(0, maxCountedWatts),
  cadenceRpm: limit(0, 300, 1),
  heartRateBpm: limit(0, 255),
  targetWatts: limit(0, 32_767),
  rideSeconds: limit(0, 10_000_000, 2),
  courseMeters: limit(-1000, 100_000_000, 1),
  speedKmh: limit(0, 1000, 1),
  elevationMeters: limit(-12_000, 100_000, 1),
  gapSeconds: limit(-10_000_000, 10_000_000, 2),
  place: limit(1, 100),
}
const fields = Object.keys(limits) as Field[]
/** A row always has these, as null without a reading; the others are left off. */
const readings: Field[] = ['watts', 'cadenceRpm', 'heartRateBpm']

const round = (value: number, decimals: number): number =>
  Math.round(value * 10 ** decimals) / 10 ** decimals

/** A value the reader would refuse is dropped, so one odd reading can't cost the whole chart. */
function kept(value: number | null | undefined, { min, max, decimals }: Limit): number | null {
  if (value === null || value === undefined) return null
  const rounded = round(value, decimals)
  return rounded >= min && rounded <= max ? rounded : null
}

/** Columns back to rows. A null is a missing value. */
function rowsFrom(columns: Partial<Record<keyof RideSecond, unknown[]>>): RideSecond[] {
  return columns.t!.map((t, i) => {
    const row: Record<string, unknown> = { t }
    for (const field of fields) {
      const value = columns[field]?.[i] ?? null
      if (value !== null || readings.includes(field)) row[field] = value
    }
    if (columns.broken?.[i]) row.broken = true
    return row as RideSecond
  })
}

const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value))

const ghostTrace = ({ seconds, samples }: GhostLap): GhostTrace => ({
  seconds,
  points: samples.slice(0, maxRows).map((sample) => ({
    t: round(sample.t, 2),
    meters: round(sample.meters, 1),
    watts: clamp(Math.round(sample.power), 32_767),
    speedKmh: clamp(round(sample.speed * 3.6, 1), 1000),
  })),
})

export function buildChart(
  rideId: number,
  recording: RideRecording,
  ghostBefore?: GhostLap | null,
): RideChart {
  const rows = rideSeconds(recording)
    .slice(0, maxRows)
    .map((row) => {
      const out: Record<string, unknown> = { t: row.t }
      for (const field of fields) {
        const value = kept(row[field], limits[field])
        if (value !== null || readings.includes(field)) out[field] = value
      }
      if (row.broken) out.broken = true
      return out as RideSecond
    })
  const at = rideClock(recording)
  return {
    rideId,
    rows,
    moments: (recording.moments ?? []).slice(0, maxMoments).map(({ kind, atMs, label }) => ({
      kind,
      t: Math.min(at(atMs), rows.length),
      ...(label !== undefined && { label: label.slice(0, maxLabel) }),
    })),
    ...(ghostBefore && { ghostBefore: ghostTrace(ghostBefore) }),
  }
}

export function encodeChart({ rideId, rows, moments, ghostBefore }: RideChart): Uint8Array {
  const columns: Record<string, unknown[]> = { t: rows.map((row) => row.t) }
  for (const field of [...fields, 'broken' as const]) {
    const column = rows.map((row) => row[field] ?? null)
    if (column.some((value) => value !== null)) columns[field] = column
  }
  return new TextEncoder().encode(
    JSON.stringify({ version: 1, rideId, columns, moments, ghostBefore }),
  )
}

const column = <T>(parse: Parse<T>) => optional(array(nullable(parse), maxRows))
const columnsShape = {
  t: check(
    array(integer(0, maxRows - 1), maxRows),
    (t) => t.every((value, i) => value === i),
    'seconds rising by 1 from 0',
  ),
  broken: column<true>(
    check(
      (value) => value as true,
      (value) => value === true,
      'true',
    ),
  ),
  ...(Object.fromEntries(
    fields.map((field) => [field, column(number(limits[field].min, limits[field].max))]),
  ) as Record<Field, ReturnType<typeof column<number>>>),
}

const momentKinds: Record<MomentKind, true> = {
  challenge: true,
  recovery: true,
  shortcut: true,
  card: true,
  rivalAttack: true,
  spill: true,
  trap: true,
}

const chartFile = object({
  version: literal(1),
  rideId: integer(1, Number.MAX_SAFE_INTEGER),
  columns: check(
    object(columnsShape),
    (columns) => Object.values(columns).every((values) => values?.length === columns.t.length),
    'columns of one length',
  ),
  moments: array(
    object({
      kind: oneOf(...(Object.keys(momentKinds) as MomentKind[])),
      t: integer(0, maxRows),
      label: optional(text(maxLabel)),
    }),
    maxMoments,
  ),
  ghostBefore: optional(
    object({
      seconds: number(0, 10_000_000),
      points: array(
        object({
          t: number(0, 10_000_000),
          meters: number(0, 100_000_000),
          watts: number(0, 32_767),
          speedKmh: number(0, 1000),
        }),
        maxRows,
      ),
    }),
  ),
})

/** Null for anything missing, damaged, too big or belonging to another Ride. Never throws. */
export function decodeChart(rideId: number, bytes: Uint8Array): RideChart | null {
  if (bytes.byteLength > maxBytes) return null
  try {
    const file = chartFile(JSON.parse(new TextDecoder().decode(bytes)), 'chart')
    if (file.rideId !== rideId) return null
    const { columns, moments, ghostBefore } = file
    return { rideId, rows: rowsFrom(columns), moments, ...(ghostBefore && { ghostBefore }) }
  } catch {
    return null
  }
}

export async function loadChart(
  rideId: number,
  files: RideFiles | null = deviceFiles,
): Promise<RideChart | null> {
  if (!files) return null
  try {
    const name = chartFileName(rideId)
    return (await files.has(name)) ? decodeChart(rideId, await files.read(name)) : null
  } catch {
    return null
  }
}
