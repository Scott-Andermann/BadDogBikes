# Race mode: drafting, tactics and cards

Status: written 2026-12-18, not yet reviewed by the user. They answered the questions below, then asked for the build to continue overnight. Items marked *(call)* were decided without them.

## Intent

Today's Rival follows a fixed speed script and ignores the rider, so Challenges stop being interesting. Race mode adds opponents that ride like real racers: they draft, attack, surge, chase and do hard intervals, and they react to what the rider does. Same tracks, no target watts, a set number of laps.

## What the user decided

- A separate mode beside the target-watt Rides. Any track, a number of laps, never a time limit.
- No target in a Race. FTP is only the line for earning cards. *(They typed "theres target"; read as "there's no target".)*
- "Start with 3 riders" *(read as 3 NPCs plus the rider, the option they were answering)*. Field size is one constant.
- Drafting uses approximate physics and makes riding behind someone easier.
- Cards are random and earned by cumulative time above FTP. Hold at most 2, and earn nothing while holding 2. Tap to play.
- A played card lasts 60 seconds; Autopilot stays at 10.
- A voice command can also play a card.
- Each NPC decides for itself. No hidden director.

## Non-goals

Shortcuts and hills in Races (main roads are flat), NPCs playing cards, a full pack, difficulty levels, Upgrades, Streaks, Bosses or Depth in Races, and trainer Bluetooth, which the app doesn't have yet.

## Anti-goals

- **Rubber-banding.** NPC speed always comes from watts their legs can pay for. Catching up means working or drafting.
- **Random-feeling NPCs.** A move needs a reason the rider could have seen coming.
- **Cards that decide the race alone.**
- **Voice as a requirement.** Everything works by tap.

## Approaches

**NPC thinking: A, chosen by the user.**
- **A. Each NPC scores its options** from the gap, its legs, laps left and what others are doing, weighted by its style. More tuning; some races are quieter.
- B. A hidden race director orders drama. Steadier excitement, but staged.
- C. Random attack timers. Rejected: can't react, which is today's problem.

**Code: a separate race sim** *(call)*. `challengeSim` is built around Plan watts, Compliance and one Rival. Bending it to no target and four riders would tangle both modes.

## Physics

Speed solves `power = (rolling + drag × draft × speed²) × speed` for a reference rider (83 kg, CdA 0.32, Crr 0.004). Watts are used as a share of the rider's FTP, so every rider laps at the same pace for the same effort *(call)*. FTP effort, alone, moves at the existing 14 m/s: about 9.5 minutes a lap.

| Situation | Watts needed, share of FTP |
| --- | --- |
| Alone at FTP speed | 100% |
| Same speed, on a wheel (drag −30%) | 74% |
| Same speed, behind two or more in line (drag −38%) | 67% |
| On the wheel of a 150% FTP attack | 110% |

- Distances are track meters, drawn larger than life. Riders on a wheel sit 3.4 m apart, the draft is full to 3.7 m, and it fades to nothing by 13.2 m.
- **Holding a wheel.** Nobody can match a wheel to the watt. A rider on a wheel stays there with any power between what the draft needs and what it would take to ride that speed alone. Above that, they swing out into the wind and pass. Below it, the gap opens, the draft fades and they get dropped.
- The sim exposes the drag share so a trainer can ease the resistance later.

## Legs

Each NPC has a store of effort above its threshold, worth 80 seconds at double threshold. Riding above threshold drains it by the excess; riding below refills it at about a third of that rate. An empty store caps the NPC at 88% of threshold until it is 30% full. The demo rider uses the same model: PEDAL rides 86% of FTP, PUSH 130%, and both together sprint at 180%. A real rider brings their own legs.

## NPC tactics

Every 2 seconds, each NPC scores the moves open to it and takes the best, with a little seeded randomness. Moves have a shortest duration so nobody dithers, and NPCs take 1–3 seconds to notice a move.

| Move | What it does | When it appeals |
| --- | --- | --- |
| Sit in | Holds the wheel ahead | Legs low, or someone else is working |
| Pull | Rides the front at race pace | On the front with good legs |
| Swap off | Eases and drops in behind the others | Has pulled long enough |
| Attack | 140–180% for 20–45 s, harder for bold styles | Fresh, close to the front, pace has gone slow |
| Surge | 112–120% for 45–75 s from the front | Wants to thin the group |
| Intervals | 30 s hard, 30 s easy, 3–5 times | Fresh in the middle of the race |
| Chase | 108–122% until back on a wheel | A gap has opened and it can be closed |
| Recover | Easy pace, on a wheel if there is one | Legs empty |
| Sprint | Everything left | Final 290–520 m by style, or 600 m if dropped |

**Styles**, using existing Rivals: the attacker (Sparky, Rocket) has the sharpest legs and little patience. The engine (Tread, Biscuit) has the highest threshold, pulls, surges and chases. The wheel-sucker (Moxie, Nova) sits in, rarely works and sprints best. Each Race draws one of each.

NPCs see positions, speeds and how long someone has been on the front. They don't see the rider's cards or watts. Thresholds sit at 92–95% of the rider's FTP. An NPC keeps legs in reserve until the last few kilometers, so it still has a finish in a long Race. The first 500 m is neutral: no attacks *(call)*.

## Cards

The meter fills with each second of measured power above FTP; 60 seconds gives a random card. At two cards the meter stops and stays empty. Drafting saves legs but rarely earns cards, and that tension is the point.

| Card | Effect | Lasts |
| --- | --- | --- |
| Aero Tuck | +4% speed, and riders behind get half the draft | 60 s |
| Slipstream | Drafting saves half as much again and reaches twice as far | 60 s |
| Rocket Bone | Watts above FTP count double (up to 160% FTP) | 60 s |
| Squeaky Toy | The nearest rival ahead, or behind if you lead, is 6% slower | 60 s |
| Autopilot | Half load while the Dog keeps its speed | 10 s |

- The five reuse existing art and names *(call)*. The other Upgrades depend on Passes, Streaks or Challenges.
- A draw never repeats a card in hand, so "play Aero" is never ambiguous *(call)*.
- Aero Tuck needs the wake part. +4% alone can be followed at 82% FTP; with a 120% attack and half the draft, following takes 116%.

## Voice

- Say "play" and the card's name. "Play card" works while holding one.
- Off until switched on in race setup, which is when the app asks for the microphone *(call)*.
- It listens only while a card is held, using `expo-speech-recognition` with on-device recognition required on phones. Where that isn't available, the card shows tap only.
- In the browser demo, the browser's own recognition may send audio to its maker. The setting says so.
- Fan noise and breathing are untested. Target for an on-bike test: 9 of 10 commands work, and no false plays in 10 minutes.

## Screens

```
HOME / Race                      RACING
[Furnace] [Blue Hour]            2nd of 4 | 212 W 85% | Draft −26% | Lap 2/3
Laps  [1] [2] [3] [5]            1 Sparky +12 m · attacking
Voice cards  [off]               2 You
[ Race · 3 laps · ≈29 min ]      3 Tread −4 m   4 Moxie −8 m
                                 [card meter ▓▓▓░░ 38/60 s]
                                 [Aero Tuck] [Autopilot]
                                 [ PEDAL ]   [ PUSH ]
```

Distances are track meters and true; the ×8 gap scale stays in Challenges only. The demo has a ×3 clock so a lap takes about 3 minutes *(call)*. The Race ends when the rider crosses the line. The summary shows places, gaps and Rep.

## Rewards *(call)*

Riding Rep and the Chain work as in any Ride. Placing pays 60, 40, 25 or 10 Rep per lap. Quitting keeps riding Rep only. Depth is untouched. Of the Rig's Stats, only Hustle counts for now; the Rig is still what you see.

## 3D scene

Messages carry a list of riders instead of one Rival. Riders share the Dog's line and swing out to pass. NPCs show at their true distance and disappear beyond 150 m. A rider on the Dog's wheel would hide the Dog, so followers are drawn half a wheel to the side, the camera pulls back, and riders at the lens are hidden. Unity still decides nothing (ADR 0001, 0003).

## Documents to change

New ADR 0007: a Race has no Plan, so the floor of ADR 0001 has nothing to protect there, and drafting and cards may ease the load; speed uses drag physics instead of ADR 0006. Glossary: Race, Draft, Attack, Surge, Card.

## Testing

Tested: the physics table, holding and losing a wheel, the card rules, the spoken phrases, NPC legs, same seed gives the same Race, and the finishing order. Whole Races over many seeds check balance: a rider who drafts and sprints does clearly better than one who rides alone at the same average watts, every style wins some Races, and every Race has attacks. Not tested: layout and Unity visuals, which get a run by hand.

## Build order

1. Physics, then the race sim with scripted riders.
2. Tactics, tuned against many simulated Races.
3. Cards.
4. Setup, race and summary screens on the 2D view. **Playable here.**
5. Voice.
6. Riders in the protocol and Unity.
