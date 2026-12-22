using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// A run of joints along the road, from `FirstJoint` up to but not including `EndJoint`.
public readonly struct Stretch
{
    public readonly int Index, FirstJoint, EndJoint;
    public Stretch(int index, int firstJoint, int endJoint) => (Index, FirstJoint, EndJoint) = (index, firstJoint, endJoint);
}

/// A long Route's roadside cut into stretches, and which of them the rider is near.
/// Near is in a straight line: a road that doubles back brings far-off stretches into view.
public class SceneryStretches
{
    /// About how long a stretch is. One is built when any of it comes within `Build` of the rider, which is as far as the camera draws,
    /// and dropped once all of it is beyond `Drop`.
    public const float Meters = 60f, Build = 400f, Drop = 460f;

    readonly Vector2[] places; // of every joint

    public Stretch[] All { get; }

    public SceneryStretches(RaceTrack track, float[] joints)
    {
        places = joints.Select(m => Flat(track.Main.PoseAt(m).position)).ToArray();
        var count = Mathf.Max(1, Mathf.RoundToInt(track.Main.Length / Meters));
        All = Enumerable.Range(0, count).Select(i => new Stretch(i, i * joints.Length / count, (i + 1) * joints.Length / count)).ToArray();
    }

    /// Meters from `from` to the nearest part of `stretch`.
    public float Away(Stretch stretch, Vector2 from)
    {
        var least = float.PositiveInfinity;
        for (var i = stretch.FirstJoint; i < stretch.EndJoint; i++) least = Mathf.Min(least, (places[i] - from).sqrMagnitude);
        return Mathf.Sqrt(least);
    }

    public static Vector2 Flat(Vector3 p) => new Vector2(p.x, p.z);
}
