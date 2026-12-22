# Challenges do not use ERG

In a Challenge the trainer sets a resistance and the rider sets the power. ERG holds power at the target, so a rider behind the Rival could only catch up with a Shortcut and knew the race was lost long before it ended. Without ERG, riding above the Plan gains ground at any moment.

The Plan stays the floor: a Pass needs at least 90% of the Plan's watts, at 60 rpm or more, for 80% of the Challenge. Riding harder never costs the Pass, so Compliance no longer has an upper limit. To keep the workout sensible, race speed from power stops rising at 115% of the Plan.

Warm-up, Recovery, cool-down and the Ramp Test still use ERG, and so does Autopilot, which needs an exact easy target. The Ramp Test's own warm-up is the exception: a flat road, where the rider sets the power.

In a Challenge the trainer runs in slope mode (grade simulation) and follows the track's hills: flat road, and up to 15% on a Shortcut. We chose it over fixed resistance because the rider feels the hills. This is not tested on hardware yet; [#16](https://github.com/Scott-Andermann/BadDogBikes/issues/16) can still change the choice. `src/core/compliance.ts` holds the Pass rule.
