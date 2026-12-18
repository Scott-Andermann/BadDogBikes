using UnityEngine;

/// A polyline path measured in meters. Closed paths wrap past their length; open paths clamp.
public class SplinePath
{
    readonly Vector3[] points;
    readonly float[] cumulative; // distance to each point; for closed paths includes the closing segment
    readonly Vector3[] facing; // direction at each point, blended between so turns don't step
    readonly bool closed;

    public float Length { get; }

    public SplinePath(Vector3[] points, bool closed)
    {
        this.points = points;
        this.closed = closed;
        var segments = closed ? points.Length : points.Length - 1;
        cumulative = new float[segments + 1];
        for (var i = 0; i < segments; i++)
            cumulative[i + 1] = cumulative[i] + Vector3.Distance(points[i], points[(i + 1) % points.Length]);
        Length = cumulative[segments];
        facing = new Vector3[points.Length];
        for (var i = 0; i < points.Length; i++)
        {
            var n = points.Length;
            var before = closed ? points[(i + n - 1) % n] : points[Mathf.Max(0, i - 1)];
            var after = closed ? points[(i + 1) % n] : points[Mathf.Min(n - 1, i + 1)];
            facing[i] = (points[i] - before).normalized + (after - points[i]).normalized;
        }
    }

    public Pose PoseAt(float meters)
    {
        var m = closed ? Mathf.Repeat(meters, Length) : Mathf.Clamp(meters, 0f, Length);
        var i = Segment(m);
        var a = points[i];
        var b = points[(i + 1) % points.Length];
        var span = cumulative[i + 1] - cumulative[i];
        var t = span > 0f ? (m - cumulative[i]) / span : 0f;
        var forward = Vector3.Lerp(facing[i].normalized, facing[(i + 1) % points.Length].normalized, t);
        if (forward.sqrMagnitude < 1e-8f) forward = Vector3.forward;
        return new Pose(Vector3.Lerp(a, b, t), Quaternion.LookRotation(forward.normalized, Vector3.up));
    }

    int Segment(float m)
    {
        int lo = 0, hi = cumulative.Length - 2;
        while (lo < hi)
        {
            var mid = (lo + hi + 1) / 2;
            if (cumulative[mid] <= m) lo = mid; else hi = mid - 1;
        }
        return lo;
    }
}
