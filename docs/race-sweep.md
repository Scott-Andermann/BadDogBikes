# Race sweep

`npm run race:sweep` rides 360 seeded Races on every wide course, with four and ten riders and six ways of pedaling. It fails if a rider overlaps another, jolts, stops, or gets stuck. `npm run check` and CI run it. It takes about 15 seconds on a Mac.

Run it after any change to how riders move: `raceSim.ts`, `raceFiles.ts`, `tactics.ts`, `physics.ts` or the road speeds. For a larger change, ride more seeds:

```sh
npm run race:sweep -- --seeds 15          # 1,800 Races, about 70 seconds
npm run race:sweep -- --root ../other     # the sim in another checkout
```

Each failure names the course, field size, pedaling, seed, place and time, which is enough to ride that Race again.

Each Race is also ridden in single file with the same seed. "Held up" is only the extra time over that, because climbs and slow rivals hold the Dog up in single file too.

## When it fails

- Trace the Race it names before touching a limit. The limits sit just above what the sim did on 2026-12-22. `held beside open road` went from 30 to 35 s on 2026-12-26, for a Hairpin Hill Race (ten riders, easy then hard, seed 0) that held the Dog for 33 s.
- A new riding pattern or tactic that could strand someone needs its own entry in `pedaling` or `limits`, in `tooling/race-sweep.js`.
- It checks behaviour on the road, not win rates. Those are in [race-field-size.md](race-field-size.md).

## Known failures

All are ten riders, and each is the Dog held up, with wheels ahead of it in the files it could use. These are as of 2026-12-27, with shared chasing.

- With the default seeds, none fails. None holds the Dog up more than 14 s longer than single file.
- With `--seeds 15`, two fail, both easy then hard: flat 6 m seed 4 holds the Dog up for 73 s and seed 10 for 69 s.
- Over `--seeds 40` (5,280 Races), eight fail: those two, flat 6 m seed 39 (69 s), Rattlesnake seed 15 (67 s), seed 31 (100 s) and seed 35 (69 s), and Lighthouse Road seed 23 (97 s, steady) and seed 37 (76 s, late start). 19 Races are held up over 30 s.
- On the climbs, part of the cause is NPCs answering Attacks: several covering around the Dog can push it to the outer line, where it sticks behind pulling NPCs.

## The chase

`npm run race:chase` checks how often a chase catches a rider who is clear, against the targets in [the shared-chasing spec](superpowers/specs/2026-12-27-shared-chasing-design.md). It is not part of `npm run check`, and fails on any target missed, including those the spec records. By default it rides the whole table over 200 seeds. While tuning, ride less:

```sh
npm run race:chase -- --quick --seeds 50   # the four catch cases, chase on: about 5 seconds
npm run race:chase -- --case sitters       # only the cases whose name holds this, without the long Races
npm run race:chase -- --skip-no-chase      # without the runs that switch chasing off
npm run race:chase -- --skip-breakaways    # without the long Races that measure time with a breakaway
```

`--quick` skips both the no-chase runs and the long Races. Confirm any result with the full run.
