# Coding standards

Read this when reviewing a change. These are the judgement calls a linter can't make: check the change against every one. Words with a capital, such as Ride and Load, are defined in [GLOSSARY.md](GLOSSARY.md).

## Review

- A breach of an approved spec or security requirement is at least Important. Before reviewing, get the list: the issue, its approved plan and the security requirements. If you were not given it, ask.

## Stored data

- One unreadable file or entry never stops the others from being processed. Catch per item, as `loadRides` does.
- A failed delete is reported to the rider and tried again. Ride files go through `expectRemoval` and `removeFiles` in [rideHistory.ts](src/app/rideHistory.ts), which retry at the next launch. Call `removeFiles` inside a turn, and tell the rider when it reports files left behind.
- A save that fails part-way leaves no files that nothing refers to. Think about a half-written file, and the app closing between two writes: `store` in [rideHistory.ts](src/app/rideHistory.ts) does not cover either yet.

## Bests and totals

- Every "best" claim uses the shared rules in [milestones.ts](src/app/milestones.ts). For a best lap that is `fastestLap` in [bestLap.ts](src/app/bestLap.ts), which milestones use too.
- Rides on the pads never count toward a best, total or Load: pad watts are made up. Filter with `onTrainer`. The weekly Chain goal is the one exception. Race wins and podiums, Boss clears and the Route best on the setup screen still count them today; whether they should is an open question in #154, so a change may neither add to that list nor quietly settle it.
