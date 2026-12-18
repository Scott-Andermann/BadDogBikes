using System;
using UnityEngine;

/// Parses messages from React Native (src/race/protocol.ts). Unknown or newer messages are ignored.
public static class RaceMessages
{
    [Serializable] public class Part { public string id; public string color; }
    [Serializable] public class Rival { public Part dog; public Part bike; public string tint; }
    [Serializable] public class Rig { public int v; public string type; public string track; public Part dog, bike, head, neck, trail; public Rival rival; }
    [Serializable] class Envelope { public int v; public string type; }

    public static event Action<Rig> RigReceived;
    public static event Action<RaceFrame> FrameReceived;

    public static void Receive(string json)
    {
        Envelope env;
        try { env = JsonUtility.FromJson<Envelope>(json); } catch { return; }
        if (env == null || env.v != 1) return;
        if (env.type == "rig") RigReceived?.Invoke(JsonUtility.FromJson<Rig>(json));
        else if (env.type == "frame") FrameReceived?.Invoke(ParseFrame(json));
    }

    /// JsonUtility can't read null numbers, so an absent rival becomes hasRival = false.
    public static RaceFrame ParseFrame(string json)
    {
        var noRival = json.Contains("\"rivalMeters\":null");
        var f = JsonUtility.FromJson<RaceFrame>(noRival ? json.Replace("\"rivalMeters\":null", "\"rivalMeters\":0") : json);
        f.hasRival = !noRival;
        return f;
    }

    public static bool IsSet(Part p) => p != null && !string.IsNullOrEmpty(p.id);

    public static Color ColorOf(Part p, Color fallback) =>
        IsSet(p) && ColorUtility.TryParseHtmlString(p.color, out var c) ? c : fallback;
}
