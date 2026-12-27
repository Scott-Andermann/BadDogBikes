using System;
using System.Linq;
using UnityEngine;

/// A track's racing line and Shortcut paths from racing-line.json. Closed tracks are laps, including Routes that loop; open ones run from start to finish.
public class RaceTrack
{
    [Serializable] class Line { public float lengthMeters, widthMeters; public string theme; public Vec[] points, boards; public Cut[] shortcuts; }
    [Serializable] class Cut { public string id; public float entryMeters; public float exitMeters; public float lengthMeters; public float gateMeters; public Vec[] points; }
    // JsonUtility can't read nested arrays, so points are re-shaped to objects before parsing.
    [Serializable] class Vec { public float x, y, z; }

    public SplinePath Main { get; }
    /// False for a Route that ends away from its start: the Dog rides to the finish and stops there.
    public bool Closed { get; }
    /// The look of the track (see RaceTheme). Files written before themes existed use the track's name.
    public string Theme { get; }
    /// The length the file declares; the app and Unity both measure 3D meters along the line.
    public float LengthMeters { get; }
    public SplinePath[] Shortcuts { get; }
    public float[] ShortcutEntry { get; }
    public float[] ShortcutExit { get; }
    /// Where each Shortcut has fully left the road, in meters along it.
    public float[] ShortcutGate { get; }
    /// The Dog's and the Rival's lines, in meters right of the road's centre. Shortcuts start and end on the Dog's.
    /// Both move in with the edges of a narrow track.
    public float DogLane { get; }
    public float RivalLane { get; }
    public float WidthMeters { get; }
    public Vector3[] BoardPositions { get; }

    /// A rider's offset from the Dog's line, kept on the road of a narrow track.
    public float OnRoad(float side)
    {
        var edge = WidthMeters / 2f - 0.45f;
        return Mathf.Clamp(DogLane + side, -edge, edge) - DogLane;
    }

    /// The road width the lanes were laid out for, and of every track whose file gives none.
    const float FullWidth = 12f;

    /// How long an attract loop rests at an open route's finish before starting over.
    const float AttractHold = 20f;

    public RaceTrack(string json, string name = null)
    {
        var line = JsonUtility.FromJson<Line>(Reshape(json));
        var cuts = line.shortcuts ?? new Cut[0];
        Closed = !System.Text.RegularExpressions.Regex.IsMatch(json, "\"closed\"\\s*:\\s*false");
        Theme = string.IsNullOrEmpty(line.theme) ? name : line.theme;
        LengthMeters = line.lengthMeters;
        BoardPositions = Array.ConvertAll(line.boards ?? Array.Empty<Vec>(), ToUnity);
        WidthMeters = line.widthMeters > 0f ? line.widthMeters : FullWidth;
        var narrowing = WidthMeters / FullWidth;
        DogLane = 1.4f * narrowing;
        RivalLane = -2.2f * narrowing;
        Main = new SplinePath(line.points.Select(ToUnity).ToArray(), Closed);
        Shortcuts = cuts.Select(c => new SplinePath(c.points.Select(ToUnity).ToArray(), closed: false)).ToArray();
        ShortcutEntry = cuts.Select(c => c.entryMeters).ToArray();
        ShortcutExit = cuts.Select(c => c.exitMeters).ToArray();
        ShortcutGate = cuts.Select(c => c.gateMeters).ToArray();
    }

    /// Where the attract loop starts: just before the first Shortcut if there is one, else the start line.
    public float AttractStart => Shortcuts.Length > 0 ? ShortcutEntry[0] - 70f : 0f;

    /// An open route's attract ride starts over after a short rest at the finish; laps just keep counting.
    public float AttractLoop(float meters) => !Closed && meters > Main.Length + AttractHold ? AttractStart : meters;

    /// The Shortcut the attract Dog takes at `meters` (always the first, if any), or -1.
    public int AttractShortcut(float meters)
    {
        if (Shortcuts.Length == 0) return -1;
        var here = Closed ? Mathf.Repeat(meters, Main.Length) : meters;
        return here > ShortcutEntry[0] - 60f && here < ShortcutExit[0] ? 0 : -1;
    }

    /// How far along Shortcut `index` a Dog riding it is, or -1 while it is still on the main road.
    public float LaneMeters(int index, float dogMeters)
    {
        if (index < 0 || index >= Shortcuts.Length) return -1f;
        var k = ((Closed ? Mathf.Repeat(dogMeters, Main.Length) : dogMeters) - ShortcutEntry[index]) / (ShortcutExit[index] - ShortcutEntry[index]);
        return k >= 0f && k <= 1f ? k * Shortcuts[index].Length : -1f;
    }

    /// The Dog's pose `lead` meters ahead of its place in the frame, on whichever road it is riding.
    public Pose DogPose(RaceFrame f, float lead = 0f)
    {
        var lane = f.shortcut == "riding" ? LaneMeters(f.shortcutIndex, f.dogMeters + lead) : -1f;
        return lane >= 0f ? Shortcuts[f.shortcutIndex].PoseAt(lane) : Offset(Main.PoseAt(f.dogMeters + lead), DogLane);
    }

    /// The main road at `meters`. Before the start of an open road it runs straight back, so a Race's grid lines up behind the line.
    public Pose RoadPose(float meters)
    {
        var pose = Main.PoseAt(meters);
        if (!Closed && meters < 0f) pose.position += pose.rotation * Vector3.forward * meters;
        return pose;
    }

    public static Pose Offset(Pose p, float right) => new Pose(p.position + p.rotation * Vector3.right * right, p.rotation);

    /// Blender (x, y, z), Z up → Unity (-x, z, -y), Y up. Verified against the rl_check empties in track.fbx.
    static Vector3 ToUnity(Vec v) => new Vector3(-v.x, v.z, -v.y);

    static string Reshape(string json) =>
        System.Text.RegularExpressions.Regex.Replace(json,
            @"\[\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)\s*\]",
            "{\"x\":$1,\"y\":$2,\"z\":$3}");
}
