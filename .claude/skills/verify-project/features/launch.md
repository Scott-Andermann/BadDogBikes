# Launch to placeholder home

Verify [#2](https://github.com/Scott-Andermann/BadDogBikes/issues/2) on the iOS Simulator and Android emulator in separate runs before merging the scaffold PR. Use the branch containing the scaffold and a development build proven to come from that checkout’s revision on each target. Launch requires no trainer or pairing.

1. Check the prerequisites and run the doctor check as described in the [verification skill](../SKILL.md). Before any early exit, follow the skill’s blocked-run steps for the affected platform.
2. For each platform, verify and record the native build and install evidence before opening the app through the skill’s T3 device workflow. Use the selected platform’s app ID from the checkout’s manifest. Always complete the connection check in step 6, including proof that this checkout served the target’s bundle even on automatic reconnect. The development client launcher is an intermediate screen.
3. Inspect a `device_screenshot` for the scaffold’s placeholder home screen. A blank screen, crash, or Metro error overlay blocks that platform’s launch.
4. Save separate results to the ignored local paths `evidence/YYYY-MM-DD-HHMMSS-launch-<platform>.txt` and `evidence/screenshots/YYYY-MM-DD-HHMMSS-launch-home-<platform>.png`, using `ios` or `android`. Record `seed: n/a`. If blocked, record the reason and capture a screenshot when available.
5. Update the platform’s status in the [journey matrix](README.md). Both platforms must show the placeholder home before #2 merges.

Keep app data intact between runs. Follow the skill’s cleanup steps after verification.
