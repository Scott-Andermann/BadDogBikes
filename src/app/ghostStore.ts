// One stored entry for each Route and way of riding it: the best lap with its trace, and the Time Trial attempts.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { RouteLayout } from '../race/routes'
import { layoutRevision, readGhost, type GhostLap, type GhostRecord } from '../route/ghost'

/** Pad watts are made up, so they never set the best lap a trainer chases. */
export type GhostSource = 'trainer' | 'pads'

const keyPrefix = 'badDogBikes.ghost.v1.'
const key = (routeId: string, source: GhostSource) => `${keyPrefix}${source}.${routeId}`

export async function loadGhost(layout: RouteLayout, source: GhostSource): Promise<GhostRecord> {
  try {
    return readGhost(await AsyncStorage.getItem(key(layout.id, source)), layout)
  } catch {
    return { attempts: 0, best: null }
  }
}

/**
 * The entry for one Ride. Changes are made in the order asked for, after the load, and each write holds the whole
 * entry, so a lap and its trace are never apart and a failed save is made up for by the next.
 */
export function openGhost(layout: RouteLayout, source: GhostSource) {
  let record: GhostRecord = { attempts: 0, best: null }
  let loaded = false
  let queue = loadGhost(layout, source).then((saved) => {
    record = saved
    loaded = true
  })
  const apply = (make: (r: GhostRecord) => GhostRecord | null): boolean => {
    const next = make(record)
    if (next) record = next
    return next !== null
  }
  const write = async () => {
    try {
      await AsyncStorage.setItem(
        key(layout.id, source),
        JSON.stringify({ version: 1, revision: layoutRevision(layout), ...record }),
      )
    } catch {
      // The Ride goes on with the lap in memory.
    }
  }
  /** Seen at once by `best` when the entry has loaded, which the ghost of the lap just starting needs. */
  const change = (make: (r: GhostRecord) => GhostRecord | null): Promise<void> => {
    if (!loaded) queue = queue.then(() => (apply(make) ? write() : undefined))
    else if (apply(make)) queue = queue.then(write)
    return queue
  }
  return {
    ready: (): Promise<void> => queue,
    record: (): GhostRecord => record,
    best: (): GhostLap | null => record.best,
    offer: (lap: GhostLap) =>
      change((r) => (r.best && r.best.seconds <= lap.seconds ? null : { ...r, best: lap })),
    countAttempt: () => change((r) => ({ ...r, attempts: r.attempts + 1 })),
  }
}

export async function clearGhosts(): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(keyPrefix))
  await AsyncStorage.multiRemove(keys)
}
