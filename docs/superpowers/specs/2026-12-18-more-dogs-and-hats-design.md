# More Dogs and hats

Status: approved 2026-12-18. Bound by [ADR 0001](../../adr/0001-game-never-compromises-the-workout.md). Extends [the Rig design](2026-12-18-rig-rep-progression-design.md).

## Intent

Make the game deeper: more Dogs and hats to unlock, and real choices between them. Dog Offers at Ranks 5, 10, 15 and 20 used to hand out every Dog; with ten to unlock, picking one means passing on others.

## Goals

- All 12 Dogs and 22 Head items share the smooth v3 look.
- Every Dog has working joints and a signature move on the garage stage.
- Every hat fits every Dog.

**Non-goals:** redoing Bikes, the ten older Neck items or Trails. New Stats, slots or Offer rules.

**Anti-goals:** a perk that changes watts, the Plan or a Pass. Two art styles among the Dogs.

## Approaches

- **Chosen: merge the garage, then rebuild every Dog and hat in the smooth style with separate joints.** One style, and signature moves work.
- Keep the garage's blocky Dogs and hats: much less work, but two styles race side by side.
- Skip the garage merge: quicker, but new Dogs would be reworked when it lands.

Models are made by GPT 6.3 Astra agents (the user's choice).

## New Dogs

| id | Name | Stat | Perk | Signature move |
| --- | --- | --- | --- | --- |
| `dachshund` | Dachshund | Burst | Shortcuts in the last Challenge gain double ground | Sausage Roll |
| `bulldog` | Bulldog | Grit | Lost Challenges pay double Rep | Wrecking Ball |
| `border-collie` | Border Collie | Hustle | Pick from 4 Upgrades instead of 3 | Round Up |
| `pug` | Pug | Nose | Redraw one Upgrade Offer each Run | Snort Rocket |
| `saint-bernard` | Saint Bernard | Grit | +50% Rep for minutes ridden | Avalanche |
| `shiba` | Shiba | Hustle | Streak multiplier caps at ×2.5 instead of ×2 | Side-Eye |

"Double Rep" for a lost Challenge doubles all of that Challenge's Rep, Upgrades included.

## New hats

| id | Tier | Stats |
| --- | --- | --- |
| `beanie` | 1 | Lungs +2 |
| `propeller-cap` | 1 | Hustle +1, Burst +1 |
| `cowboy-hat` | 2 | Grit +2, Nose +1, Lungs −1 |
| `chef-hat` | 2 | Nose +2, Hustle +1, Burst −1 |
| `pirate-hat` | 3 | Hustle +3, Burst +1, Nose −1 |
| `viking-helmet` | 3 | Grit +3, Burst +1, Lungs −1 |
| `top-hat` | 4 | Hustle +3, Lungs +2, Burst −1 |
| `wizard-hat` | 4 | Nose +4, Lungs +1, Grit −1 |
| `astronaut-helmet` | 5 | Lungs +4, Nose +2, Burst −2 |
| `samurai-helmet` | 5 | Burst +3, Grit +3, Nose −2 |

## Calls made while writing this

Stats, tiers, colors and move names above. The Saint Bernard's Riding Rep stays linear in time, so short Rides still never out-earn long ones.
