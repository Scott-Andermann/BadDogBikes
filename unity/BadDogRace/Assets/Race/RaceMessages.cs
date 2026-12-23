using System;
using UnityEngine;

/// Parses messages from React Native (src/race/protocol.ts). Unknown or newer messages are ignored.
public static class RaceMessages
{
    /// Must match `v` in src/race/protocol.ts.
    public const int Version = 2;

    [Serializable] public class Part { public string id; public string color; }
    [Serializable] public class Rival { public Part dog; public Part bike; public Part head; public string tint; }
    [Serializable] public class Rig { public int v; public string type; public string track; public bool startsRide; public Part dog, bike, head, neck, trail; public Rival[] rivals; /* a faded copy of this Rig follows the frames' ghost */ public bool ghost; /* report frame times back */ public bool measure; /* share of the posted corner speeds the rider is allowed; 0 when not sent */ public float corner; }
    /// The menu stage: a Rig to show, which part to look at, how far the player turned it, the share of the view covered at the top and bottom, the signature move, and a counter that plays it when it changes.
    [Serializable] public class Stage { public int v; public string type; public Part dog, bike, head, neck, trail; public string focus, signature; public float yaw, top, bottom; public int move; public bool reducedMotion; }
    [Serializable] class Envelope { public int v; public string type; }

    public static event Action<Rig> RigReceived;
    public static event Action<RaceFrame> FrameReceived;
    public static event Action<Stage> StageReceived;
    /// A message for the app. The bridge passes it on.
    public static event Action<string> Outgoing;
    public static void Post(string json) => Outgoing?.Invoke(json);

    public static void Receive(string json)
    {
        Envelope env;
        try { env = JsonUtility.FromJson<Envelope>(json); } catch { return; }
        if (env == null || env.v != Version) return;
        if (env.type == "rig") RigReceived?.Invoke(JsonUtility.FromJson<Rig>(json));
        else if (env.type == "stage") StageReceived?.Invoke(JsonUtility.FromJson<Stage>(json));
        else if (env.type == "frame") FrameReceived?.Invoke(JsonUtility.FromJson<RaceFrame>(json));
    }

    public static bool IsSet(Part p) => p != null && !string.IsNullOrEmpty(p.id);

    public static Color ColorOf(Part p, Color fallback) =>
        IsSet(p) && ColorUtility.TryParseHtmlString(p.color, out var c) ? c : fallback;
}
