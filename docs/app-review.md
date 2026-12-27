# App Review without a smart trainer

A reviewer can't start a Ride without a trainer. The plan, from [#180](https://github.com/Scott-Andermann/BadDogBikes/issues/180): send a demo video and review notes, with no demo mode. Apple's pages below were read on 2026-12-27. Read them again before submitting.

This assumes [#179](https://github.com/Scott-Andermann/BadDogBikes/issues/179), which removes Ride without a trainer from preview and production builds. It was not merged when this was written, so check the steps against the build you submit.

## Is a video enough?

Apple accepts one, but does not promise it will be enough.

- The [App Review page](https://developer.apple.com/distribute/app-review/) says: "If features require an environment that is hard to replicate or require specific hardware, be prepared to provide a demo video or the hardware."
- The [Guidelines](https://developer.apple.com/app-store/review/guidelines/) (last updated October 16, 2026) don't mention a video for this. "Before You Submit" asks for "full access to your app", and for "any other hardware or resources that might be needed to review your app".
- The demo mode in [2.1(a)](https://developer.apple.com/app-store/review/guidelines/#app-completeness) stands in for a demo account, when legal or security duties stop you giving one, and needs "prior approval by Apple". This app has no login, so that rule does not require one.
- [2.3.1(a)](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata) says new features must be described in the review notes "and accessible for review". A reviewer with no trainer only sees the Rides on video, so Apple may still ask for more.

Neither page says it prefers a video, hardware or a demo mode.

## TestFlight comes first

Internal testers are App Store Connect users. External testers need TestFlight App Review:

- "When you add the first build of your app to a group, the build gets sent to App Review to make sure it follows the App Review Guidelines." Later builds may not need a full review ([TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview)).
- [2.2](https://developer.apple.com/app-store/review/guidelines/#beta-testing) says a TestFlight app "should comply with the App Review Guidelines", so send the video for this review too.

Fill in before submitting:

| Field | Value |
| --- | --- |
| Beta App Description (required) | `Indoor cycling game for Bluetooth FTMS smart trainers. Ride a training plan, race rivals and ride imported roads as a dog on a bike. A compatible trainer is required to ride.` |
| Feedback Email | `[EMAIL]` |
| Contact name, phone, email | `[NAME]`, `[PHONE]`, `[EMAIL]` |
| Sign-in required | No. The app has no accounts. |
| Review notes | The notes below |
| What to Test | `Pair your trainer in Settings, then try a Race, a Route Ride and a Training Ride. Tell us if the resistance does not follow the screen.` |

Sources: [provide test information](https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-test-information), [invite external testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers), and the fields of a [beta review record](https://developer.apple.com/documentation/appstoreconnectapi/betaappreviewdetail). Those fields include no file attachment, so put a video link in the notes.

## Review notes

Paste into App Review Information → Notes. The App Store limit is [4000 bytes](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information#app-review-information), and TestFlight's is [4,000 characters](https://developer.apple.com/documentation/appstoreconnectapi/betaappreviewdetail/attributes-data.dictionary). This text is plain ASCII, about 2,000 of each.

Replace the bracketed parts in App Store Connect only. Never commit the video, its link, contact details or account details: the repo is public, and anyone with an unlisted link can watch.

```text
HARDWARE NEEDED TO RIDE
Bad Dog Bikes is a game played by pedaling a stationary bike on a smart trainer. Riding needs a trainer that uses Bluetooth Low Energy FTMS (Fitness Machine Service) and supports both target power and indoor bike simulation. Without one, no ride can be started. This is intended: the rider's power is the game input.

DEMO VIDEO
[VIDEO LINK]
It shows this build on an iPhone with a [TRAINER MODEL] trainer: pairing, a Race, a Training Ride, a Route Ride and an FTP Test, with the resistance changing, and the summary after a ride.

NO SIGN-IN
There are no accounts, purchases or ads. A heart rate strap is optional.

WHAT YOU CAN CHECK WITHOUT A TRAINER
1. On first launch, leave "I know my FTP" selected, type 200, and tap "Save and look around". (FTP is the power in watts a rider can hold for about an hour.)
2. "Garage": the dog, bike and gear.
3. "Ride": choose Training Ride, Race or Route Ride to see tracks, ride lengths, the training plan and race options. "Start Ride" (for a Race, the "Race" button) opens "Connect trainer", where the start button stays disabled until a trainer is connected. "FTP Test" (a fitness test) opens "Connect trainer" right away.
4. "Settings": devices, rider weight, FTP, Chain goal and race options.
5. "Records Hall": progress and ride history, empty until a ride is finished.

TO RIDE, IF YOU HAVE A TRAINER
1. Power the trainer and wake it by pedaling. Close other apps connected to it.
2. Tap "Settings". In "Devices", tap "Scan" on the Trainer row and allow Bluetooth.
3. Tap your trainer's name. The row then shows watts and cadence, or "Connected".
4. Tap the back arrow, then "Ride", the "Race" card, and the "Race" button under the track.
5. Pedal. Tap "Skip to the start" to skip the warm-up.
6. To stop, pause, tap "Quit Race", then "Quit Race" again to confirm. A summary opens. Tap "Home" (or "Decide later - Home") to leave it.

PERMISSIONS
Bluetooth connects the trainer and heart rate strap. Microphone and speech recognition are asked for only if you turn on Voice commands, which lets a rider play a card in a Race by saying "play" and the card's name.

CONTACT
We can answer questions or send another video. Use the contact details above.
```

Before pasting, check each step on the submitted build, and remove anything the video does not show.

For the App Store, also attach the video in the Attachment section if it fits. The [App Review page](https://developer.apple.com/distribute/app-review/) names that section only for "partnership documentation or authorization", not for demo videos, and we found no Apple page giving its file types or size limit (**unconfirmed**). Keep the link in the notes either way.

## Shot list

Needs you, an iPhone, a bike and a trainer. Aim for 3 to 5 minutes (our choice, not an Apple rule). Use the exact build you submit, freshly installed. Film the phone and the trainer together, or cut a screen recording together with shots of the bike.

1. The trainer and bike, so it is clear what the hardware is.
2. First launch: FTP, then "Save and look around".
3. Settings → Scan, the Bluetooth prompt, tap the trainer, watts and cadence moving as you pedal.
4. Ride → the Race card. Turn the Track wheel to a track with an "Elevation gain per lap" above 0 m, since the default track is flat and has no corner brakes. Then the Race button, "Skip to the start", and pedaling. Show a climb or a corner brake, and say or caption that the resistance changes.
5. Pause, then Quit Race twice. Hold on the summary for a few seconds, then tap Home.
6. Ride → Training Ride → Start Ride. Pedal through the warm-up (5 or 6 minutes, can't be skipped, so cut it out) until the first Challenge, to show the power target change and the Rival appear. Stop pedaling and pause, to show the app reacting to the trainer. End Ride twice, hold on the summary, then Home.
7. Ride → Route Ride → Start Ride for half a minute. Pause, Quit Ride, hold on the summary, then Home.
8. Ride → FTP Test (the Ramp Test): the start of the warm-up, then cut to the ramp until the power target rises once. The warm-up takes 5 minutes and can't be skipped, so start pedaling and cut it out. Pause, then "Quit without a result".

A summary's button reads "Decide later · Home" when the Ride unlocked something to choose.

Keep out of frame, or blur:

- rider name, weight (Settings shows it under the Devices panel) and heart rate (don't pair a strap);
- phone notifications (turn on Do Not Disturb);
- other Bluetooth devices in the scan list, which shows every nearby device with a name;
- the trainer's serial number or ID suffix, on screen and on the unit;
- faces of bystanders;
- anything that identifies your home: windows, mail, photos, an address.

Watch it once through before uploading it.

## Which trainers work

The app connects only to a trainer that offers the Bluetooth FTMS service (`0x1826`) with bike data, a control point, and both power target and indoor bike simulation ([radio.native.ts](../src/ble/radio.native.ts), [gatt.ts](../src/ble/gatt.ts)). Others get "This device does not support the FTMS power and slope controls required for a Ride." ANT+ only trainers can't connect.

**Unconfirmed:** the repo records no trainer model that this app has been tested with. Name only the one in your video. Hardware checks are still open in [#153](https://github.com/Scott-Andermann/BadDogBikes/issues/153).

## Before the App Store

- [5.1.1(i)](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage): "All apps must include a link to their privacy policy in the App Store Connect metadata field and within the app". The app has no such link yet. The App Review page also asks for a support link.

## When to build a demo mode instead

Build one if:

- App Review asks for a demo mode or the hardware, and [a reply with the video](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/reply-to-app-review-messages) does not settle it; or
- reviews of updates keep stalling on the trainer.

Sending a trainer is the other choice Apple names.

A demo mode must be open about itself. [2.5.19](https://developer.apple.com/app-store/review/guidelines/#software-requirements): "Don't include any hidden, dormant, or undocumented features in your app". If it stands in for full access, [2.1(a)](https://developer.apple.com/app-store/review/guidelines/#app-completeness) also says: "Ensure the demo mode exhibits your app's full features and functionality." So give it a visible button, cover every Ride type, describe it in the review notes, and don't count its Rides toward Rep, records or trophies. Any code or gesture committed to this public repo can be found by anyone, so it is not a secret and can't be the thing that protects the mode.
