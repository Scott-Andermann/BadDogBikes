using System;
using System.Linq;
using UnityEngine;

/// The Furnace District track: model plus the main racing line and Shortcut paths from racing-line.json.
public class RaceTrack
{
    [Serializable] class Line { public float lengthMeters; public Vec[] points; public Cut[] shortcuts; }
    [Serializable] class Cut { public string id; public float entryMeters; public float exitMeters; public float lengthMeters; public Vec[] points; }
    // JsonUtility can't read nested arrays, so points are re-shaped to objects before parsing.
    [Serializable] class Vec { public float x, y, z; }

    public SplinePath Main { get; }
    public SplinePath[] Shortcuts { get; }
    public float[] ShortcutEntry { get; }
    public float[] ShortcutExit { get; }

    public RaceTrack(string json)
    {
        var line = JsonUtility.FromJson<Line>(Reshape(json));
        Main = new SplinePath(line.points.Select(ToUnity).ToArray(), closed: true);
        Shortcuts = line.shortcuts.Select(c => new SplinePath(c.points.Select(ToUnity).ToArray(), closed: false)).ToArray();
        ShortcutEntry = line.shortcuts.Select(c => c.entryMeters).ToArray();
        ShortcutExit = line.shortcuts.Select(c => c.exitMeters).ToArray();
    }

    /// Blender (x, y, z), Z up → Unity (-x, z, -y), Y up. Verified against the rl_check empties in track.fbx.
    static Vector3 ToUnity(Vec v) => new Vector3(-v.x, v.z, -v.y);

    static string Reshape(string json) =>
        System.Text.RegularExpressions.Regex.Replace(json,
            @"\[\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)\s*\]",
            "{\"x\":$1,\"y\":$2,\"z\":$3}");
}
