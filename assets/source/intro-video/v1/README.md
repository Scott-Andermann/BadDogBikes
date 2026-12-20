# Blue Hour launch film

From the repository root with Blender 5.3.1 on PATH, run

```sh
blender -b --python-exit-code 1 -P assets/source/intro-video/v1/build.py -- --preview
blender -b --python-exit-code 1 -P assets/source/intro-video/v1/build.py -- --final
```

Preview renders 18 selected frames and writes /tmp/bdb-intro/preview.png. Final renders all 180 frames in EEVEE, saves the animated scene, copies the last source frame as the poster, makes the contact sheet, synthesizes the soundtrack and encodes the movie in Blender's sequencer. The intermediate PNGs and WAV stay in /tmp/bdb-intro. The movie goes to assets/runtime/intro-video/v1/intro.mp4, which src/intro/IntroFilm.tsx plays at launch; its loop point (5 s) is set in src/intro/introTiming.ts. Run one build at a time. The saved scene precedes encoding and contains no external media dependencies. Use the script for audio and delivery.

The riders kit loads the latest source revisions. This build used Terrier v4, Greyhound v4, Husky v3 and Corgi v2, respectively on Coral BMX, Paper Fixie, Violet Aero and Tangerine Trials, with Red Bandana v3 on the Terrier. Original pedal and crank actions repeat through NLA strips. The Corgi plays both at double speed.

The garage comes from the geometry section of kennel-garage v1 with separate shutter, paw and string light groups. A doorway is cut in its back wall so the pack can ride in from the street. From frame 127 the camera copies the app's stage camera (KennelStage.cs), placed where Home shows the stage on a 393 x 852 pt phone. The film ends on the empty stand, because the player may have picked any Dog. Blue Hour's palette and shop lighting informed a short procedural street built for these camera angles. The full harbor track is not imported. The opening cloth is a separate curved wipe. Cel shading uses stepped normal lighting and a view-dependent plum and cyan edge. The last 30 frames loop the string lights.
