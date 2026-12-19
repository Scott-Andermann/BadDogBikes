# Route Rides use the road and the clock

A Route Ride is a start-to-finish timed effort. The rider chooses how hard to ride. The Route has hills, Speed Traps and a finish line. A Route Ride has no Plan, so the Plan floor in [ADR 0001](0001-game-never-compromises-the-workout.md) applies to structured Rides in Regions.

Speed in a Route Ride uses power, rider and bike mass, slope, rolling resistance, air resistance and momentum. Cadence is displayed independently. Regions use the Plan-relative speed rule in [ADR 0006](0006-speed-from-watts-and-slope.md). This keeps the physics of real climbs and descents separate from the pacing of Region Challenges.

In a Braking Zone, easing off the pedals applies simulated braking. The braking force ramps up over 1.5 seconds, accounts for downhill acceleration and releases as soon as the rider reaches the target. The ramp gives the rider time to respond and avoids an abrupt resistance request at the start of each zone. Crossing into the corner above the target plus its tolerance adds a Time Penalty. Best times include all penalties.

The simulation exposes a trainer-load command for a future Trainer Link. This release uses simulated pedal input and braking. Physical trainer control requires separate device integration and testing.
