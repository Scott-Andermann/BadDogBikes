using System.Collections.Generic;
using UnityEngine;

/// The smoothest way along a road: wide into a corner, over to its inside, then wide again.
/// Offsets are in meters right of the road's centre. The line only decides where a rider is drawn, never how far they have ridden.
public class RidingLine
{
    const float Step = 8f;
    /// How hard the line pulls back to the lane on straights, as 1 / distance^4: it settles within about this many meters.
    const float Settle = 1f / (40f * 40f * 40f * 40f);
    const int Rounds = 800;
    /// Wandering stops this far from a pin, where everyone shares one spot.
    const float PinReach = 35f;

    readonly float[] offsets, freedom;
    readonly float length, step;
    readonly bool closed;

    public float Lane { get; }

    /// `pins` are the places, in meters along the road, where the line has to be exactly on `lane`.
    public RidingLine(SplinePath road, bool closed, float lane, float left, float right, IEnumerable<float> pins)
    {
        this.closed = closed;
        Lane = lane;
        length = road.Length;
        var segments = Mathf.Max(4, Mathf.RoundToInt(length / Step));
        step = length / segments;
        var n = closed ? segments : segments + 1;
        offsets = new float[n];
        freedom = new float[n];
        var pinned = new bool[n];
        var bend = new float[n];
        for (var i = 0; i < n; i++)
        {
            offsets[i] = lane;
            freedom[i] = 1f;
            bend[i] = Cornering.Bend(road.PoseAt(i * step - step).position, road.PoseAt(i * step).position, road.PoseAt(i * step + step).position);
        }
        foreach (var pin in pins)
            for (var i = 0; i < n; i++)
            {
                var away = Mathf.Abs(i * step - pin);
                if (closed) away = Mathf.Min(away, length - away);
                if (away < step * 2f) pinned[i] = true; // two nodes each side, so the line also runs along the road there
                freedom[i] = Mathf.Min(freedom[i], Mathf.SmoothStep(0f, 1f, (away - step) / PinReach));
            }

        // Least squares: the line's own bend is the road's plus the offset's second derivative, and it should be as small as it can be.
        float s = 1f / (step * step), stiff = 6f * s * s + Settle;
        float Bend(int i) => bend[Index(i)] + s * (offsets[Index(i - 1)] - 2f * offsets[Index(i)] + offsets[Index(i + 1)]);
        for (var round = 0; round < Rounds; round++)
            for (var i = 0; i < n; i++)
            {
                if (pinned[i]) continue;
                var pull = s * (Bend(i - 1) - 2f * Bend(i) + Bend(i + 1)) + Settle * (offsets[i] - lane);
                offsets[i] = Mathf.Clamp(offsets[i] - pull / stiff, left, right);
            }
    }

    int Index(int i) => closed ? (i % offsets.Length + offsets.Length) % offsets.Length : Mathf.Clamp(i, 0, offsets.Length - 1);

    public float At(float meters)
    {
        Find(meters, out var i, out var t);
        float a = offsets[Index(i - 1)], b = offsets[Index(i)], c = offsets[Index(i + 1)], d = offsets[Index(i + 2)];
        return b + 0.5f * t * (c - a + t * (2f * a - 5f * b + 4f * c - d + t * (3f * (b - c) + d - a)));
    }

    /// 0 where everyone has to be on the lane, 1 where riders may wander.
    public float Freedom(float meters)
    {
        Find(meters, out var i, out var t);
        return Mathf.Lerp(freedom[Index(i)], freedom[Index(i + 1)], t);
    }

    void Find(float meters, out int node, out float t)
    {
        var at = (closed ? Mathf.Repeat(meters, length) : Mathf.Clamp(meters, 0f, length)) / step;
        node = Mathf.FloorToInt(at);
        t = at - node;
    }
}

/// A bike takes a moment to tip over, and its speed arrives in steps from the app.
public class Balance
{
    /// Degrees of lean for each meter per second a rider swings sideways.
    const float SwingLean = 5f;
    float lastMeters, speed, lean, leanSpeed;

    public float Speed => speed;

    public float Lean(float meters, float bend, float swingSpeed, bool snap)
    {
        var dt = Time.deltaTime;
        if (dt > 0f && Mathf.Abs(meters - lastMeters) / dt < 60f) speed = Mathf.Lerp(speed, (meters - lastMeters) / dt, 1f - Mathf.Exp(-4f * dt));
        lastMeters = meters;
        var goal = Cornering.Lean(speed, bend) + swingSpeed * SwingLean;
        if (snap) { lean = goal; leanSpeed = 0f; }
        else if (dt > 0f) lean = Mathf.SmoothDamp(lean, goal, ref leanSpeed, 0.2f);
        return lean;
    }
}

public static class Cornering
{
    const float Gravity = 9.81f, MostLean = 42f;

    /// How sharply a path turns through three points seen from above, in 1 / radius. Right turns are positive.
    public static float Bend(Vector3 before, Vector3 here, Vector3 after)
    {
        Vector3 a = here - before, b = after - here;
        a.y = b.y = 0f;
        var run = (a.magnitude + b.magnitude) / 2f;
        return run < 0.01f ? 0f : Vector3.SignedAngle(a, b, Vector3.up) * Mathf.Deg2Rad / run;
    }

    /// Degrees a bike leans to balance a turn at this speed. Right is positive.
    public static float Lean(float metersPerSecond, float bend) =>
        Mathf.Clamp(Mathf.Atan(metersPerSecond * metersPerSecond * bend / Gravity) * Mathf.Rad2Deg, -MostLean, MostLean);
}
