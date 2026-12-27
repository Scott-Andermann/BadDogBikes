using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;
using UnityEngine;
using Object = UnityEngine.Object;

/// A long Route builds its roadside around the rider and takes it away behind, which nobody should notice.
public class LongRouteSceneryTests
{
    const float Spacing = 4f, InView = 360f; // the haze hides everything farther away

    static Vector2 Flat(Vector3 p) => new Vector2(p.x, p.z);
    static string Text(string path) => Resources.Load<TextAsset>(path).text;

    /// Two straights of 2 km, 130 m apart, joined by half circles: far apart along the road, but in view of each other.
    static RaceTrack Loop()
    {
        const float straight = 2000f, radius = 65f;
        var length = 2f * straight + 2f * Mathf.PI * radius;
        var points = Enumerable.Range(0, (int)(length / 2f)).Select(i =>
        {
            float s = i * 2f, bend = Mathf.PI * radius, x, y;
            if (s < straight) (x, y) = (s, 0f);
            else if (s < straight + bend) { var a = (s - straight) / radius; (x, y) = (straight + radius * Mathf.Sin(a), radius - radius * Mathf.Cos(a)); }
            else if (s < 2f * straight + bend) (x, y) = (2f * straight + bend - s, 2f * radius);
            else { var a = (s - 2f * straight - bend) / radius; (x, y) = (-radius * Mathf.Sin(a), radius + radius * Mathf.Cos(a)); }
            var z = 10f + 10f * Mathf.Sin(s / length * 4f * Mathf.PI);
            return FormattableString.Invariant($"[{x:F3},{y:F3},{z:F3}]");
        });
        return new RaceTrack("{\"closed\":true,\"theme\":\"blue-hour\",\"widthMeters\":4.5,\"points\":[" + string.Join(",", points) + "],\"shortcuts\":[]}", "loop");
    }

    const string LoopSettings = "{\"theme\":\"woods\",\"landmarks\":[{\"type\":\"tunnel\",\"fromMeters\":800,\"toMeters\":835},"
        + "{\"type\":\"canopy\",\"fromMeters\":1380,\"toMeters\":1450},{\"type\":\"arch\",\"atMeters\":2130},{\"type\":\"crowd\",\"fromMeters\":4100,\"toMeters\":4118}]}";

    static void On(string route, Action<RaceTrack, RouteScenery> check)
    {
        var made = route == "loop";
        var track = made ? Loop() : new RaceTrack(Text($"Tracks/{route}/racing-line"), route);
        var parent = new GameObject("World");
        try
        {
            var scenery = RouteScenery.Build(track, made ? LoopSettings : Text($"Tracks/{route}/scenery"),
                made ? "{\"traps\":[]}" : Text($"Tracks/{route}/layout"), parent.transform, Spacing);
            Assert.That(scenery.Long, Is.True);
            check(track, scenery);
        }
        finally { Object.DestroyImmediate(parent); }
    }

    static void Ride(RouteScenery scenery, float from, float to, bool reducedMotion = false)
    {
        for (var m = from; m <= to; m += 0.5f) scenery.Step(m, reducedMotion);
    }

    static IEnumerable<Vector3> Vertices(RouteScenery scenery, string name) => scenery.GetComponentsInChildren<MeshFilter>()
        .Where(m => m.name == name && m.sharedMesh).SelectMany(m => m.sharedMesh.vertices.Select(v => m.transform.TransformPoint(v)));

    /// Every place along the road that the rider can see has its own post. The next one along is too far away to pass for it.
    static void AssertNoBareRoad(RaceTrack track, RouteScenery scenery, float meters)
    {
        var close = track.WidthMeters / 2f + 0.75f; // past a post at the edge, short of the next one along
        (int, int) Cell(Vector2 p) => (Mathf.FloorToInt(p.x / close), Mathf.FloorToInt(p.y / close));
        var posts = Vertices(scenery, "posts").Select(Flat).Distinct().ToLookup(Cell);
        var rider = Flat(track.Main.PoseAt(meters).position);
        foreach (var joint in RouteScenery.JointMeters(track, Spacing))
        {
            var at = Flat(track.Main.PoseAt(joint).position);
            if (Vector2.Distance(at, rider) > InView) continue;
            var (x, y) = Cell(at);
            var found = false;
            for (var dx = -1; dx <= 1; dx++)
                for (var dy = -1; dy <= 1; dy++)
                    found |= posts[(x + dx, y + dy)].Any(p => Vector2.Distance(p, at) < close);
            Assert.That(found, Is.True, $"bare road at {joint:F0} m, seen from {meters:F0} m");
        }
    }

    [TestCase("loop")]
    [TestCase("route-barricade")]
    [TestCase("route-rattlesnake")]
    [TestCase("route-lighthouse-road")]
    [TestCase("route-caldera")]
    public void EveryRoadInViewHasPosts(string route) => On(route, (track, scenery) =>
    {
        // Twice round a loop; a one-way Route is ridden once, to the finish.
        for (var m = 0f; m < (track.Closed ? 2f : 1f) * track.Main.Length; m += 50f)
        {
            Ride(scenery, m, m + 49.5f);
            AssertNoBareRoad(track, scenery, m + 49.5f);
        }
    });

    [TestCase("loop")]
    [TestCase("route-barricade")]
    [TestCase("route-rattlesnake")]
    [TestCase("route-lighthouse-road")]
    [TestCase("route-caldera")]
    public void AJumpLeavesNoBareRoad(string route) => On(route, (track, scenery) =>
    {
        scenery.Step(100f, false);
        AssertNoBareRoad(track, scenery, 100f);
        scenery.Step(2300f, false);
        AssertNoBareRoad(track, scenery, 2300f);
    });

    [Test]
    public void AStretchLooksTheSameEveryLap() => On("loop", (track, scenery) =>
    {
        var here = Flat(track.Main.PoseAt(500f).position);
        Vector3[] Trees() => Vertices(scenery, "trees").Where(v => Vector2.Distance(Flat(v), here) < 100f)
            .OrderBy(v => v.x).ThenBy(v => v.y).ThenBy(v => v.z).ToArray();
        Ride(scenery, 0f, 500f);
        var first = Trees();
        Assert.That(first, Is.Not.Empty);
        Ride(scenery, 500f, 500f + track.Main.Length);
        Assert.That(Trees(), Is.EqualTo(first));
    });

    [Test]
    public void BarricadeReloadsTheSameTexturedForest() => On("route-barricade", (track, scenery) =>
    {
        var start = track.Main.PoseAt(100f).position;
        MeshFilter NearbyPlant() => scenery.GetComponentsInChildren<MeshFilter>()
            .Where(part => part.name == "tropical plants")
            .OrderBy(part => Vector2.Distance(Flat(part.sharedMesh.bounds.center), Flat(start)))
            .FirstOrDefault();

        Assert.That(NearbyPlant(), Is.Null);
        scenery.Step(100f, false);
        var plant = NearbyPlant();
        Assert.That(plant, Is.Not.Null);
        var sheet = Resources.Load<Texture2D>("Rainforest/plants");
        Assert.That(sheet, Is.Not.Null);
        Assert.That(plant.GetComponent<MeshRenderer>().sharedMaterial.GetTexture("_BaseMap"), Is.EqualTo(sheet));
        var mesh = plant.sharedMesh;
        var vertices = mesh.vertices;
        var uv = mesh.uv;

        scenery.Step(2300f, false);
        Assert.That(mesh == null, Is.True);
        scenery.Step(100f, false);
        var returned = NearbyPlant().sharedMesh;
        Assert.That(returned.vertices, Is.EqualTo(vertices));
        Assert.That(returned.uv, Is.EqualTo(uv));
    });

    [TestCase("loop")]
    [TestCase("route-barricade")]
    [TestCase("route-rattlesnake")]
    [TestCase("route-lighthouse-road")]
    [TestCase("route-caldera")]
    public void ALongRideStaysInBudgetAndFreesWhatItLeaves(string route) => On(route, (track, scenery) =>
    {
        int Meshes() => Resources.FindObjectsOfTypeAll<Mesh>().Length;
        var lap = track.Main.Length;
        var afterOne = 0;
        for (var n = 0; n < 3; n++)
        {
            for (var m = 0f; m < lap; m += 100f)
            {
                var done = track.Closed ? n * lap : 0f; // a one-way Route is ridden again from its start
                Ride(scenery, done + m, Mathf.Min(done + m + 99.5f, done + lap));
                var triangles = scenery.GetComponentsInChildren<MeshFilter>(true).Where(f => f.sharedMesh).Sum(f => (int)f.sharedMesh.GetIndexCount(0) / 3);
                Assert.That(triangles, Is.LessThan(100_000), $"at {m} m");
                var rider = Flat(track.Main.PoseAt(m + 99.5f).position);
                Assert.That(Vertices(scenery, "posts").Max(v => Vector2.Distance(Flat(v), rider)), Is.LessThan(540f), $"left behind, at {m} m");
            }
            if (n == 0) afterOne = Meshes();
        }
        Assert.That(Meshes(), Is.EqualTo(afterOne));
        Assert.That(scenery.GetComponentsInChildren<SkinnedMeshRenderer>(true), Is.Empty);
        Assert.That(scenery.GetComponentsInChildren<Animation>(true), Is.Empty, "rider models are too heavy for a long Route's crowd");
    });

    [Test]
    public void StretchesBuiltDuringReduceMotionStayHidden() => On("loop", (track, scenery) =>
    {
        Ride(scenery, 100f, 1500f, reducedMotion: true);
        Assert.That(Vertices(scenery, "posts").Concat(Vertices(scenery, "trees")), Is.Empty);
        scenery.Step(1500f, false);
        AssertNoBareRoad(track, scenery, 1500f);
    });

    [TestCase(float.NaN)]
    [TestCase(float.PositiveInfinity)]
    [TestCase(-1e9f)]
    [TestCase(1e9f)]
    public void ABrokenPositionDoesNotBreakTheScene(float meters) => On("loop", (track, scenery) =>
    {
        scenery.Step(100f, false);
        scenery.Step(meters, false);
        scenery.Step(2300f, false);
        AssertNoBareRoad(track, scenery, 2300f);
    });

    [TestCase("loop")]
    [TestCase("route-barricade")]
    [TestCase("route-rattlesnake")]
    [TestCase("route-lighthouse-road")]
    [TestCase("route-caldera")]
    public void TheRoadsideLeavesRoomForRidersAndTheCamera(string route) => On(route, (track, scenery) =>
    {
        foreach (var meters in new[] { 0f, 1100f, 2200f, 3300f })
        {
            scenery.Step(meters, false);
            RideExcitementTests.AssertClear(track, scenery);
        }
    });

    [TestCase("route-sizzle")]
    [TestCase("route-crit")]
    [TestCase("route-summit-speedway")]
    [TestCase("route-tailspin")]
    public void ShortRoutesStillBuildEverythingAtOnce(string route)
    {
        var parent = new GameObject("World");
        try
        {
            var track = new RaceTrack(Text($"Tracks/{route}/racing-line"), route);
            var scenery = RouteScenery.Build(track, Text($"Tracks/{route}/scenery"), Text($"Tracks/{route}/layout"), parent.transform, Spacing);
            Assert.That(scenery.Long, Is.False);
        }
        finally { Object.DestroyImmediate(parent); }
    }
}
