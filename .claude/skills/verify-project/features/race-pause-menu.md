# Race pause menu

Verifies #119 and #118. A web export with the on-screen pads (`npm run web:harness -- --pads`) is enough. The trainer rows need a person and real hardware.

Ride → Race → Sizzle, 2 laps, warm-up on, Race cards on.

## Opening and leaving

1. Press `Esc` in the warm-up, again in the countdown, and again in the Race. Each opens the menu; `Esc` resumes. Switching tabs opens it too.
2. No ✕ and no Difficulty control show on the Race screen.
3. With the menu open, the Race clock and Position do not change.
4. Quit Race asks first. `Esc` or Cancel returns to the menu with the Race still paused. A second `Esc` resumes.
5. Confirm Quit Race: the summary opens. A Race ridden to the line opens it by itself.

6. On the pads the menu says "You are riding on the on-screen pads" and has no Scan button.
7. A Training Ride, a Route Ride and the Ramp Test each still show ✕.

## Difficulty

1. `[` and `]` change the level only while the menu is open. The − and + buttons change it too.
2. In the last minute the menu says the level is locked.

## Settings

1. Change each of Speed Trap sounds, volume, Braking prompts, Voice commands and the lap-time banner, then resume. The Race follows.
2. Reload the page. Settings shows the same values.
3. "Brake only when I ease off" is absent on the pads, and Voice commands is absent with Race cards off.

## Layout

Check 390 × 844 and 844 × 390: Resume and Quit Race show without scrolling, and the rest scrolls.

## Trainer (hardware)

1. Turn the trainer off: the menu says it is disconnected and Resume is disabled. Turn it on again and Resume works, with resistance.
2. On a climb, pause, choose Change, pick the trainer again, resume. The climb's resistance returns.
3. Power, cadence and heart rate stay visible in the menu. There is no "Disconnect trainer".
4. On Sizzle with "Brake only when I ease off" off, pause before a Speed Trap, turn it on and resume, then keep pedaling into the red road: no brake comes until you ease off. Pause, turn it off and resume: the next trap brakes by itself. Restart the app: Settings shows the value you left.

## Test mode

In a build with the Race measuring mode on (`raceLab`), a finished Race shows "Continue to summary", and it opens the summary.
