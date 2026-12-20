using System.Linq;
using NUnit.Framework;
using UnityEngine;

public class CorneringTests
{
    static RaceTrack Track(string name) => new RaceTrack(Resources.Load<TextAsset>($"Tracks/{name}/racing-line").text, name);

    static Pack.Spot At(float meters, bool wide = false) => new Pack.Spot { meters = meters, wide = wide, present = true };

    static Vector3 Point(RaceTrack track, Pack pack, int rider, float m) =>
        RaceTrack.Offset(track.Main.PoseAt(m), pack.Side(rider, m)).position;

    static Pack Alone(RaceTrack track)
    {
        var pack = new Pack(track, 1);
        pack.Step(new[] { At(0f) }, false, 0f, snap: true);
        return pack;
    }

    /// A 60 m radius turn at 14 m/s needs atan(14² / (60 × 9.81)) = 18.4°.
    [Test]
    public void Lean_BalancesTheTurnAndGoesTowardsItsInside()
    {
        Vector3 On(float angle) => new Vector3(60f - 60f * Mathf.Cos(angle), 0f, 60f * Mathf.Sin(angle)); // from the origin along +Z, turning right
        var right = Cornering.Bend(On(0f), On(0.1f), On(0.2f));
        Assert.AreEqual(18.4f, Cornering.Lean(14f, right), 0.2f);
        Assert.AreEqual(-18.4f, Cornering.Lean(14f, Cornering.Bend(On(0.2f), On(0.1f), On(0f))), 0.2f, "the same turn ridden the other way");
        Assert.AreEqual(0f, Cornering.Lean(0f, right), "a stopped bike stands up");
    }

    [Test]
    public void RiderLean_TipsTheWholeRigOverItsTires()
    {
        RaceMessages.Part Part(string id) => new() { id = id, color = "#FFFFFF" };
        var rider = Rider.Build("test", Part("terrier"), Part("coral-bmx"), null, null, null, Color.white);
        try
        {
            var head = rider.GetComponentsInChildren<Transform>().First(t => t.name == "socket_head");
            rider.Lean(0f);
            var upright = head.position;
            rider.Lean(20f);
            Assert.That(head.position.x - upright.x, Is.GreaterThan(0.3f), "a right lean moves the head right");
            Assert.That(head.position.y, Is.LessThan(upright.y));
            Assert.That(rider.GetComponentsInChildren<Renderer>().Min(r => r.bounds.min.y), Is.GreaterThan(-0.2f), "the tires stay on the road");
        }
        finally { Object.DestroyImmediate(rider.gameObject); }
    }

    /// Rocking towards the pushing foot looks like falling over, so the side matters.
    [Test]
    public void Rocking_TipsTheBikeAwayFromThePushingFootAndKeepsTheHeadSteady()
    {
        RaceMessages.Part Part(string id) => new() { id = id, color = "#FFFFFF" };
        var rider = Rider.Build("test", Part("terrier"), Part("coral-bmx"), null, null, null, Color.white);
        try
        {
            Transform Find(string name) => rider.GetComponentsInChildren<Transform>().First(t => t.name == name);
            var anims = rider.GetComponentsInChildren<Animation>();
            foreach (var turn in new[] { 0.25f, 0.75f })
            {
                foreach (var a in anims) foreach (AnimationState s in a) { s.enabled = true; s.weight = 1f; s.normalizedTime = turn; a.Sample(); }
                rider.Lean(0f);
                var rightFootPushes = Find("Foot.001").GetComponent<Renderer>().bounds.center.z > Find("Foot").GetComponent<Renderer>().bounds.center.z;
                var bars = Find("bars").position.x;
                var head = Find("Head").rotation;
                rider.Lean(0f, 1f);
                var moved = Find("bars").position.x - bars;
                Assert.That(Mathf.Abs(moved), Is.GreaterThan(0.05f));
                Assert.AreEqual(rightFootPushes ? -1f : 1f, Mathf.Sign(moved), $"crank at {turn}");
                Assert.That(Quaternion.Angle(head, Find("Head").rotation), Is.LessThan(2f));
            }
        }
        finally { Object.DestroyImmediate(rider.gameObject); }
    }

    [Test]
    public void Rock_IsForSprintsOnTheStraights()
    {
        Assert.AreEqual(0f, Cornering.Rock(1f, 90f, 0f), "riding on target");
        Assert.AreEqual(1f, Cornering.Rock(1.5f, 100f, 0f), "an attack");
        Assert.AreEqual(0f, Cornering.Rock(1.5f, 100f, -18f), "leaning through a corner");
        Assert.AreEqual(0f, Cornering.Rock(1.5f, 0f, 0f), "not pedaling");
    }

    [TestCase("furnace", 5f)]
    [TestCase("blue-hour", 5f)]
    [TestCase("violet-heights", 5f)]
    [TestCase("route-hairpin-hill", 5f)]
    [TestCase("route-sizzle", 1.2f)]
    public void Alone_TheDogEasesCornersAndStaysOnTheRoad(string name, float edge)
    {
        var track = Track(name);
        var pack = Alone(track);
        float lane = 0f, ridden = 0f, left = 0f, right = 0f;
        for (var m = 10f; m < track.Main.Length - 10f; m += 2f)
        {
            Vector3 Fixed(float at) => RaceTrack.Offset(track.Main.PoseAt(at), track.DogLane).position;
            lane += Mathf.Pow(Cornering.Bend(Fixed(m - 6f), Fixed(m), Fixed(m + 6f)), 2);
            ridden += Mathf.Pow(Cornering.Bend(Point(track, pack, 0, m - 6f), Point(track, pack, 0, m), Point(track, pack, 0, m + 6f)), 2);
            left = Mathf.Min(left, pack.Side(0, m));
            right = Mathf.Max(right, pack.Side(0, m));
        }
        Assert.That(ridden, Is.LessThan(lane * 0.97f), "the line is no smoother than the fixed lane");
        Assert.That(Mathf.Max(-left, right), Is.LessThan(edge));
        if (edge > 4f) Assert.That(right - left, Is.GreaterThan(5f), "the Dog hardly uses the road");
    }

    /// The Shortcut's own path starts and ends on the Dog's lane, so any offset there is a sideways hop.
    [TestCase("furnace")]
    [TestCase("blue-hour")]
    [TestCase("violet-heights")]
    public void EveryPathMeetsTheShortcutsAtTheirForks(string name)
    {
        var track = Track(name);
        var pack = Alone(track);
        foreach (var fork in track.ShortcutEntry.Concat(track.ShortcutExit))
            foreach (var lap in new[] { 0f, track.Main.Length })
            {
                Assert.AreEqual(track.DogLane, pack.Side(0, fork + lap), 0.05f, $"at {fork} m");
                Assert.AreEqual(pack.Side(0, fork - 1f + lap), pack.Side(0, fork + 1f + lap), 0.1f, $"angle at {fork} m");
            }
    }

    [Test]
    public void InALine_FollowersCopyTheLeadersPathAndADroppedRiderFindsTheirOwn()
    {
        var track = Track("furnace");
        var pack = new Pack(track, 3);
        // Rider 1 leads, the Dog is on its wheel, and rider 2 has lost contact.
        var spots = new[] { At(96.6f), At(100f), At(40f) };
        pack.Step(spots, true, 0f, snap: true);
        float apart = 0f, dropped = 0f;
        for (var m = 0f; m < track.Main.Length; m += 5f)
        {
            apart = Mathf.Max(apart, Mathf.Abs(pack.Side(0, m) - pack.Side(1, m)));
            dropped = Mathf.Max(dropped, Mathf.Abs(pack.Side(2, m) - track.OnRoad(1.1f) - pack.Side(1, m)));
        }
        Assert.That(apart, Is.LessThan(0.001f));
        Assert.That(dropped, Is.GreaterThan(0.5f));
    }

    /// The leader changes as riders pass; taking over must not move anyone sideways at once.
    [Test]
    public void ChangingTheLeader_MovesNobodySuddenly()
    {
        var track = Track("furnace");
        var pack = new Pack(track, 3);
        const float dt = 1f / 60f;
        var last = new float[3];
        for (var t = 0f; t < 20f; t += dt)
        {
            var m = 620f + 14f * t;
            var attack = m - 6.8f + 1.2f * t; // rider 2 comes from the back, passes on the outside, and rides away
            var spots = new[] { At(m - 3.4f), At(m), At(attack, wide: attack > m - 5f && attack < m + 2f) };
            pack.Step(spots, true, dt, snap: t == 0f);
            for (var i = 0; i < 3; i++)
            {
                var side = pack.Side(i, spots[i].meters);
                if (t > 0f) Assert.That(Mathf.Abs(side - last[i]) / dt, Is.LessThan(6f), $"rider {i} at {t:F1} s");
                last[i] = side;
            }
            if (spots[2].wide && Mathf.Abs(attack - m) < 1f)
                Assert.That(pack.Side(1, m) - pack.Side(2, m), Is.GreaterThan(0.9f), "passes through the leader");
        }
    }

    /// Every Challenge brings a new Rival while the Dog keeps riding.
    [Test]
    public void ANewRival_DoesNotMoveTheDog()
    {
        var track = Track("route-hairpin-hill");
        const float corner = 2850f;
        var before = new Pack(track, 2);
        before.Step(new[] { At(corner), At(corner) }, false, 0f, snap: true);
        Assert.That(Mathf.Abs(Alone(track).Side(0, corner) - before.Side(0, corner)), Is.GreaterThan(0.1f), "riding alone looks the same here, so this proves nothing");
        Assert.AreEqual(before.Side(0, corner), new Pack(track, 2, before).Side(0, corner), 1e-3f);
    }

    [TestCase("furnace")]
    [TestCase("violet-heights")]
    [TestCase("route-sizzle")]
    public void SideBySide_TheDogAndRivalNeverTouch(string name)
    {
        const float bike = 0.88f; // paws on the grips, at race scale
        var track = Track(name);
        var pack = new Pack(track, 2);
        for (var m = 0f; m < track.Main.Length; m += 3f)
            foreach (var gap in new[] { -2f, 0f, 2f })
            {
                pack.Step(new[] { At(m), At(m + gap) }, false, 0f, snap: true);
                Assert.That(pack.Side(0, m) - pack.Side(1, m + gap), Is.GreaterThan(bike), $"at {m} m, {gap} m apart");
            }
    }
}
