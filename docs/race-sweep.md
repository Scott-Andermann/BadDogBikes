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

All are ten riders, and each is the Dog held up, with wheels ahead of it in the files it could use.

- With the default seeds, none fails. None holds the Dog up more than 24 s longer than single file.
- With `--seeds 15`, four fail, all easy then hard: flat 6 m seed 4 holds the Dog up for 73 s and seed 10 for 69 s, and Rattlesnake seed 4 for 75 s and seed 6 for 72 s.
- Over `--seeds 40` (5,280 Races), eleven fail: those four, flat 6 m seed 39 (69 s), Rattlesnake seed 17 (90 s) and seed 36 (64 s), and Lighthouse Road seed 21 (103 s, easy then hard), seed 23 (100 s, steady), seeds 27 and 37 (70 and 77 s, late start). 21 Races are held up over 30 s.
- On the climbs, part of the cause is NPCs answering Attacks: several covering around the Dog can push it to the outer line, where it sticks behind pulling NPCs. That took the Races held up over 30 s from 10 to 18.
- Ignoring a rider who is slowing as an Attacker (momentum at the foot of a climb) changes which Races hit it. Without that rule, `--seeds 40` has six failures and 18 Races held up over 30 s.
