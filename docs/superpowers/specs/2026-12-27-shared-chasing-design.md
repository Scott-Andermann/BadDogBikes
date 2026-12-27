# Reactive rivals, part 3: shared chasing

Status: draft for approval, 2026-12-27. Follows [part 1, breakaways](2026-12-26-reactive-rivals-design.md) and [part 2, answering Attacks](2026-12-27-attack-responses-design.md). Bound by ADR 0008.

## Intent

When riders get clear, the ones left behind should bring them back as on the road: taking turns, some refusing to pull, and giving up when it is hopeless. How hard it is to stay away depends on who is behind. Fresh, willing chasers reel you in faster than today. A tired or unwilling group lets you go.

## Today

One rider does the whole chase. In the median chase a single NPC has 100% of the time at the front of the dropped group, with 4 riders or 10. There are no turns, because an NPC at the head of the dropped group sees an escapee as the wheel ahead and never thinks it is on the front.

## Goals

- A dropped group shares the work, the rider included.
- Each NPC decides for itself whether to work, by style and Legs.
- A worker nobody helps stops.
- A hopeless chase ends.
- The rider can tell what the group is doing.

## Non-goals

Teams or team play. New NPCs. Memory between Races. Changing when NPCs Attack, or how they answer one. Bridging alone from the group to the breakaway as a new move.

## Anti-goals

- Rubber-banding. A chaser pays for every effort from its Legs.
- A director who assigns turns.
- NPCs that treat the rider differently from an NPC.
- A catch that is certain, or an escape that is.

## Approaches

- **A. Treat the dropped group like a breakaway. Picked by the rider.** It reuses part 1's turns, coming past a leader who can't swing off, and stopping for passengers. Chasing and escaping share rules, so tuning one can move the other.
- **B. A separate chase behaviour.** Tuned on its own, but much of part 1 written twice, and the two can drift apart.
- **C. Raise the odds of today's chase.** Cheap, but they would line up behind one rider with no turns.
- A group that assigns pulls was ruled out by ADR 0008.

## Design

The numbers are starting points, to be tuned in simulation.

**When there is a chase.** While there is a breakaway (part 1's definition, a rider alone off the front included), every group of two or more behind it is chasing. A rider dropped alone chases as today, and gives up by the rule below. No chase in the neutral first 500 m.

**The front.** In a chasing group, the head of the group is on the front, however far up the road the breakaway is. This is the change that makes turns possible.

**Who works.** Each NPC decides once per breakaway, by its own draw, and keeps that answer if its group splits or merges. With fresh Legs (70% or more):

| Engine | Attacker | Sitter |
|---|---|---|
| 90% | 70% | 15% |

The chance falls as Legs do, to nothing at 30%. A tired NPC never works. An NPC that says no sits on the wheels. There are no teams, so having nobody of yours up the road is not a reason to refuse.

**Turns.** As in part 1. An NPC pulls for about its style's turn and swings off. One that comes up behind the rider comes past once the rider has had that long. Chase turns are likely shorter and harder than breakaway turns: at the breakaway effort (108% of the NPC's FTP) the front of the chase would be slower than a rider holding 115%.

**Refusing to carry on.** A worker stops after 3 turns (engine), 2 (attacker) or 1 (sitter) in which **nobody else** took a turn. This differs from part 1, which stops when any one partner has had no turn: in a group with passengers that would end every chase. One turn from anyone restores it. So with only you and one NPC behind, it stops pulling for you if you never lead. With others helping, you can sit on, and so can a sitter.

**Giving up.** The group gives up when the breakaway is more than 170 m ahead, or when the gap has not shrunk over 60 seconds of chasing. It then races for the places behind. It chases again only if the gap comes back under 100 m and is shrinking.

**The finish.** With 1,000 m left the turns end and each NPC races for itself, as in part 1.

**Attacks.** Answering an Attack comes first. An NPC covering one joins the chase when the cover ends, and one that let an Attack go does not work for those 15 seconds.

**Telling the rider** (my call). Only when you are in the chasing group, and once per change, for the group and not each NPC: "Pepper and Tread are chasing", "Nobody will pull", "The chase has given up". When you are the one clear there is no call-out: the course map shows whether they are closing (decided by the rider).

## Targets

A rider alone, holding 115% FTP, on a flat 6 m road, over 200 seeds, with 4 riders and with 10. Share caught within 2 minutes. "No chase" is the same run with chasing switched off.

| Who is behind | Gap | No chase | Today | Target |
|---|---|---|---|---|
| Fresh, mixed styles | 60 m | 7–9% | 86–91% | 90% or more |
| Fresh, mixed styles | 100 m | 0–1% | 57–61% | 75% or more |
| Legs at 40%, mixed styles | 60 m | 1–2% | 12–17% | 10% or less, above no chase |
| Fresh, all sitters | 60 m | 1–2% | 35–41% | 20% or less, above no chase |

- With two or more workers, the busiest has at most 60% of the time at the front (today 100%).
- In a mixed group, sitters have under 10% of it.
- A group that gives up makes no chasing effort within 30 seconds of doing so.
- Breakaways still happen. With the rider steady at 90% FTP, a breakaway is on the road for at least 35% of race time with 4 riders (today 54–56%) and 12% with 10 (today 21–23%).

No prototype has been run, so these are not yet shown to be reachable. A target that can't be met goes back to the rider and is not loosened quietly.

## Testing

- The head of a dropped group takes a turn and swings off, and another takes over.
- It comes past a rider who has had a turn.
- A tired NPC never works, and a fresh engine works more often than a sitter.
- A worker nobody helps stops. One with a single helper among passengers carries on.
- A gap that is too big or not shrinking ends the chase.
- The rider's turns count the same as an NPC's.
- The targets above, rerun.
- The existing balance tests pass. `npm run race:sweep` with the default, `--seeds 15` and `--seeds 40` has no more failures or Races held up over 30 s than the known ones in [race-sweep.md](../../race-sweep.md). Watch for the rider stuck in the outer line behind pulling NPCs.

## Known issues, not part of this

- A steady rider is sometimes marked as attacking on climbs, so NPCs may cover when nobody pushed.
- Two sprinting NPCs can ride through each other on the travelScale test road.

## Security

No new input, storage, network use or dependency.

## Left to the builder

- Exact numbers, and how the shrinking gap is measured.
- How breakaway and chase state share code.
- Call-out wording and name lists.
- Adding Chase to the glossary.

## Found while building

`npm run race:chase` rides the Targets table, over 200 seeds.

**Not met: the catches with 4 riders.**

| 4 riders | Target | Reached |
|---|---|---|
| Fresh, mixed, 60 m | 90% or more | 74.5% |
| Fresh, mixed, 100 m | 75% or more | 62% |

Every other target is met, with 4 riders and 10. The shortfall comes with the rules as written:

- With 4 riders there are often only one or two workers, and each is often alone on the road. A rider alone chases as today, and most misses are a chase that gave up after 60 s before a group had formed.
- Harder or longer turns reached about 82% and 72%, but the busiest NPC then had more than 60% of the time at the front.

**The Today column does not reproduce.** The same script on the code before this change gave 65% and 35% with 4 riders (76% and 41% with 10) for fresh mixed fields, and 1% for sitters, against 86–91%, 57–61% and 35–41% above. The breakaway shares do match. The original measure was not saved, so its setup may differ.

**How the mechanics differ from the plan.** The rules the rider sees are unchanged.

- A chase turn is much harder than first planned: 156% of the NPC's FTP and up to 230% to close, for 30% of its breakaway turn. At 120% the front of the chase was slower than the rider.
- A chaser who will not work holds the wheel at up to 150%, and rides at its FTP if it finds itself at the head. The others come past it at once, as they do a rider coasting there.
- One swinging off drops back at its FTP, not 60%.
- The gap counts as shrunk when it closes by 1 m.
- `unhelped` takes no "already refusing" flag: one that has stopped takes no new turn, so its grace has already passed.
- A rider alone who has given up is "off", like a group, so it does not chase.
- "Nobody will pull" waits for 10 s with nobody working, so a swap or an answered Attack does not flap it.

**Seeds changed in two tests.** The new draws moved two Races onto cases these tests did not have before.

- `travelScaleRace`: seeds 1 and 42 became 2 and 3. Riders rolling on after the line can pass through each other (the known issue above). Every overlap over 60 seeds was between finished riders, but there are more of them now: 14 of 60 seeds, against 5 before.
- `routeRace`: the corner test rides seeds 9–16. With seeds 1–8 every NPC cleared every corner.
