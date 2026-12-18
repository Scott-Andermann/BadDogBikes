using System;

/// One frame of race state from React Native (see src/race/protocol.ts FrameMsg).
[Serializable]
public struct RaceFrame
{
    public string phase;
    public float dogMeters;
    public bool hasRival;
    public float rivalMeters;
    public float cadence;
    public float effort;
    public string shortcut;
    public int shortcutIndex;
    public float shortcutMeters;
    public float shortcutRemainingS;
    public bool reducedMotion;
}
