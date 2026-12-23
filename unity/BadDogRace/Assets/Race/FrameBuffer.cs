using System.Collections.Generic;
using UnityEngine;

/// Smooths 10 Hz frames into per-render-frame state by sampling slightly in the past. The delay is longer
/// than one frame gap and a step of lateness, so a late message doesn't stall the Dog.
/// Frames are spaced by the app's clock (`at`), not by when they arrived: the app's timer runs unevenly, and one
/// frame may carry two steps of riding. Frames without it are spaced by arrival.
public class FrameBuffer
{
    /// How quickly the gap between the app's clock and ours is learned. Small, so one late frame barely moves it.
    const double Learn = 0.02;
    /// A gap this far from the learned one means the app's clock restarted or stopped for a while.
    const double Resync = 0.5;

    readonly float delay;
    readonly List<(double at, RaceFrame frame)> frames = new();
    double offset; // our time minus the app's; 0 for frames without `at`
    bool timed;
    bool rideStarted;

    public FrameBuffer(float delay) { this.delay = delay; }

    public bool HasFrame => frames.Count > 0;

    public bool ReduceMotion(bool previewPreference) =>
        HasFrame ? frames[frames.Count - 1].frame.reducedMotion : rideStarted || previewPreference;

    public void BeginRide()
    {
        frames.Clear();
        rideStarted = true;
    }

    public void Push(RaceFrame frame, float receivedAt)
    {
        var stamped = frame.at > 0;
        var at = stamped ? frame.at : receivedAt;
        var gap = receivedAt - at;
        var last = frames.Count - 1;
        if (last < 0 || stamped != timed || (stamped && (at < frames[last].at || System.Math.Abs(gap - offset) > Resync)))
        {
            frames.Clear();
            offset = gap;
            timed = stamped;
        }
        else if (stamped && at == frames[last].at)
        {
            frames[last] = (at, frame);
            return;
        }
        // Later than playback could wait for: start waiting that long now, rather than run dry for seconds.
        else if (gap - offset > delay) offset = gap - delay / 2;
        else offset += (gap - offset) * Learn;
        frames.Add((at, frame));
        if (frames.Count > 16) frames.RemoveAt(0);
    }

    public RaceFrame Sample(float now)
    {
        var frame = SamplePose(now);
        frame.reducedMotion = ReduceMotion(false);
        return frame;
    }

    RaceFrame SamplePose(float now)
    {
        var t = now - delay - offset;
        var next = frames.FindIndex(x => x.at > t);
        if (next < 0) return frames[frames.Count - 1].frame;
        if (next == 0) return frames[0].frame;
        var (ta, a) = frames[next - 1];
        var (tb, b) = frames[next];
        var k = Mathf.Clamp01((float)((t - ta) / (tb - ta)));
        var f = b;
        f.dogMeters = Mathf.Lerp(a.dogMeters, b.dogMeters, k);
        if (a.hasGhost && b.hasGhost) f.ghostMeters = Mathf.Lerp(a.ghostMeters, b.ghostMeters, k);
        if (a.hasLateral && b.hasLateral) f.lateral = Mathf.Lerp(a.lateral, b.lateral, k);
        if (b.rivals != null && a.rivals != null && a.rivals.Length == b.rivals.Length)
        {
            f.rivals = (RivalFrame[])b.rivals.Clone(); // the buffered frame must stay as it was sent
            for (var i = 0; i < f.rivals.Length; i++)
            {
                var before = a.rivals[i];
                var after = b.rivals[i];
                f.rivals[i].meters = Mathf.Lerp(before.meters, after.meters, k);
                if (a.hasLateral && b.hasLateral) f.rivals[i].lateral = Mathf.Lerp(before.lateral, after.lateral, k);
                f.rivals[i].spillTrap = before.spillTrap;
                (f.rivals[i].spill, f.rivals[i].spillAge, f.rivals[i].spillRepair) =
                    Spill(before.spill, before.spillAge, before.spillRepair, after.spill, after.spillAge, after.spillRepair,
                        before.spillTrap == after.spillTrap, k);
            }
        }
        f.spillTrap = a.spillTrap;
        (f.spill, f.spillAge, f.spillRepair) =
            Spill(a.spill, a.spillAge, a.spillRepair, b.spill, b.spillAge, b.spillRepair, a.spillTrap == b.spillTrap, k);
        f.hasFinish = a.hasFinish;
        f.finishMeters = a.hasFinish && b.hasFinish ? Mathf.Lerp(a.finishMeters, b.finishMeters, k) : a.finishMeters;
        f.finishShortcutIndex = a.finishShortcutIndex;
        f.cadence = Mathf.Lerp(a.cadence, b.cadence, k);
        f.effort = Mathf.Lerp(a.effort, b.effort, k);
        return f;
    }

    static (string, float, float) Spill(string kind, float age, float repair, string next, float nextAge, float nextRepair, bool sameTrap, float k)
    {
        if (sameTrap && kind == next && nextAge >= age)
            return (kind, Mathf.Lerp(age, nextAge, k), Mathf.Lerp(repair, nextRepair, k));
        return (kind, age, repair);
    }
}
