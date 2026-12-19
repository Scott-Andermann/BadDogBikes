using NUnit.Framework;
using UnityEngine;

public class RaceTests
{
    static SplinePath Square() => new SplinePath(new[]
    {
        new Vector3(0, 0, 0), new Vector3(10, 0, 0), new Vector3(10, 0, 10), new Vector3(0, 0, 10),
    }, closed: true);

    [Test]
    public void PoseAt_WrapsPastOneLap()
    {
        var path = Square();
        Assert.AreEqual(40f, path.Length, 1e-4f);
        Assert.That(Vector3.Distance(path.PoseAt(45f).position, path.PoseAt(5f).position), Is.LessThan(1e-4f));
        Assert.That(Vector3.Distance(path.PoseAt(15f).position, new Vector3(10, 0, 5)), Is.LessThan(1e-4f));
    }

    [Test]
    public void PoseAt_FacesTheRidingDirection()
    {
        var forward = Square().PoseAt(15f).rotation * Vector3.forward;
        Assert.That(Vector3.Dot(forward, Vector3.forward), Is.GreaterThan(0.99f)); // second side runs along +Z
    }

    [Test]
    public void OpenPath_ClampsAtItsEnds()
    {
        var lane = new SplinePath(new[] { Vector3.zero, new Vector3(0, 0, 20) }, closed: false);
        Assert.That(Vector3.Distance(lane.PoseAt(-5f).position, Vector3.zero), Is.LessThan(1e-4f));
        Assert.That(Vector3.Distance(lane.PoseAt(25f).position, new Vector3(0, 0, 20)), Is.LessThan(1e-4f));
    }

    [Test]
    public void Clamp_FarRival_StaysInVisibleRange()
    {
        Assert.AreEqual(140f, RivalPlacement.Clamp(100f, 400f), 1e-4f);
        Assert.AreEqual(60f, RivalPlacement.Clamp(100f, -250f), 1e-4f);
        Assert.AreEqual(110f, RivalPlacement.Clamp(100f, 110f), 1e-4f);
    }

    /// Rides every Shortcut on the real track. The Dog once swept back along the whole skipped corner at the exit.
    [TestCase("furnace")]
    [TestCase("blue-hour")]
    public void DogPose_NeverJumpsWhenTakingOrLeavingAShortcut(string name)
    {
        var track = new RaceTrack(Resources.Load<TextAsset>($"Tracks/{name}/racing-line").text);
        for (var i = 0; i < track.Shortcuts.Length; i++)
        {
            var last = track.DogPose(new RaceFrame { dogMeters = track.ShortcutEntry[i] - 20f, shortcut = "none", shortcutIndex = -1 });
            var climbed = 0f;
            for (var m = track.ShortcutEntry[i] - 20f; m < track.ShortcutExit[i] + 20f; m += 0.25f)
            {
                // React Native drops the Shortcut a frame or so around the exit, not exactly on it.
                var riding = m < track.ShortcutExit[i] - 1.5f;
                var pose = track.DogPose(new RaceFrame { dogMeters = m, shortcut = riding ? "riding" : "none", shortcutIndex = riding ? i : -1 });
                Assert.That(Vector3.Distance(pose.position, last.position), Is.LessThan(0.5f), $"Shortcut {i} at {m} m");
                Assert.That(Quaternion.Angle(pose.rotation, last.rotation), Is.LessThan(4f), $"Shortcut {i} at {m} m");
                climbed = Mathf.Max(climbed, pose.position.y);
                last = pose;
            }
            Assert.That(climbed, Is.GreaterThan(2f), $"Shortcut {i} was never ridden");
        }
    }

    [Test]
    public void Sample_InterpolatesBetweenFrames()
    {
        var buffer = new FrameBuffer(delay: 0.1f);
        buffer.Push(new RaceFrame { dogMeters = 0f }, 0f);
        buffer.Push(new RaceFrame { dogMeters = 10f }, 0.1f);
        Assert.AreEqual(5f, buffer.Sample(0.15f).dogMeters, 1e-4f);
    }

    [Test]
    public void Sample_HoldsTheLatestFrameWhenFramesStop()
    {
        var buffer = new FrameBuffer(delay: 0.1f);
        buffer.Push(new RaceFrame { dogMeters = 3f }, 0f);
        buffer.Push(new RaceFrame { dogMeters = 4f }, 0.1f);
        Assert.AreEqual(4f, buffer.Sample(9f).dogMeters, 1e-4f);
    }

    /// The real message, parsed by the real parser: a renamed field would silently put every rider at 0 m.
    [Test]
    public void Receive_ReadsEveryRivalInAFrame()
    {
        RaceFrame got = default;
        void Keep(RaceFrame f) => got = f;
        RaceMessages.FrameReceived += Keep;
        try
        {
            RaceMessages.Receive("{\"v\":2,\"type\":\"frame\",\"phase\":\"race\",\"dogMeters\":812.5,\"inLine\":true,\"wide\":true,\"rivals\":[{\"meters\":815.9,\"cadence\":91,\"wide\":false},{\"meters\":700,\"cadence\":80,\"wide\":true}],\"shortcut\":\"none\",\"shortcutIndex\":-1}");
        }
        finally { RaceMessages.FrameReceived -= Keep; }
        Assert.AreEqual(812.5f, got.dogMeters);
        Assert.IsTrue(got.inLine && got.wide);
        Assert.AreEqual(2, got.rivals.Length);
        Assert.AreEqual(815.9f, got.rivals[0].meters, 1e-3f);
        Assert.IsTrue(got.rivals[1].wide);
    }

    [Test]
    public void Sample_MovesEachRivalWithoutChangingTheSentFrames()
    {
        var buffer = new FrameBuffer(delay: 0.1f);
        var first = new[] { new RivalFrame { meters = 0f }, new RivalFrame { meters = 100f } };
        var second = new[] { new RivalFrame { meters = 10f }, new RivalFrame { meters = 120f } };
        buffer.Push(new RaceFrame { rivals = first }, 0f);
        buffer.Push(new RaceFrame { rivals = second }, 0.1f);
        var sampled = buffer.Sample(0.15f).rivals;
        Assert.AreEqual(5f, sampled[0].meters, 1e-3f);
        Assert.AreEqual(110f, sampled[1].meters, 1e-3f);
        Assert.AreEqual(120f, second[1].meters);
    }

    [Test]
    public void Resolve_UnmodeledItems_UsePlaceholders()
    {
        var known = new System.Collections.Generic.HashSet<string> { "dog-terrier", "bike-coral-bmx", "head-visor-cap" };
        Assert.AreEqual(("bike-coral-bmx", false), RigManifest.Resolve("bike", "coral-bmx", known));
        Assert.AreEqual(("dog-terrier", true), RigManifest.Resolve("dog", "husky", known));
        Assert.AreEqual(("placeholder-bike", true), RigManifest.Resolve("bike", "violet-aero", known));
        Assert.AreEqual(((string)null, false), RigManifest.Resolve("head", null, known));
        Assert.AreEqual(((string)null, false), RigManifest.Resolve("head", "", known));
    }

    [Test]
    public void Build_Accessories_FaceTheSameWayAsTheDog()
    {
        static RaceMessages.Part Part(string id) => new RaceMessages.Part { id = id, color = "#FFFFFF" };
        var rider = Rider.Build("Test", Part("terrier"), Part("coral-bmx"), Part("visor-cap"), Part("red-bandana"), null, Color.cyan);
        try
        {
            Bounds BoundsOf(string name) => System.Linq.Enumerable.First(rider.GetComponentsInChildren<Transform>(), t => t.name == name)
                .GetComponentInChildren<Renderer>().bounds;
            Vector3 Socket(string name) => System.Linq.Enumerable.First(rider.GetComponentsInChildren<Transform>(), t => t.name == name).position;

            // The rider faces +Z: bandana tails stream behind the neck, and the cap's brim sticks out ahead of a crown above the socket.
            var tails = BoundsOf("neck-red-bandana"); var neck = Socket("socket_neck");
            Assert.Greater(neck.z - tails.min.z, 0.5f, "tails behind");
            Assert.Less(tails.max.y - neck.y, 0.4f, "tails below the top of the head");
            var cap = BoundsOf("head-visor-cap"); var head = Socket("socket_head");
            Assert.Greater(cap.max.y - head.y, 0.2f, "crown on top");
            Assert.Greater(cap.max.z - head.z, head.z - cap.min.z, "brim in front");
        }
        finally { Object.DestroyImmediate(rider.gameObject); }
    }
}
