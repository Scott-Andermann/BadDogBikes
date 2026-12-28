using System;

/// One other rider, in the order of the rig message's rivals.
[Serializable]
public struct RivalFrame
{
    public float meters;
    public float lateral;
    public float cadence;
    public bool wide;
    /// Share of air drag the Draft saves this rider; 0 when not drafting.
    public float draft;
    public string spill;
    public float spillAge, spillRepair;
    public int spillTrap;
}

/// A lit Speed Trap banner: its place in the track's layout, and "slow", "stop", "ready", "cleared" or "busted".
[Serializable]
public struct TrapSign
{
    public int index;
    public string state;
    /// For the next corner: how many meters before it the rider has to ease off; 0 when they don't have to.
    public float brake;
}

/// One frame of race state from React Native (see src/race/protocol.ts FrameMsg).
[Serializable]
public struct RaceFrame
{
    public string phase;
    /// Ride-clock time in seconds when these positions were true; 0 when not sent.
    public double at;
    public float dogMeters;
    public bool hasLateral;
    public float lateral;
    public RivalFrame[] rivals;
    /// Race mode: everyone shares the Dog's line at their true distance.
    public bool inLine;
    /// The Dog is out of the line, passing.
    public bool wide;
    /// Share of air drag the Draft saves the Dog; 0 when not drafting.
    public float draft;
    public bool hasFinish;
    public float finishMeters;
    public int finishShortcutIndex;
    /// A Time Trial's ghost, on the same distance scale as dogMeters. Only drawn: nothing on the road reacts to it.
    public bool hasGhost;
    public float ghostMeters;
    public float cadence;
    public float effort;
    public string shortcut;
    public int shortcutIndex;
    /// Speed Trap banners to light; the others stay unlit.
    public TrapSign[] traps;
    public string spill;
    public float spillAge, spillRepair;
    public int spillTrap;
    public bool reducedMotion;
}
