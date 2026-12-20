using System;

/// One other rider, in the order of the rig message's rivals.
[Serializable]
public struct RivalFrame
{
    public float meters;
    public float cadence;
    public bool wide;
}

/// One frame of race state from React Native (see src/race/protocol.ts FrameMsg).
[Serializable]
public struct RaceFrame
{
    public string phase;
    public float dogMeters;
    public RivalFrame[] rivals;
    /// Race mode: everyone shares the Dog's line at their true distance.
    public bool inLine;
    /// The Dog is out of the line, passing.
    public bool wide;
    public bool hasFinish;
    public float finishMeters;
    public int finishShortcutIndex;
    public float cadence;
    public float effort;
    public string shortcut;
    public int shortcutIndex;
    public bool reducedMotion;
}
