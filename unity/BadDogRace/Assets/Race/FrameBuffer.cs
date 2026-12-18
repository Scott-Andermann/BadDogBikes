using UnityEngine;

/// Smooths 10 Hz frames into per-render-frame state by sampling slightly in the past.
public class FrameBuffer
{
    readonly float delay;
    RaceFrame a, b;
    float ta = float.NegativeInfinity, tb = float.NegativeInfinity;
    int count;

    public FrameBuffer(float delay) { this.delay = delay; }

    public bool HasFrame => count > 0;
    public RaceFrame Latest => b;

    public void Push(RaceFrame frame, float receivedAt)
    {
        a = count == 0 ? frame : b;
        ta = count == 0 ? receivedAt : tb;
        b = frame;
        tb = receivedAt;
        count++;
    }

    public RaceFrame Sample(float now)
    {
        if (count < 2) return b;
        var t = now - delay;
        var span = tb - ta;
        var k = span > 0f ? Mathf.Clamp01((t - ta) / span) : 1f;
        var f = b;
        f.dogMeters = Mathf.Lerp(a.dogMeters, b.dogMeters, k);
        f.rivalMeters = a.hasRival && b.hasRival ? Mathf.Lerp(a.rivalMeters, b.rivalMeters, k) : b.rivalMeters;
        f.shortcutMeters = a.shortcutIndex == b.shortcutIndex ? Mathf.Lerp(a.shortcutMeters, b.shortcutMeters, k) : b.shortcutMeters;
        f.cadence = Mathf.Lerp(a.cadence, b.cadence, k);
        f.effort = Mathf.Lerp(a.effort, b.effort, k);
        return f;
    }
}
