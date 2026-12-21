// The trainer's counter may predate the Ride or reset during it.
export function createRideDistance() {
  let previous: number | undefined
  let total: number | undefined

  return {
    hear(meters: number) {
      if (previous !== undefined && meters >= previous) total = (total ?? 0) + meters - previous
      previous = meters
    },
    // A fresh baseline keeps movement during a pause or disconnect out of the Ride.
    breakSegment() {
      previous = undefined
    },
    meters: () => total,
  }
}
