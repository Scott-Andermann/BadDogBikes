# Route Rides use the road and the clock

A Route Ride is a timed effort, from start to finish or for a chosen number of Laps when the Route is a loop. The rider chooses how hard to ride. The Route has hills, Speed Traps and a finish line. A Route Ride has no Plan, so the Plan floor in [ADR 0001](0001-game-never-compromises-the-workout.md) applies to structured Rides in Regions.

Speed in a Route Ride uses power, rider and bike mass, slope, rolling resistance, air resistance and momentum. Cadence is displayed independently. Regions use the Plan-relative speed rule in [ADR 0006](0006-speed-from-watts-and-slope.md). This keeps the physics of real climbs and descents separate from the pacing of Region Challenges.

A Speed Trap is judged once per Lap, by the speed at the corner's entry. It was first judged anywhere in the Braking Zone, so a trap could clear 90 m before its corner and the rider could speed up again unpunished. Crossing into the corner more than 1 km/h over the target causes a Spill. Every number of Laps has its own best time.

Since 2026-12-22 a rider over the limit can be lucky and keep their speed: 85% just over it, falling evenly to none at 16 km/h over (`holdChance`). Without luck, the Spill below follows. Each corner's luck comes from the Ride's seed, the trap and the lap, so the same Ride always replays the same way. Rivals have the same odds.

The rider fishtails up to 6 km/h over the target, spins out up to 12, and wipes out up to 20. Over 20 causes a wipeout and a flat tire or dropped chain. The repair takes 15 seconds with the pedals still and pauses if the rider pedals again. The trainer goes to a flat slope during a Spill, including during Autopilot. Saved results from earlier rides retain the time penalties included in their recorded times.

Braking starts where the rider's own speed and the slope require it. With close corners that can be before the painted zone, or even in the corner before. From there, easing off the pedals applies simulated braking. It ramps up over 1.5 seconds, replaces the road's slope, slows the Dog to the target and holds it there until the corner.

### Trying a brake that waits for the rider

"Brake only when I ease off" in Settings is a trial, off by default. On a trainer the brake then stays off until the rider drops below 50% FTP past the braking point, and lets go again if they push at FTP or more. In between nothing changes, as the steep slope raises the watts of legs that keep turning. Easing off late means entering fast. During Autopilot, which holds the watts, the brake comes on by itself. The pads have always worked this way. Keep one of the two once both have been ridden.

### Where the braking numbers come from

They follow tests of a Wahoo KICKR CORE in the wattsUp project (`docs/research/ftms-trainer-response.md`, 2026-08-02), so the brake is no stronger than a trainer's:

- Coasting from 28 to 7 km/h took about 20 s at 0% and 10 s at 6%: 0.29 and 0.58 m/s². In a straight line that puts 15%, the steepest slope we send, at 1.0 m/s². Pedaling through 14% shed 12 to 16 km/h in 6 s, which agrees once the delay is taken off. `brakeDecel` is 1.0, and the braking point is planned with it. The brake used to be 1.8, which no measured setting reached.
- A change of slope took 1.7 s to reach the watts (0.7 to 1.8 s), and 2.3 s at the median to be felt. `brakeReactSeconds` is 2.5, which covers that or a rider who lets go a second late.

This is one belt-driven trainer, and 15% is extrapolated from 6%. Other trainers will differ.

A banner hangs over each corner's entry with the target on it. It is dim until the warning, amber while the rider is too fast, red once they have to ease off, and green once they are slow enough. Beside the number, a symbol says the same without color: down arrows, a square, a check mark, or a cross after a Spill. Nothing on it flashes. Riding under it sets off a green burst for a cleared trap or a red one for a Spill. The app sends each rider's Spill and the banner state. Unity draws the poses and uses gentler movement with Reduce Motion.

Spinouts and wipeouts turn into the bend and slide toward its outside shoulder. Each Spill keeps the corner that started it, so the pose keeps its direction as the rider slides. The camera moves part of the way with the Dog, short of the posts of the sign, and never looks far enough away from it to lose it. It used to follow only the road, and lost the Dog for about 2 s on Sizzle's tightest corner.

The braking point moves with the rider's speed, so it isn't part of the track model. Unity turns the road surface red and ridged from the rider's own braking point to the corner, so where the red starts is where to ease off (`TrapSign.brake`, `BrakeSurface.cs`). It grows out from the corner when the warning starts, reaches back at most 150 m and never into the corner before. Once the rider reaches it or is slow enough, it stays as it is until they are through the corner, as the banner already says how they are doing. A rider who is never too fast sees none. Rows of flags beside the road came first and were replaced by this.

With "Braking prompts" on in Settings (off by default), one card high on the screen, near the road ahead, carries the whole trap: the warning with the target speed, the last five seconds to the braking point, "stop pedaling", and that the rider is slow enough (`trapCard`). Each has its own words, symbol and color. The result gets its own badge under the card, so it never hides the warning for a trap close behind, even while the Dog still slides. Only a repair comes before that warning: the Dog is standing still and the rider has to keep their legs still. On a phone held upright the card covers the minimap while it shows, and in a Race the standings move below it.

A buzz would not be felt, as the phone is on the bike, so sounds say it too (`trapCues`). Each of the rider's traps has one sound when its warning starts and one for the result; the warning is softer when the rider is already slow enough. A trap the rider slides through during a Spill has only the result. Rivals make no sound. The sounds mix with the rider's music and follow the iPhone's Silent Mode. The Speed Trap sounds switch in Settings and in the pause menu mutes them, and Settings has the volume. A sound that can't play at its moment, during a pause or a phone call, is dropped, not saved up.

While voice commands listen, iOS lets sound through in Silent Mode. The app then checks Silent Mode itself by timing a silent system sound (`modules/silent-mode`), since iOS has no call that tells it. That switch is the sure way to mute.

## Racing on a Route

A Race can be held on a Route. All racers get its slopes and Speed Traps, weigh the same and share the rider's FTP, so equal effort is equal speed. NPCs ease off at the braking point, hold the target, and now and then brake late and spill. A rider in a Spill gives no Draft and riders can pass freely. NPCs choose moves with the tactics tuned on the flat Region tracks, by seeing distances and speeds scaled to those (`flatView`).

The first rider across the line wins. When the rider finishes, the Race is run on for everyone else to find their finish times. Cards change what watts are worth instead of setting a speed. A trainer is sent the slope of the road, up to 15%.

### Braking on a trainer

Since 2026-12-20 the rider's Rig sets the brake in a Race, from 10% to 15%, and raises their corner speeds by up to 10% ([race traits](../superpowers/specs/2026-12-20-race-traits-design.md)). The Dog slows by the same slope the trainer gets. On a climb steeper than the brake, the trainer keeps the climb. The numbers below are for the full 15%, which Route Rides always have. Rivals get theirs from their gear.

For a Speed Trap the trainer gets 15% instead of the road's slope (`wallUp`), so the wheel slows along with the Dog. It is the steepest slope whatever the road does, and it goes over Autopilot's fixed power too. wattsUp uses the same idea at 14%.

- It is sent 1 s before the braking point, as a change of slope takes 1.7 s to arrive and the Dog's own brake takes 1.5 s to ramp up.
- It is dropped 2.3 s before the Dog should reach the target, the median time the trainer took to let go. Slowing briefer than that gets no wall.
- It goes up once per corner. After the target is reached, pedaling speeds up the wheel and the Dog again.

Pedaling can't cancel this brake as it does on the pads, because the wheel slows anyway. The rider's watts push against it, and the speed left at corner entry determines the Spill. The lead times are the medians of one trainer and have not been tried in a Race yet.

## Braking without a trainer

The rest of this section is about Route Rides and the pads in a Race. Riding without a trainer is for development only ([#179](https://github.com/Scott-Andermann/BadDogBikes/issues/179)): preview and production builds always need one. In a development build, or a web export made with `EXPO_PUBLIC_PADS=1`, Route Rides can take their watts from the on-screen PEDAL and PUSH pads. No trainer is connected to them, so no resistance is felt. The brake slows the Dog only while the pads are released: PEDAL holds 75% FTP, and 50% or more cancels the brake. Keeping PEDAL down through a trap therefore looks as if braking does nothing. Let go at "Stop pedaling" to see it work.

To feel the braking, ride the Route as a Race with a trainer.
