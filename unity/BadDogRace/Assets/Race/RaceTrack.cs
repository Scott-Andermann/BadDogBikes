using System;
using System.Linq;
using UnityEngine;

/// The Furnace District track: model plus the main racing line and Shortcut paths from racing-line.json.
public class RaceTrack
{
    [Serializable] class Line { public float lengthMeters; public Vec[] points; public Cut[] shortcuts; }
    [Serializable] class Cut { public string id; public float entryMeters; public float exitMeters; public float lengthMeters; public float gateMeters; public Vec[] points; }
    // JsonUtility can't read nested arrays, so points are re-shaped to objects before parsing.
    [Serializable] class Vec { public float x, y, z; }

    public SplinePath Main { get; }
    public SplinePath[] Shortcuts { get; }
    public float[] ShortcutEntry { get; }
    public float[] ShortcutExit { get; }
    /// Where each Shortcut has fully left the road, in meters along it.
    public float[] ShortcutGate { get; }
    /// The Dog's line, in meters right of the road's centre. Shortcuts start and end on it.
    public const float DogLane = 1.4f;

    public RaceTrack(string json)
    {
        var line = JsonUtility.FromJson<Line>(Reshape(json));
        Main = new SplinePath(line.points.Select(ToUnity).ToArray(), closed: true);
        Shortcuts = line.shortcuts.Select(c => new SplinePath(c.points.Select(ToUnity).ToArray(), closed: false)).ToArray();
        ShortcutEntry = line.shortcuts.Select(c => c.entryMeters).ToArray();
        ShortcutExit = line.shortcuts.Select(c => c.exitMeters).ToArray();
        ShortcutGate = line.shortcuts.Select(c => c.gateMeters).ToArray();
    }

    /// How far along Shortcut `index` a Dog riding it is, or -1 while it is still on the main road.
    public float LaneMeters(int index, float dogMeters)
    {
        if (index < 0 || index >= Shortcuts.Length) return -1f;
        var k = (Mathf.Repeat(dogMeters, Main.Length) - ShortcutEntry[index]) / (ShortcutExit[index] - ShortcutEntry[index]);
        return k >= 0f && k <= 1f ? k * Shortcuts[index].Length : -1f;
    }

    /// The Dog's pose `lead` meters ahead of its place in the frame, on whichever road it is riding.
    public Pose DogPose(RaceFrame f, float lead = 0f)
    {
        var lane = f.shortcut == "riding" ? LaneMeters(f.shortcutIndex, f.dogMeters + lead) : -1f;
        return lane >= 0f ? Shortcuts[f.shortcutIndex].PoseAt(lane) : Offset(Main.PoseAt(f.dogMeters + lead), DogLane);
    }

    public static Pose Offset(Pose p, float right) => new Pose(p.position + p.rotation * Vector3.right * right, p.rotation);

    /// Blender (x, y, z), Z up → Unity (-x, z, -y), Y up. Verified against the rl_check empties in track.fbx.
    static Vector3 ToUnity(Vec v) => new Vector3(-v.x, v.z, -v.y);

    static string Reshape(string json) =>
        System.Text.RegularExpressions.Regex.Replace(json,
            @"\[\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)\s*\]",
            "{\"x\":$1,\"y\":$2,\"z\":$3}");
}
