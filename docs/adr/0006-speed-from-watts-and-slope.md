# Speed comes from watts and simulated slope, never cadence

In every Region the Dog's speed is set by the rider's watts, relative to the Plan, and by the simulated slope of the road. Cadence never changes it. An earlier version of Blue Hour raced on cadence (90 to 100 rpm added up to 15% speed) to keep riders in zone 2; we dropped it because it isn't how a bike works.

At the same watts a climb is slower and a descent faster. Time per meter rises evenly with slope, so a hill that returns to its starting height costs no time overall. The trainer simulates slopes up to 15%, and the track builder keeps every hill under that. The main roads are flat today, so only Shortcuts have slope. If a main road gets hills, the Rival needs the same slope rule.

Cadence still counts for Compliance: it has to stay above the collapse floor (ADR 0004 keeps the Plan as the floor for watts). Run Upgrades such as Aero Tuck, and Autopilot, still change virtual speed on purpose (ADR 0005).

The cost: in an Endurance Ride, catching the Rival means riding above the Plan. At Depth 1 a full push stays around 75% FTP, the top of zone 2; at the deepest Plans it reaches about 85%.

Start-to-finish Route Rides use their own physics and Speed Trap rules. [ADR 0007](0007-route-rides-and-speed-traps.md).
