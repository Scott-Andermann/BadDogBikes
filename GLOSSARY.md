# Indoor Cycling Roguelike

A mobile-first indoor cycling app that controls a smart trainer through a structured workout and plays a roguelike game on top of it, with retro neon visuals and dog characters.

## Language

### Training

**Ride**:
One real workout performed on the trainer, from start to finish.
_Avoid_: Session, workout (when meaning the performed instance)

**Level Type**:
The kind of training a Ride targets (Endurance, Threshold, VO2 Max, etc.), which determines the Run's structure and theme.
_Avoid_: Mode, category, level (alone)

**Plan**:
The prescribed power targets for a Ride, derived from Level Type, target duration and FTP. It is the floor of work; the game can never lower it.
_Avoid_: Workout, program

**FTP**:
The rider's functional threshold power in watts, used to turn the Plan's zones into absolute targets.

**Ramp Test**:
A special Ride that measures FTP.
_Avoid_: FTP test, assessment

**ERG**:
Trainer control mode where the app sets a target wattage and the trainer holds it regardless of cadence. Used outside Challenges; in a Challenge the rider sets the power ([ADR 0004](docs/adr/0004-challenges-do-not-use-erg.md)).

### Game

**Run**:
The roguelike playthrough generated for, and lasting exactly as long as, one Ride.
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

**Slope**:
The simulated steepness of the road under the Dog. With the rider's watts, it sets the Dog's speed; cadence never does ([ADR 0006](docs/adr/0006-speed-from-watts-and-slope.md)).
_Avoid_: Grade (that is a Reward's quality)

**Drill**:
A short in-zone variation (e.g. cadence change) inserted into an Endurance Challenge to keep it interactive without leaving the zone.

### Racing

**Race**:
A contest against three NPC Dogs over a number of laps on any track, with no Plan and no target ([ADR 0007](docs/adr/0007-a-race-has-no-plan.md)). Separate from a Ride's Challenges.
_Avoid_: Free ride, match, event

**Draft**:
The watts saved by riding close behind another rider.
_Avoid_: Slipstream (that is a Card), tow

**Wheel**:
The place right behind a rider, where the Draft is fullest. "Holding a wheel" means staying there.

**Attack**:
A short, hard move to break away from the others.
_Avoid_: Sprint (only for the finish), boost

**Surge**:
A longer rise in pace from the front that makes the others work to stay on.
_Avoid_: Attack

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
How far the rider has progressed into a Region. Deeper means both tougher NPCs and longer or harder Plans; the rider may always choose a shallower Depth.
_Avoid_: Tier, rank

**Bones**:
The Run currency; earned from Rewards and spent on Upgrades in Shops. Discarded when the Ride ends.
_Avoid_: Coins, gold, credits

**Dog**:
A playable character and the core of a Rig; gives +2 to one Stat and a perk. Unlocked through Club Ranks.
_Avoid_: Avatar, hero, pup

**Rig**:
The rider's build: one Dog, one Bike and up to three Accessories (Head, Neck, Trail). Locked when a Ride starts.
_Avoid_: Avatar, loadout, build

**Bike**:
The Rig item carrying the largest Stats.

**Accessory**:
A Rig item for the Head, Neck or Trail slot, with smaller Stats.
_Avoid_: Cosmetic, gear (alone)

**Stat**:
One of Burst, Lungs, Grit, Nose and Hustle; changes race, Shortcut, Streak, Reward luck or Rep, never the Plan or Compliance.

**Rep**:
Lifetime points earned by riding; never spent or lost.
_Avoid_: XP, score, points

**Chain**:
Consecutive riding days; survives one rest day and breaks after two.
_Avoid_: Daily streak (Streak means consecutive Passes)

**Club Rank**:
A Rep milestone; each grants an Offer.
_Avoid_: Level

**Offer**:
A choice of one item from three, granted by a Club Rank.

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
A Run ended early because the rider quit the Ride. Earned Rewards are kept; no Depth is gained.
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
