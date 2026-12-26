# Post-ride data

Status: approved 2026-12-25. Security review done the same day; the rider agreed to S1 and S2. The rider decided the items marked *(rider)*. Everything else is a proposal.

## Intent

Finishing a Ride should feel rewarding, and the rider should be able to see what they did. *(rider: reward first.)* Strava and TrainingPeaks are the references for data, charts and milestones. *(rider)*

Today the summary shows the game result and Rep, but no charts. The recording is written to a FIT file, which the app never reads back.

## Goals

- Milestones come first, right under the result.
- Each Ride shows its key numbers, charts and a breakdown by Challenge, lap or climb.
- After a Race or Route Ride, the best lap is compared with the rider's best lap ever on that course. *(rider)*
- Old Rides open with the numbers and charts they had on the day.
- The Records Hall shows progress over time.

## Non-goals

- A fitness, fatigue and form chart. It needs weeks of data and misses outdoor rides.
- Heart rate zones, which need a maximum heart rate the app doesn't ask for.
- Changing FTP automatically, which the PRD rules out.
- Uploading to Strava or TrainingPeaks.
- Rep for milestones.

## Anti-goals

- A milestone on every Ride. If nothing special happened, the panel is absent.
- Pad watts in any chart, total or record. They are made up.
- Lowering a target or distracting the rider during a Challenge (ADR 0001).

## The summary

From top to bottom, for every Ride type:

1. **Result:** the title and one line of detail, as now.
2. **Milestones:** up to three, with "Show all" if there are more.
3. **Rank-up, Offer and FTP result panels:** as now, when there is one.
4. **Best lap:** Races and Route Rides only.
5. **Key numbers:** riding time, average power, weighted power, Intensity, Load and work.
6. **The Ride type's own chart:** see below.
7. **Power and heart rate over time.** Dragging or pointing reads out one moment.
8. **Breakdown table, time in zones and power curve.**
9. **Rep, Rank and Chain:** one row that opens today's full breakdown.
10. **Export, Race again and Home:** as now.

| Ride type | Own chart | Breakdown |
| --- | --- | --- |
| Structured Ride | Power against the Plan, Challenges shaded | Each Challenge: Plan, average watts, heart rate, Grade |
| Race | Gap to the leader, with your Attacks, rivals' Attacks, Cards and Spills marked | Each lap: time, average watts, place |
| Route Ride | Elevation and speed, with Speed Traps and Spills marked | Each lap, then each climb against its best |
| Ramp Test | Power against each step | None |

For a structured Ride and a Ramp Test, the own chart is the power chart, so it appears once. Without a heart rate strap, heart rate is left out. On the pads, the summary shows the result, lap times and Rep only.

## Best lap against best ever

**What is compared.** The fastest lap of this Ride against the fastest lap on that course before this Ride. Both Races and Route Rides count, including Time Trials. The panel says when and how the old best was set, because a Race lap can have a Draft.

**What it shows**

- Both lap times and the difference. A new best says so, and is also a milestone.
- A chart of the time gap at each point of the lap: above the line is ahead, below is behind. The road's elevation is underneath.
- The stretch where the rider gained most and the one where they lost most.
- Average watts, average speed and average heart rate for both laps.
- If the best ever came from a Race and this was a solo Route Ride, one extra line compares it with the best solo lap.

**Rules**

- Only finished Rides on a trainer set a best. A Ride that was quit still compares the laps it completed.
- On a Route that is not a loop, the lap is the whole Route.
- The first lap of a Race or Route Ride counts, though it starts from a standstill. The Records Hall counts it today.
- The first time on a course there is nothing to compare, so the panel shows the lap time and "First time here".
- If only the old lap's time is known, the panel shows the difference without the chart.
- If the course's road has changed since, the old lap is not used.

**What has to change.** The Ghost already keeps a trace of the best solo rolling lap, but it can't do this job alone. It leaves out Races and first laps, and it is replaced as soon as the rider beats it. So:

- Every Race and Route Ride traces its laps with time, distance, watts, speed and heart rate.
- Each Ride's history entry saves its best lap time, whether it was solo, and a fingerprint of the road. Its chart file holds that lap's trace.
- The best lap ever is looked up from earlier Rides in the history, so there is no separate record to go stale. *(Changed by the security review.)*
- The Ghost itself does not change. An existing trainer Ghost supplies the first solo trace.
- The Records Hall changes to the same rules, so both places name the same best lap. Today it leaves out Time Trial laps and counts laps ridden on the pads. Best laps set on the pads will disappear from it.

## Milestones

Shown in this order, and saved with the Ride as they stood that day:

1. Best lap ever, best Route time.
2. All-time best power for 5 s, 15 s, 1, 5, 10 or 20 min.
3. First Boss win at a Depth, first Race win on a course.
4. Best power in 90 days.
5. Longest Ride.
6. Totals: 10, 25, 50 and 100 Rides, then every 50. 100, 250, 500 and 1,000 km, then every 1,000.
7. Weekly Chain goal met.

Power counts once three trainer Rides are saved, so the first Ride doesn't set six records. If several power bests fall in one Ride, only the one with the biggest improvement takes a top place. Each milestone names the old value or date.

## How the numbers work

| Name in the app | Meaning |
| --- | --- |
| Weighted power | 30-second rolling average, to the fourth power, averaged, then the fourth root. Hidden under 10 minutes. |
| Intensity | Weighted power as a share of FTP |
| Load | Hours × Intensity² × 100. One hour at FTP is 100. |
| Zones | Split at 55, 75, 90, 105 and 120% of FTP |
| Power curve | Best average for each duration, never across a pause or lost connection |

TrainingPeaks calls the first three Normalized Power, IF and TSS. The app uses its own names, because those may be trademarks.

All of them use the FTP saved with the Ride. Riding time leaves out pauses.

## During the Ride

**Recording**

- **Heart rate** goes into every trainer sample. Today it never reaches the recording, so FIT exports lack it too.
- **Target watts** are saved each second in structured Rides and Ramp Tests.
- **Moments** are saved as they happen: Challenges, laps, Attacks, Cards, Shortcuts, Speed Traps and Spills.
- **Race place and gap to the leader** are saved each second, and **elevation** on Routes.
- **FTP and weight** are saved with the Ride.

**On screen**

- **Race:** watts and heart rate join Position and Lap in the top row.
- **Route Ride:** heart rate joins the distance chip, as in a structured Ride. The top row is already full.
- **Lap banner:** the Race's banner adds average watts and the difference from the best lap. Route Rides with laps get the same banner. Both follow the rider's lap time setting.
- **Best-power callout:** four seconds, for 1 minute or longer, once the effort is over. In a structured Ride it waits for Recovery. A Speed Trap warning always wins the space.

Heart rate takes no space without a reading.

## The Records Hall

- **Weekly Load** for the last eight weeks.
- **Best power** for each duration, over 90 days and all time.
- **Best laps**, by the rules above.
- **Totals** for this month and this year.
- **Next milestones:** the nearest distance and Ride count.

Every record opens the Ride that set it.

## Approaches

**Where chart data lives**

- **A. Read the FIT file back.** No new file, but it has no targets, moments or Race gaps.
- **B. A chart file beside the FIT file, and small totals in the history entry. My pick.** Lists stay quick and charts load when a Ride opens. It adds a second file to look after.
- **C. Everything in the history entry.** Simplest, but a browser gives that storage only about 5 MB, which long Rides would fill.

**How charts are drawn**

- **A. Plain views, as the course map does. My pick.** No new dependency, and the same on phone and web. Lines are thinned to about 150 points.
- **B. An SVG library.** Smoother shapes, but it adds a native dependency and needs new app builds.

## Old Rides and backups

- Old Rides with a FIT file get their power bests filled in once, in the background. They have no saved FTP, so they get no Load or zones.
- Old Rides without a FIT file keep today's summary.
- Chart files, which hold the lap traces, are not in the Backup, like FIT files. The totals, milestones and best lap times are in it.
- A restored Ride without its chart file shows its numbers and says the charts aren't on this device.
- Deleting a Ride's FIT file during a restore also deletes its chart file.

## Security review

Reviewed 2026-12-25 against the code this design touches. The app sends no Ride data anywhere, and this design adds no network access or dependency. Trainers, heart rate straps, Backup files and stored files are all treated as untrusted input.

### Decided by the rider

- **S1. Heart rate files can reach the phone's cloud backup.** Ride files are in the phone's document folder. Nothing excludes them from iCloud, and Android's app backup is on by default. So "stays on the device" would not be true. Apple's guideline 5.1.3 also says apps may not store personal health information in iCloud, though whether it covers device backups is unclear. **Decided:** exclude the Ride files on both systems. An iPhone loses little, because the Ride history itself is already excluded and the files can't be opened without it. It needs a small native change and a new app build.
- **S2. A rider can't delete a Ride.** Resetting the save keeps Ride history, so heart rate data could only be removed by deleting the app or clearing site data. **Decided:** add "Delete this Ride" with a confirmation. It removes the entry, FIT file and chart file. Rep and the Chain stay.

### Requirements

| # | Risk | Required |
| --- | --- | --- |
| R1 | **High.** One bad sensor reading loses the whole FIT file. The encoder rejects heart rate or cadence above 254, but a strap can report 65,535 and a trainer's cadence can reach 32,767. Cadence can cause this today; saving heart rate would add a second way. | Check each reading before recording it. Heart rate outside 30–250 bpm and cadence above 254 rpm are saved as missing. The rest of the sample is kept. |
| R2 | **Medium.** A power spike sets a record that can never be beaten. | Readings above 2,500 W don't count toward bests, milestones or Load. The raw value stays in the FIT file. |
| R3 | **Medium.** A Ride with a value the Backup reader rejects is left out of the Backup. | New fields are optional, checked against limits and created within those limits. Each Ride type is tested from finish to Backup to restore. |
| R4 | **Medium.** After a restore, a separate best-lap record would describe laps from the replaced history. | Look best laps up from the history, as the design now does. |
| R5 | **Medium.** A Backup could name any file as a Ride's chart file. | The chart file's name is made from the Ride's id and never read from the Backup. The file holds the same id, and is ignored if they differ. |
| R6 | **Medium.** A damaged or huge chart file could freeze or crash the summary. | Read it with the Backup's parsers, with limits on file size and on list length. If it fails, show the numbers without charts. |
| R7 | **Medium.** The FIT reader for old Rides could hang on a damaged file. | It accepts only the format this app writes, checks length and checksum first, and handles one file at a time. A file that fails is skipped and not tried again. |
| R8 | **Low.** Full storage could lose the Ride as well as its charts. | Save the FIT file and entry first and the chart file last. A failed chart file never stops the others. |
| R9 | **Low.** Exports will start to include heart rate, and riders share FIT files. | Say so beside the export button when the Ride has heart rate. The history entry and Backup hold no heart rate at all, and the Backup screen says a Backup holds weight. |
| R10 | **Low.** On phones, exporting from the summary leaves a copy of the FIT file in the cache. | Clear old export copies at the next export or app start. |

### Accepted

- A rider can edit their own Backup to fake records. Nobody else sees them and they earn no Rep.
- The dependency check reports three moderate advisories in Expo's build tools. They were there before this design, and the suggested fix would downgrade Expo.

### Outcome

No finding blocks the design. Coding can start, with S1, S2 and R1 to R10 as acceptance checks. R1 goes first.

## Build order

1. **Recording:** heart rate, targets, moments, lap traces, chart files, Backup fields and the security requirements below. It goes first because data not recorded can't be recovered.
2. **Summaries:** milestones, best lap comparison, charts and filling in old Rides.
3. **Records Hall and on-screen changes.**

Each is its own pull request, with before and after images for screens.

## Acceptance checks

- A trainer Ride with a strap exports a FIT file that contains heart rate.
- One hour held at FTP gives a Load of 100.
- A pause or lost connection never creates or raises a power best.
- Beating the best lap compares it with the old best, both at the finish and later from Ride history.
- A Race lap can beat a Route Ride lap on the same course, and the reverse.
- A heart rate of 300 or a cadence of 300 leaves a FIT file with every other reading in it.
- A pad Ride changes no best, total or milestone.
- Changing FTP later doesn't change an old Ride's numbers.
- Rides and Backups from before this change still open.

## Left to the builder

- Chart sizes, spacing and exact wording within the design system.
- How a climb is found. Start with 300 m or more averaging at least 3%.
- The chart file's format, and the length of a "stretch" in the lap comparison.
- Glossary entries for Load, Intensity, Weighted power, Milestone and Best lap.
