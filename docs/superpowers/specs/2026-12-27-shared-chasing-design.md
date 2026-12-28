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

`npm run race:chase` rides the Targets table over 200 seeds, on the setup the Today column came from: a 20 km Race, which sets how strong the NPCs are. On the code before this change it gives that column again.

One limit was added: no chase effort is harder than the rider's style's snap (125% of its FTP for an engine, 140% a sitter, 145% an attacker).

**Not met: the catches of a fresh, mixed field. They are now well below today's.**

| Fresh, mixed | Target | Today, 4 / 10 riders | Reached, 4 / 10 riders |
|---|---|---|---|
| 60 m | 90% or more | 86% / 91% | 64.5% / 56% |
| 100 m | 75% or more | 61% / 57% | 29.5% / 27% |

Every other target is met. This goes against the intent that fresh, willing chasers reel you in faster than today.

- At its snap the head of a chase gains about 0.5 m/s on a rider holding 115%. In 2 minutes that does not close 100 m unless an attacker or sitter is at the head nearly all the time.
- Today every dropped NPC chases, sitters included. Now most sitters and some others sit on.
- Each swing-off costs the group a few meters, and each worker stops after its unhelped turns.

What it would take, measured over 50 seeds with the snap limit kept:

| Change | 60 m, 4 / 10 | 100 m, 4 / 10 |
|---|---|---|
| Nobody swings off, and a chase is not given up for a stall | 76% / 76% | 60% / 42% |
| The same, and every NPC willing | 86% / 90% | 74% / 54% |

Neither keeps the other targets: the first puts one NPC on the front all the time, and the second also has sitters chase. So it takes a harder effort than snap, different odds or turn rules, or lower targets.

**Why a tired group caught more than before with harder turns.** A first tuning let chase turns reach 230% of FTP, and a field on 40% Legs then caught 22% to 31%, against 12% to 17% today. Willing NPCs, engines most often, spent what Legs they had in one very hard pull, which was enough for 60 m. With the snap limit it is 9.5%. Most catches that remain are an attacker alone, on its Attack or the chase it had before this change.

**How the mechanics differ from the plan.** The rules the rider sees are unchanged.

- A chase turn is 128% of the NPC's FTP or whatever closes on the breakaway, up to its snap, for 40% of its breakaway turn.
- A chaser who will not work holds a wheel at up to its snap, and rides easy (80%) at the head. The others come past it at once, as they do a rider coasting there.
- The gap counts as shrunk when it closes by 0.2 m. A chase that gave up starts again only once it has closed by 5 m, so that it does not stop and start on a gap that is hardly moving.
- `unhelped` takes no "already refusing" flag: one that has stopped takes no new turn, so its grace has already passed.
- A rider alone who has given up is "off", like a group, so it does not chase.
- "Nobody will pull" waits for 10 s with nobody working, so a swap or an answered Attack does not flap it.

**Left as it was.** Out of a corner on a Route, a rider dropped alone still sprints at up to 150% of its FTP as it chases, past its snap. That is today's corner push, shared with Attacks, and not a chase turn.

**Seeds changed in two tests.** The new draws moved two Races onto cases these tests did not have before.

- `travelScaleRace`: seeds 1 and 42 became 2 and 4. Riders rolling on after the line can pass through each other (the known issue above). Every overlap over 60 seeds checked was between finished riders, but there are more of them than before: 13 of 60 seeds, against 5.
- `routeRace`: the corner test rides seeds 9–16. With seeds 1–8 every NPC cleared every corner.
