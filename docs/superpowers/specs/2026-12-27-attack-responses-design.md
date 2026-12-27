# Reactive rivals, part 2: answering Attacks

Status: approved 2026-12-27. Follows [part 1, breakaways](2026-12-26-reactive-rivals-design.md). Bound by ADR 0008.

## Intent

NPCs should react when someone attacks. The rider chose that an Attack should start a fight: fresh rivals jump onto the wheel within a few seconds, tired or patient ones often don't, and you get away by attacking when their Legs are low or by attacking more than once.

Today an NPC reacts only once the wheel directly ahead has opened a gap. In 200 simulated Races per case (flat, 6 m road, 4 riders, the rider attacking for 30 s from third wheel):

| | Engine | Sitter | Attacker |
|---|---|---|---|
| Median delay before a hard effort, attack at 160% FTP | 13 s | 15–17 s | 46 s |
| Still in the draft after 30 s, attack at 160% | 2% | 2% | 2% |
| Still in the draft after 30 s, attack at 130% | 83% | 70% | 69% |

## Goals

- NPCs notice an Attack as it happens, whoever makes it.
- Each decides for itself whether to go, by style and Legs.
- A tired field lets you go. A second Attack is more likely to stick than the first.
- The rider can tell who came with them.

## Non-goals

Shared chasing by the riders left behind (part 3). New NPCs, team play, memory between Races. Changing when NPCs choose to attack.

## Anti-goals

- Rubber-banding. An NPC pays for following out of its Legs.
- Treating the rider differently from an NPC who attacks.
- An Attack that can't succeed, or one that always does.

## Approaches

- **A. Each NPC spots the Attack and decides. Picked (my call, same as part 1).** Fits how NPCs think today. Sometimes several go, sometimes none.
- **B. A group picks who covers.** Tidier, but it is a hidden director, which the Race mode design ruled out.
- **C. Raise the odds of today's chase.** Cheap, but chasing only starts after a gap, and only for the NPC next to it.

## Design

The numbers are starting points, to be tuned in simulation.

**Spotting an Attack.** NPCs don't see watts, so they go by what's on the road: a rider in their group who moves away from them at least 8% faster for 2 seconds. A rider losing speed doesn't count. Cards that make you fast count. Braking and accelerating through a corner, a turn on the front, and riding past a Spill don't. The Attack lasts while the rider keeps pulling away, at most 30 seconds.

**Deciding.** Each NPC in the group behind the attacker decides once per Attack, after 1 to 3 seconds. With fresh Legs (70% or more) the chance of going is:

| Attacker | Engine | Sitter |
|---|---|---|
| 65% | 50% | 25% |

The chance falls as Legs do, to nothing at 30%. A tired NPC never goes. This applies in the first 500 m too.

**Going.** The NPC gets onto the attacker's wheel, around other riders if it has to, at up to the hardest effort its style already uses to close a gap. It stops when the Attack ends, when its Legs run low, or when the wheel is out of reach.

**Not going.** It lets the wheel go and doesn't start a chase for 15 seconds. After that today's chase rules apply.

**Attacking again.** Each Attack is a new decision. Legs spent following the last one lower the odds.

**Breakaways.** A partner taking a turn is not an Attack. An Attack on a partner is answered like any other. Whoever goes clear still forms a breakaway under part 1's rules.

**The finish.** Once an NPC is sprinting, it ignores Attacks.

**Telling the rider** (my call). After your Attack, one call-out once everyone asked has decided: "Pepper goes with you", "Pepper and Biscuit go with you", "3 rivals go with you" or "Nobody goes with you". Deciding to go is not yet being on the wheel. "Nobody" is only said when everyone asked declined, so not when one was sprinting or the Attack ended first. Once the Attack has ended, only NPCs still covering it are named.

## Testing

- An NPC notices the rider pulling away, and not a turn on the front or a corner.
- A fresh attacker-style NPC goes more often than a sitter, and a tired NPC never does.
- A rider's Attack and an NPC's get the same answer from the same Legs.
- An NPC that declines does not chase for 15 seconds.
- The simulation above, rerun: with everyone fresh, someone is on the attacker's wheel after 10 seconds in about 8 of 10 Attacks; with Legs under 40%, in fewer than 2 of 10.
- The existing balance tests and `npm run race:sweep` still pass. Races for a given seed will change, so pinned finish times will need updating.

## Security

No new input, storage, network use or dependency.

## Left to the builder

- Exact numbers and how pulling away is measured.
- Call-out wording and how names are listed when several go.
- Adding the response to the Attack entry in the glossary.

## Found while building

- **Odds are higher than designed.** An NPC that goes almost always gets on the wheel, so the odds alone set how often someone is there. With fresh Legs they are now attacker 85%, engine 70%, sitter 40% (were 65, 50, 25). Timing and spotting are unchanged.
- **How the target is measured.** In about 4 of 10 simulated Attacks someone is still within draft reach (13.2 m) after 10 seconds even if nobody answers, mostly because the rider is boxed in. Over 200 seeds, someone is there in 85% of all Attacks with everyone fresh and 50% with Legs at 40%. Counting only the Attacks that can get clear, it is 74% and 15%.
- **A looser trigger was rejected.** 5% faster for 1 second spotted sooner, but marked a steady rider as attacking 109 times in 50 Route Races, against 23 as designed (nearly all on climbs; see momentum below).
- **Momentum is not an Attack.** A steady rider carries flat speed into the foot of a climb, which reads as pulling away though nobody has pushed harder. So a rider who has lost more than 2% of its speed since it started to pull away starts its 2 seconds again. Steady at 95% FTP, the rider is marked in 2 of 50 Races on the first Route (24 without the rule). This does not end all false marks: on Dog Bone, Lighthouse Road and Barricade there are still about 30 in 50 Races. A mark up a climb does not show that the rider is really riding away.
- Covering ends in the same step as the Attack, so a call-out after it has ended names nobody.
- An NPC still ahead of the attacker decides once it has been passed. If the Attack ends first, it is never asked.
- Declining also ends a chase already running.
- A rider following an attacker's line is not attacking.
