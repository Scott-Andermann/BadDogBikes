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

- Trace the Race it names before touching a limit. The limits sit just above what the sim did on 2026-12-22.
- A new riding pattern or tactic that could strand someone needs its own entry in `pedaling` or `limits`, in `tooling/race-sweep.js`.
- It checks behaviour on the road, not win rates. Those are in [race-field-size.md](race-field-size.md).

## Known failure

With `--seeds 15`, one Race fails: Lighthouse Road, ten riders, easy then hard, seed 7. A rival stays in the passing line at the pack's pace and holds the Dog there for 66 s. The file beside them is full, and the empty one is on the far side.
