using System.Linq;
using NUnit.Framework;
using UnityEngine;

/// The strands of a leader's trail that wrap a rider in their Draft.
public class DraftEnvelopeTests
{
    [Test]
    public void Frame_CarriesEachRidersDraft()
    {
        var frame = JsonUtility.FromJson<RaceFrame>("{\"draft\":0.3,\"rivals\":[{\"draft\":0.2}]}");
        Assert.That(frame.draft, Is.EqualTo(0.3f));
        Assert.That(frame.rivals[0].draft, Is.EqualTo(0.2f));
    }

    /// Riders travel +Z, with the leader's rear wheel 10 m ahead of the follower.
    static readonly Vector3 Wheel = new(0f, 0f, 10f);

    static (Vector3[] left, Vector3[] right) Straight()
    {
        var left = new Vector3[48];
        var right = new Vector3[48];
        DraftEnvelope.Strands(new Pose(Wheel, Quaternion.identity), new Pose(Vector3.zero, Quaternion.identity), 0.8f, u => Wheel * u, left, right);
        return (left, right);
    }

    static Vector3 Beside(Vector3[] strand) => strand.OrderBy(p => Mathf.Abs(p.z)).First();

    [Test]
    public void Strands_StartAtTheLeadersWheel()
    {
        var (left, right) = Straight();
        Assert.That(Vector3.Distance(left[0], Wheel), Is.LessThan(0.001f));
        Assert.That(Vector3.Distance(right[0], Wheel), Is.LessThan(0.001f));
    }

    [Test]
    public void Strands_PassBothSidesOfTheFollower()
    {
        var (left, right) = Straight();
        Assert.That(Beside(left).x, Is.LessThanOrEqualTo(-0.7f));
        Assert.That(Beside(right).x, Is.GreaterThanOrEqualTo(0.7f));
    }

    [Test]
    public void Strands_EndBehindTheFollower()
    {
        var (left, right) = Straight();
        Assert.That(left[^1].z, Is.LessThan(0f));
        Assert.That(right[^1].z, Is.LessThan(0f));
    }

    [Test]
    public void Strands_RunStraightBackWithoutClosingIn()
    {
        var (left, right) = Straight();
        Assert.That(left[^1].x, Is.EqualTo(Beside(left).x).Within(0.001f));
        Assert.That(right[^1].x, Is.EqualTo(Beside(right).x).Within(0.001f));
    }

    [Test]
    public void Strands_NeverCrossToTheOtherSide()
    {
        var (left, right) = Straight();
        Assert.That(left.Max(p => p.x), Is.LessThanOrEqualTo(0.001f));
        Assert.That(right.Min(p => p.x), Is.GreaterThanOrEqualTo(-0.001f));
    }

    [Test]
    public void Strands_FollowTheRoadRoundAHairpin()
    {
        // Overgrowth's hairpin near 865 m, at the longest Slipstream gap.
        var track = new RaceTrack(Resources.Load<TextAsset>("Tracks/route-sizzle/racing-line").text, "route-sizzle");
        var road = Enumerable.Range(3200, 800).Select(i => track.RoadPose(i / 4f).position).ToArray();
        float Off(Vector3 p) => road.Min(q => new Vector2(p.x - q.x, p.z - q.z).magnitude);
        var left = new Vector3[48];
        var right = new Vector3[48];
        for (var from = 835f; from <= 865f; from += 3f)
        {
            var wheel = track.RoadPose(from + 25f);
            wheel.position += Vector3.up * 0.5f;
            DraftEnvelope.Strands(wheel, track.RoadPose(from), 0.85f, u => track.RoadPose(from + 25f * u).position, left, right);
            for (var i = 0; i < left.Length - 8; i++)
            {
                Assert.That(Off((left[i] + right[i]) / 2f), Is.LessThan(0.3f), $"off the road from {from} m, point {i}");
                Assert.That(Off(left[i]), Is.LessThan(1.1f), $"left strand from {from} m, point {i}");
                Assert.That(Off(right[i]), Is.LessThan(1.1f), $"right strand from {from} m, point {i}");
            }
        }
    }

    [Test]
    public void Strength_FollowsTheWattsSaved()
    {
        Assert.That(DraftEnvelope.Strength(0f), Is.EqualTo(0f));
        Assert.That(DraftEnvelope.Strength(float.NaN), Is.EqualTo(0f));
        Assert.That(DraftEnvelope.Strength(0.01f), Is.GreaterThanOrEqualTo(0.35f));
        Assert.That(DraftEnvelope.Strength(0.19f), Is.LessThan(DraftEnvelope.Strength(0.38f)));
        Assert.That(DraftEnvelope.Strength(0.45f), Is.EqualTo(1f));
    }

    static Pack.Spot At(float meters, float lateral = 0f) =>
        new() { meters = meters, lateral = lateral, hasLateral = true, present = true };

    static int Leader(params Pack.Spot[] riders) => DraftEnvelope.Leader(riders, 0, 0f);

    /// As in the Race sim: a rider out wide is a wheel once clear ahead, by 2.04 m.
    [Test]
    public void Leader_CountsAWideRiderOnlyOnceClearAhead()
    {
        Pack.Spot Wide(float meters) { var spot = At(meters); spot.wide = true; return spot; }
        Assert.That(Leader(At(100f), Wide(102.1f), At(106f)), Is.EqualTo(1));
        Assert.That(Leader(At(100f), Wide(102f), At(106f)), Is.EqualTo(2));
        Assert.That(Leader(Wide(100f), At(106f)), Is.EqualTo(-1));
    }

    [Test]
    public void Leader_IsTheNearestRiderInLine()
    {
        Assert.That(Leader(At(100f), At(110f), At(104f), At(96f)), Is.EqualTo(2));
        var down = At(103f); down.down = true;
        var gone = At(103f); gone.present = false;
        Assert.That(Leader(At(100f), down, At(106f)), Is.EqualTo(2));
        Assert.That(Leader(At(100f), gone, At(106f)), Is.EqualTo(2));
        Assert.That(Leader(At(100f), At(103f, 1.2f), At(106f)), Is.EqualTo(2));
        Assert.That(Leader(At(100f), At(103f, 0.8f), At(106f)), Is.EqualTo(1));
        var passing = At(100f); passing.wide = true;
        Assert.That(Leader(passing, At(103f)), Is.EqualTo(-1));
        Assert.That(DraftEnvelope.Leader(new[] { At(398f), At(2f) }, 0, 400f), Is.EqualTo(1));
    }
}
