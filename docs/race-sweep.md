# Race sweep

`npm run race:sweep` rides 360 seeded Races on every wide course, with four and ten riders and six ways of pedaling. It fails if a rider overlaps another, jolts, stops, or gets stuck. CI runs it. It takes about 15 seconds on a Mac.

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

- With the default seeds, none fails. None holds the Dog up more than 21 s longer than single file.
- With `--seeds 15`, three fail, all ten riders, easy then hard: flat 6 m seed 4 holds the Dog up for 73 s and seed 10 for 69 s, and Rattlesnake seed 3 for 93 s. In each there are wheels ahead of the Dog in the files it could use.
- Over `--seeds 40` (5,280 Races), this kind of hold-up also shows at flat 6 m seed 39, Rattlesnake seed 35 and Lighthouse Road seed 38. It is older than NPCs answering Attacks, which moved which seeds hit it and raised the Races held up over 30 s from 10 to 18.
