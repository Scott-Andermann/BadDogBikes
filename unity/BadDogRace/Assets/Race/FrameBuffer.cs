using System.Collections.Generic;
using UnityEngine;

/// Smooths 10 Hz frames into per-render-frame state by sampling slightly in the past. The delay is longer
/// than one frame gap, so a late message doesn't stall the Dog.
public class FrameBuffer
{
    readonly float delay;
    bool rideStarted;
    readonly List<(float at, RaceFrame frame)> frames = new();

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
        frames.Add((receivedAt, frame));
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
        var t = now - delay;
        var next = frames.FindIndex(x => x.at > t);
        if (next < 0) return frames[frames.Count - 1].frame;
        if (next == 0) return frames[0].frame;
        var (ta, a) = frames[next - 1];
        var (tb, b) = frames[next];
        var k = Mathf.Clamp01((t - ta) / (tb - ta));
        var f = b;
        f.dogMeters = Mathf.Lerp(a.dogMeters, b.dogMeters, k);
        if (b.rivals != null && a.rivals != null && a.rivals.Length == b.rivals.Length)
        {
            f.rivals = (RivalFrame[])b.rivals.Clone(); // the buffered frame must stay as it was sent
            for (var i = 0; i < f.rivals.Length; i++)
            {
                var before = a.rivals[i];
                var after = b.rivals[i];
                f.rivals[i].meters = Mathf.Lerp(before.meters, after.meters, k);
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
