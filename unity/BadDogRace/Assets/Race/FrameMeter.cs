using UnityEngine;

/// Counts frame times for the app's Race test mode (src/race/raceMeter.ts), and reports them about once a second.
public class FrameMeter
{
    [System.Serializable] class Report { public int v = RaceMessages.Version; public string type = "perf"; public int frames, late, slow; public float seconds, worstMs; }

    const float LateMs = 20f, SlowMs = 33f;
    Report window = new();

    /// The report to send, when a second is full.
    public string Add(float seconds)
    {
        var ms = seconds * 1000f;
        window.frames++;
        window.seconds += seconds;
        if (ms > LateMs) window.late++;
        if (ms > SlowMs) window.slow++;
        window.worstMs = Mathf.Max(window.worstMs, ms);
        if (window.seconds < 1f) return null;
        var full = JsonUtility.ToJson(window);
        window = new Report();
        return full;
    }
}
