# Reactive rivals, part 1: breakaways

Status: approved 2026-12-26. Changes parts of [the Race mode design](2026-12-18-race-mode-design.md) and the breakaway in [the difficulty design](2026-12-22-racer-difficulty-design.md). Bound by ADR 0008.

## Intent

NPCs should react to what the rider and the other NPCs do. Two riders who get away should work together, as on the road.

Today an NPC only joins a breakaway it started with an Attack, or one another NPC is already in. The rider never counts. In 200 simulated Races (flat, 4 riders, default Difficulty), with the rider 120 m clear with one NPC and riding steadily for two minutes, that NPC spent about 30% of the time surging or attacking and 2% swapping off the front.

## Goals

- The rider counts as a breakaway partner, however the two got away.
- Partners take turns, and don't attack each other.
- An NPC stops working for a partner who only sits on its wheel.
- The partnership ends near the finish.
- The rider can tell what their partner is doing.

## Non-goals

Reacting to Attacks (part 2). Shared chasing by the riders left behind (part 3). New NPCs, team play, memory between Races.

## Anti-goals

- Rubber-banding. A partner never waits for a dropped rider or rides beyond what its Legs pay for.
- A guaranteed escape. Partners can still be caught.
- NPCs that treat the rider better or worse than each other for being the rider.

## Approaches

- **A. Each NPC reacts to more of what it can see. Chosen by the rider.** Fits how NPCs think today and can be tested one rule at a time. Teamwork stays a little loose.
- **B. A group director** assigns who pulls. Tidier, especially with 10 riders, but the Race mode design ruled out a hidden director.
- **C. Only raise the odds of the reactions NPCs already have.** Rejected: no odds make an NPC count the rider as a partner.

## Design

The numbers are starting points, to be tuned in simulation.

**What is a breakaway.** The group at the head of the Race, holding no more than half the riders still racing, at least 25 m clear, after the neutral start. It stays one until the riders behind get back within draft range (13.2 m). A rider alone off the front is unchanged.

**Working.** Every NPC in a breakaway works in it: it takes turns and does not Attack or Surge. The existing limits still apply, so a tired NPC or one low on Legs stops.

**Turns with the rider.** The rider can't swing off, so the NPC does the moving. When the rider has been in front for about as long as the NPC's own turn, the NPC comes past and takes over. After its turn it drops back and leaves the front to the rider.

**Sitting on.** The rider has taken a turn after 5 seconds in front. If an NPC takes several turns with none from the rider, it stops pulling and eases until someone else leads: 3 turns for an engine, 2 for an attacker, 1 for a sitter. One turn from the rider restores it. NPC partners are judged the same way.

**The finish.** With 1,000 m left the partnership ends and each NPC races for itself. It may attack its partner straight away: ending the partnership must not start the 75 second wait between Attacks.

**Telling the rider.** The existing call-out, as "Pepper is working with you", "Pepper won't pull" and "Pepper stops helping". One call-out for each change.

## Found while building

- A turn needs at least 70% of the rider's FTP at the head, except on a descent steeper than 2%, so coasting doesn't count.
- A partner has 15 seconds to take a turn before an NPC's turn counts as unanswered.
- An NPC that isn't already in a break joins one only with its Legs back to 30%.
- A partnership that re-forms within 10 seconds is not announced again.
- Riders in a Spill still count toward the half, so a crash behind doesn't end a break.

## Testing

- An NPC clear with the rider takes turns and does not attack them.
- It passes a rider who has been on the front for a turn.
- It stops pulling for a rider who never leads, and starts again after they do.
- It stops cooperating at 1,000 m and can attack.
- A group of more than half the riders does not count.
- The existing balance tests and `npm run race:sweep` still pass.
- The simulation above, rerun, shows no Attacks or Surges on a partner who is taking turns.

## Security

No new input, storage, network use or dependency.

## Left to the builder

- Exact numbers, and how turns are counted.
- Updating the Breakaway entry in the glossary, which today covers only NPCs after an Attack.
