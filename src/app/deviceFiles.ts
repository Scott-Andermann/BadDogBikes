import { createIdbRideFiles } from './idbRideFiles'
import type { RideFiles } from './rideHistory'

/** The browser's IndexedDB. Where it is missing, blocked or full, a Ride still saves, without a FIT file. */
export const deviceFiles: RideFiles | null = createIdbRideFiles(() => globalThis.indexedDB)
