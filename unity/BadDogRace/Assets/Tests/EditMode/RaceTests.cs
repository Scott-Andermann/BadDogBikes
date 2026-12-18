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

    [Test]
    public void Drawn_FarRivalInAFrame_StaysNearTheDog()
    {
        // Idle Dog at 300 m, rival 130 m ahead: drawn at the edge of view, not out of sight.
        Assert.AreEqual(340f, RivalPlacement.Drawn(new RaceFrame { dogMeters = 300f, rivalMeters = 430f, hasRival = true }, 300f), 1e-4f);
        // On a Shortcut the Dog's main-road position (150 m) rules, not the frame's dogMeters.
        Assert.AreEqual(190f, RivalPlacement.Drawn(new RaceFrame { dogMeters = 120f, rivalMeters = 260f, hasRival = true }, 150f), 1e-4f);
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
}
