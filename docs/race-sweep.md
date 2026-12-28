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

All are ten riders, and each is the Dog held up. These are as of 2026-12-27, with shared chasing and chasers riding up to their sprint.

- With the default seeds, none fails. None holds the Dog up more than 16 s longer than single file.
- With `--seeds 15`, seven fail. Easy then hard: flat 6 m seed 4 (73 s) and seed 10 (69 s), Caldera seed 8 (62 s), Rattlesnake seed 6 (72 s) and seed 9 (175 s). Late start: Caldera seed 7 (79 s, and 85 s of it beside open road).
- Over `--seeds 40` (5,280 Races), twelve fail: those, flat 6 m seed 39 (69 s), Rattlesnake seed 20 (66 s), and Lighthouse Road seed 23 (97 s, steady), seed 34 (84 s, steady) and seed 37 (76 s, late start). 22 Races are held up over 30 s.
- On the climbs, the Dog is boxed in a bunch that rides at about its speed. In Caldera seed 7 and Rattlesnake seed 9 it sits in a block three files wide while most of the bunch is sitting in.

## The chase

`npm run race:chase` checks how often a chase catches a rider who is clear, against the targets in [the shared-chasing spec](superpowers/specs/2026-12-27-shared-chasing-design.md). It is not part of `npm run check`, and fails on any target missed, including those the spec records. By default it rides the whole table over 200 seeds. While tuning, ride less:

```sh
npm run race:chase -- --quick --seeds 50   # the four catch cases, chase on: about 5 seconds
npm run race:chase -- --case sitters       # only the cases whose name holds this, without the long Races
npm run race:chase -- --skip-no-chase      # without the runs that switch chasing off
npm run race:chase -- --skip-breakaways    # without the long Races that measure time with a breakaway
```

`--quick` skips both the no-chase runs and the long Races. Confirm any result with the full run.
