// Small parsers for a file nobody can vouch for. Each one returns a fresh value built from what it knows and throws `Invalid` for the rest, so raw input is never spread, copied or trusted.

/** `path` says where in the file (for example `profile.rig.dog`), never what the file held. */
export class Invalid extends Error {
  constructor(
    readonly path: string,
    readonly expected: string,
  ) {
    super(`${path}: ${expected}`)
  }
}

export type Parse<T> = (value: unknown, path: string) => T
type Optional<T> = Parse<T | undefined> & { optional: true }

const reject = (path: string, expected: string): never => {
  throw new Invalid(path, expected)
}
const has = (object: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(object, key)

export const number =
  (min: number, max: number): Parse<number> =>
  (value, path) =>
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
      ? value
      : reject(path, `a number from ${min} to ${max}`)

export const integer =
  (min: number, max: number): Parse<number> =>
  (value, path) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
      ? value
      : reject(path, `a whole number from ${min} to ${max}`)

export const literal =
  <T extends number | string>(expected: T): Parse<T> =>
  (value, path) =>
    value === expected ? expected : reject(path, `${expected}`)

export const boolean: Parse<boolean> = (value, path) =>
  typeof value === 'boolean' ? value : reject(path, 'true or false')

export const text =
  (maxLength: number, minLength = 0): Parse<string> =>
  (value, path) =>
    typeof value === 'string' && value.length >= minLength && value.length <= maxLength
      ? value
      : reject(path, `text of ${minLength} to ${maxLength} characters`)

export const pattern =
  (shape: RegExp, what: string): Parse<string> =>
  (value, path) =>
    typeof value === 'string' && value.length <= 200 && shape.test(value)
      ? value
      : reject(path, what)

export const oneOf =
  <T extends string>(...options: T[]): Parse<T> =>
  (value, path) =>
    typeof value === 'string' && (options as string[]).includes(value)
      ? (value as T)
      : reject(path, `one of ${options.join(', ')}`)

export const nullable =
  <T>(parse: Parse<T>): Parse<T | null> =>
  (value, path) =>
    value === null ? null : parse(value, path)

export const optional = <T>(parse: Parse<T>): Optional<T> =>
  Object.assign((value: unknown, path: string) => parse(value, path), { optional: true as const })

/** A field older saves lack: it takes `fallback` when missing. */
export const orElse =
  <T>(parse: Parse<T>, fallback: T): Parse<T> =>
  (value, path) =>
    value === undefined ? fallback : parse(value, path)

/** Rejects a value the parser accepted but the rest of the app could not use. */
export const check =
  <T>(parse: Parse<T>, ok: (value: T) => boolean, expected: string): Parse<T> =>
  (value, path) => {
    const parsed = parse(value, path)
    return ok(parsed) ? parsed : reject(path, expected)
  }

export const array =
  <T>(parse: Parse<T>, maxLength: number, minLength = 0): Parse<T[]> =>
  (value, path) => {
    if (!Array.isArray(value) || value.length < minLength || value.length > maxLength)
      return reject(path, `a list of ${minLength} to ${maxLength} items`)
    return value.map((entry, index) => parse(entry, `${path}[${index}]`))
  }

/** Only the fields named in `shape` come out; any others in the input are dropped. A missing field fails unless it is `optional`. */
export const object =
  <S extends Record<string, Parse<unknown>>>(
    shape: S,
  ): Parse<{ [K in keyof S]: ReturnType<S[K]> }> =>
  (value, path) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
      return reject(path, 'an object')
    const out: Record<string, unknown> = {}
    for (const [key, parse] of Object.entries(shape)) {
      const present = has(value, key) && (value as Record<string, unknown>)[key] !== undefined
      if (!present && (parse as Partial<Optional<unknown>>).optional) continue
      const parsed = parse(
        present ? (value as Record<string, unknown>)[key] : undefined,
        `${path}.${key}`,
      )
      if (parsed !== undefined) out[key] = parsed
    }
    return out as { [K in keyof S]: ReturnType<S[K]> }
  }

/** An object with any keys, such as best times by Route. */
export const record =
  <T>(parse: Parse<T>, maxKeys: number, maxKeyLength: number): Parse<Record<string, T>> =>
  (value, path) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
      return reject(path, 'an object')
    const keys = Object.keys(value)
    if (keys.length > maxKeys) return reject(path, `at most ${maxKeys} entries`)
    const out: Record<string, T> = {}
    for (const key of keys) {
      if (key === '__proto__' || key.length === 0 || key.length > maxKeyLength)
        return reject(`${path}.${key.slice(0, 20)}`, 'a usable name')
      out[key] = parse((value as Record<string, unknown>)[key], `${path}.${key}`)
    }
    return out
  }

/** A calendar day, `YYYY-MM-DD`, that exists. */
export const day: Parse<string> = (value, path) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    if (new Date(Date.UTC(y!, m! - 1, d!)).toISOString().slice(0, 10) === value) return value
  }
  return reject(path, 'a real date')
}

export const timestamp: Parse<string> = (value, path) =>
  typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value))
    ? value
    : reject(path, 'a date and time')
