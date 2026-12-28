# Indoor Cycling Roguelike

A mobile-first indoor cycling app that controls a smart trainer through a structured workout and plays a roguelike game on top of it, with retro neon visuals and dog characters.

## Language

### Training

**Ride**:
One riding effort from start to finish, either a structured workout or a Route Ride.
_Avoid_: Session, workout (when meaning the performed instance)

**Level Type**:
The kind of training a Ride targets (Endurance, Threshold, VO2 Max, etc.), which determines the Run's structure and theme.
_Avoid_: Mode, category, level (alone)

**Plan**:
The prescribed power targets for a Ride, derived from Level Type, target duration and FTP. It is the floor of work; the game can never lower it.
_Avoid_: Workout, program

**Workout Shape**:
The pattern of Challenge lengths and targets in a Ride: Pyramid, Ladder or Mixed.
_Avoid_: Level, pattern

**FTP**:
The rider's functional threshold power in watts, used to turn the Plan's zones into absolute targets.

**Weighted power**:
The steady power that would have felt as hard as a Ride's changing power did, in watts. It needs 10 minutes of riding.
_Avoid_: Normalized Power, NP

**Intensity**:
Weighted power as a share of the FTP the rider had that day.
_Avoid_: Intensity Factor, IF

**Load**:
How much a Ride asked of the rider, from its length and Intensity in one number. An hour at FTP is 100.
_Avoid_: TSS, stress score, training load

**Ride history**:
The list of every finished or Forfeited Ride, kept on the phone or in the browser only. A Ride recorded from a trainer keeps its FIT file there for export, when the device can store it. Resetting the save leaves it alone.
_Avoid_: Log, activity feed

**Backup**:
A file a rider downloads in the browser holding the profile and Ride history, to restore after site data is cleared or on another computer. It leaves out the remembered trainer and FIT files. Restoring replaces all progress or none.
_Avoid_: Export (that is a FIT file), save file

**Ramp Test**:
A special Ride that measures FTP. Finishing one resets every Depth.
_Avoid_: FTP test, assessment

**ERG**:
Trainer control mode where the app sets a target wattage and the trainer holds it regardless of cadence. Used outside Challenges; in a Challenge the rider sets the power ([ADR 0004](docs/adr/0004-challenges-do-not-use-erg.md)).

### Game

**Run**:
The roguelike playthrough generated for a structured Ride in a Region. It lasts as long as the Ride.
_Avoid_: Game, match, session

**Challenge**:
One hard interval in the Plan, framed as a race against an NPC competitor.
_Avoid_: Interval (in game context), round, stage

**Recovery**:
The easy period between Challenges; the only phase where the rider makes game choices such as picking Upgrades.
_Avoid_: Rest, break

**Compliance**:
How much of a Challenge the rider's actual power stayed at or above the Plan, with cadence staying above a collapse floor. Decides Pass or loss.
_Avoid_: Accuracy, score

**Shortcut**:
An opt-in route that forks off the side of the track and cuts a corner during a Challenge. Taken with one tap, it raises the target +10% for 20–30 seconds and gains ground on the NPC for every second the rider holds it.
_Avoid_: Boost, sprint; Surge and Attack (those belong to a Race)

**Route**:
An imported GPS road with hills and a finish line. A Route that ends within 40 m of its start is a loop: the rider chooses how many Laps to ride. On a fast Route (Overdrive, shown as "Overdrive 2×") the Dog covers twice the road the rider rides; recorded distance is what was ridden.

**Lap**:
Once around a Route that is a loop, from the finish line banner back to it. Each number of Laps has its own best time.

**Best lap**:
The rider's fastest Lap on a course, from any finished Race or Route Ride on a trainer. A Lap from before the road changed doesn't count.
_Avoid_: Lap record, personal best, PR

**Route Ride**:
A timed Ride on a Route. The rider sets the effort and the clock runs until the finish line.

**Time Trial**:
A solo Route Ride on a loop, against the Ghost. It starts 200 m before the line, so every Lap is a rolling one. It keeps the best Lap and the number of attempts, not a total time.

**Ghost**:
The replay of the rider's best rolling Lap on a Route, saved by any solo Route Ride, apart for a trainer and the on-screen pads, which only development builds still have. It never changes the Ride.

**Scenery**:
The themed roadside and landmarks on a Route: woods, race night, Drive-In Dusk, Low Tide or Hothouse. The last three have their own sky and ground, and Low Tide has the sea on one side of the road. It decorates only; speed and Speed Traps don't depend on it.

**Speed Trap**:
A sharp corner with a target speed. Only the speed at the corner's entry counts. More than 1 km/h over the target risks a Spill: the faster, the likelier, and certain from 16 km/h over.

**Braking Zone**:
The road leading into a Speed Trap. Its painted arrows mark the approach; the road surface turns red from the real braking point to the corner. The faster the rider, the earlier it comes, even before the arrows. Easing off the pedals then slows the Dog to the target and holds it there until the corner.

**Spill**:
A fishtail, spinout or wipeout that slows a rider who enters a Speed Trap too fast. The worst spills cause a flat tire or dropped chain. A repair requires 15 seconds off the pedals.

**Slope**:
The simulated steepness of the road under the Dog. Slope and power affect speed in Regions. In Route Rides, slope is part of the calculation for acceleration alongside mass and drag. [ADR 0006](docs/adr/0006-speed-from-watts-and-slope.md) and [ADR 0007](docs/adr/0007-route-rides-and-speed-traps.md).
_Avoid_: Grade (that is a Reward's quality)

**Drill**:
A short in-zone variation (e.g. cadence change) inserted into an Endurance Challenge to keep it interactive without leaving the zone.

### Racing

**Race**:
A contest against a field of NPC Dogs, three for now ([why](docs/race-field-size.md)), over a number of laps on any track or Route, with no Plan and no target ([ADR 0008](docs/adr/0008-a-race-has-no-plan.md)). Separate from a Ride's Challenges.
_Avoid_: Free ride, match, event

**Draft**:
The watts saved by riding close behind another rider.
_Avoid_: Slipstream (that is a Card), tow

**Wheel**:
The place right behind a rider, where the Draft is fullest. "Holding a wheel" means staying there.

**Attack**:
A short, hard move to break away from the others. NPCs decide whether to go with one as they see a rider pull away.
_Avoid_: Sprint (only for the finish), boost

**Surge**:
A longer rise in pace from the front that makes the others work to stay on.
_Avoid_: Attack

**Breakaway**:
Riders, no more than half of those racing, who get clear at the front. NPCs in one share the work with each other and the rider until near the finish. An NPC that Attacks and gets away alone is also in one.
_Avoid_: Break (in prose), escape

**Chase**:
The riders behind a Breakaway working to bring it back. Those in a group take turns or sit on, and give it up when it is hopeless.

**Difficulty**:
The level from 1 to 10 the rider picks for how strong a Race's NPCs are.
_Avoid_: Level (that is a Trait's), mode

**Legs**:
How much riding above threshold an NPC has left before it has to ease off.
_Avoid_: Stamina, energy, battery

**Card**:
A one-use advantage in a Race, earned by 60 seconds above FTP. The rider holds at most two and plays them by tap or voice.
_Avoid_: Upgrade (those belong to a Run), power-up, item

### Progression

**Region**:
The persistent game area belonging to one Level Type; Rides of that Level Type push it deeper.
_Avoid_: World, zone (reserved for training zones), level

**Depth**:
How far the rider has progressed into a Region. Deeper means both tougher NPCs and longer or harder Plans; the rider may always choose a shallower Depth. Reaching Depth 8 earns a bonus Offer; at Depth 8 in every Region the app asks for a Ramp Test. Every finished Ramp Test resets all Depths to 1.
_Avoid_: Tier, rank

**Bones**:
The Run currency; earned from Rewards and spent on Upgrades in Shops. Discarded when the Ride ends.
_Avoid_: Coins, gold, credits

**Dog**:
A playable character and the core of a Rig. Every Dog is there from the start and rides the same.
_Avoid_: Avatar, hero, pup

**Signature move**:
The stunt a Dog performs in the menu, with a perk for Challenge Rides. Any Dog can do any of them. Unlocked through Club Ranks and the FTP test bonus.
_Avoid_: Emote, taunt

**Rig**:
The rider's build: one Dog, one Signature move, one Bike and up to three Accessories (Head, Neck, Trail). Locked when a Ride starts.
_Avoid_: Avatar, loadout, build

**Bike**:
The Rig item carrying the largest Stats.

**Accessory**:
A Rig item for the Head, Neck or Trail slot, with smaller Stats.
_Avoid_: Cosmetic, gear (alone)

**Stat**:
One of Cornering, Braking, Cards, Aero, Drafting and Aero wake, from 0 to 10. Changes Races and nothing else; rivals have them too.

**Rep**:
Lifetime points earned by riding; never spent or lost.
_Avoid_: XP, score, points

**Chain**:
Riding days in a row without missing the weekly goal, which the rider sets from 1 to 7 days. Weeks run Monday to Sunday; the Chain breaks when a week ends below the goal.
_Avoid_: Daily streak (Streak means consecutive Passes)

**Milestone**:
Something a Ride achieved for the first time or better than ever, such as a Best lap, a power best or a total. It is saved with the Ride as it stood that day, and earns no Rep.
_Avoid_: Achievement, badge, trophy

**Achievement**:
Something a rider unlocks once for good, serious or silly, that pays bonus Rep. Its name shows from the start; what it takes stays hidden until it is unlocked.
_Avoid_: Badge, trophy, Milestone (that is a record of one Ride)

**Club Rank**:
A step in lifetime Rep; each grants an Offer.
_Avoid_: Level

**Offer**:
A choice of one item from three, granted by a Club Rank, by reaching Depth 8 in a Region, or by the FTP test that follows Depth 8 in every Region.

**Map**:
The branching path of Nodes generated for a Run. Branches change the game (Rival, Reward type, Events), never the Plan.
_Avoid_: Route, path, course

**Node**:
One stop on the Map, pairing a Challenge with the game content attached to it.

**Event**:
A non-race game occurrence on a Node, resolved during Recovery.

**Rival**:
The NPC Dog the rider races in a regular Challenge; its pace follows the Plan plus its own quirks.
_Avoid_: Opponent, enemy, bot

**Boss**:
The named NPC Dog of a Region raced in a Run's final Challenge, with signature mechanics that scale with Depth.

**Shop**:
A Node type where the rider spends Bones on Upgrades during Recovery.
_Avoid_: Store, market

**Pacer**:
The NPC Dog raced in a Ramp Test; the step where the rider can no longer hold on sets FTP.

**Forfeit**:
A Ride ended early because the rider quit. A structured Ride keeps earned Rewards without gaining Depth. A Route Ride keeps riding Rep without recording a finish.
_Avoid_: Abandon, death, fail

**Upgrade**:
A Run-scoped game modifier: the rider picks one of three in each Recovery. Adds Rep or helps win the race; only Autopilot eases the workout, for 10 seconds ([ADR 0005](docs/adr/0005-upgrades-and-autopilot.md)).
_Avoid_: Power-up, perk, buff

**Pass**:
A Challenge the rider completes successfully.
_Avoid_: Win, clear

**Grade**:
The quality tier of a Reward: Grey, Cyan, Magenta, Gold (lowest to highest).
_Avoid_: Rarity, tier, level

**Streak**:
Consecutive Passes within a Run; longer Streaks raise the grade of Rewards.

**Reward**:
What the rider earns after a Challenge; its grade rises with Passes and Streaks and falls (but never to nothing) on a loss.
_Avoid_: Loot, drop
