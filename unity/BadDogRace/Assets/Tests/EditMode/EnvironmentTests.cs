using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;
using UnityEngine;
using Object = UnityEngine.Object;

/// What every environment promises about its landmarks, roadside and drifting things. Each one adds its Routes here.
public class EnvironmentTests
{
    const float Spacing = 4f;

    static string Text(string path) => Resources.Load<TextAsset>(path).text;
    static Vector2 Flat(Vector3 p) => new Vector2(p.x, p.z);

    /// Each Route with the names of its theme's roadside and drifting meshes.
    static readonly object[] Routes =
    {
        new object[] { "route-tailspin", new[] { "posts", "reflectors", "cacti", "rocks" }, new[] { "tumbleweed", "dust" } },
        new object[] { "route-rattlesnake", new[] { "posts", "reflectors", "cacti", "rocks" }, new[] { "tumbleweed", "dust" } },
    };

    static void On(string route, Action<RaceTrack, RouteScenery> check, string settings = null, float spacing = Spacing)
    {
        var parent = new GameObject("World");
        try
        {
            var track = new RaceTrack(Text($"Tracks/{route}/racing-line"), route);
            var scenery = RouteScenery.Build(track, settings ?? Text($"Tracks/{route}/scenery"), Text($"Tracks/{route}/layout"), parent.transform, spacing);
            Assert.That(scenery, Is.Not.Null, route);
            check(track, scenery);
        }
        finally { Object.DestroyImmediate(parent); }
    }

    static MeshFilter[] Meshes(RouteScenery scenery, string[] names) => scenery.GetComponentsInChildren<MeshFilter>(true)
        .Where(m => m.sharedMesh && names.Contains(m.name)).ToArray();

    static IEnumerable<Vector3> Vertices(IEnumerable<MeshFilter> meshes) =>
        meshes.SelectMany(m => m.sharedMesh.vertices.Select(v => m.transform.TransformPoint(v)));

    /// Each landmark in a Route's settings, built alone. Both widths, 12 m and 10 m, have every kind.
    [TestCase("route-tailspin", 12f)]
    [TestCase("route-rattlesnake", 10f)]
    public void EveryLandmarkClearsTheRoadTheCameraAndOverhead(string route, float width)
    {
        var all = RouteScenery.Read(Text($"Tracks/{route}/scenery"));
        Assert.That(all.landmarks.Select(m => m.type).Distinct().Count(), Is.EqualTo(4), "every kind of landmark");
        foreach (var mark in all.landmarks)
        {
            var one = FormattableString.Invariant($"{{\"theme\":\"{all.theme}\",\"landmarks\":[{{\"type\":\"{mark.type}\",\"fromMeters\":{mark.fromMeters},\"toMeters\":{mark.toMeters}}}]}}");
            On(route, (track, scenery) =>
            {
                Assert.That(track.WidthMeters, Is.EqualTo(width));
                var landmarks = scenery.transform.Find("landmarks");
                var meshes = landmarks.GetComponentsInChildren<MeshFilter>(true);
                Assert.That(meshes, Is.Not.Empty, mark.type);
                // Nothing over the road comes lower than the overhead limit.
                RideExcitementTests.AssertClear(track, landmarks, RouteScenery.Overhead);
                var near = Enumerable.Range((int)mark.fromMeters - 80, (int)(mark.toMeters - mark.fromMeters) + 160)
                    .Select(m => track.Main.PoseAt(m)).ToArray();
                var camera = near.SelectMany(p => new[] { 6f, 9.5f }.Select(back => p.position - p.rotation * Vector3.forward * back)).ToArray();
                foreach (var v in Vertices(meshes))
                    Assert.That(camera.Any(c => v.y - c.y > 0.5f && v.y - c.y < RouteScenery.Overhead && Vector2.Distance(Flat(v), Flat(c)) < 0.7f),
                        Is.False, $"{mark.type} at {mark.fromMeters} m is in the camera's path at {v}");
                // Reaches into the ground, even where it drops away beside the road.
                var here = track.Main.PoseAt(mark.fromMeters).position;
                Assert.That(Vertices(meshes).Min(v => v.y), Is.LessThan(here.y - 3f), mark.type);
            }, one, spacing: 0f);
        }
    }

    [TestCaseSource(nameof(Routes))]
    public void TheRoadsideLeavesRoomForRidersAndTheCamera(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        for (var meters = 0f; meters <= track.Main.Length; meters += 900f)
        {
            scenery.Step(meters, false);
            foreach (var name in roadside) Assert.That(Meshes(scenery, new[] { name }), Is.Not.Empty, name);
            RideExcitementTests.AssertClear(track, scenery);
            if (!scenery.Long) break;
        }
    });

    [TestCaseSource(nameof(Routes))]
    public void NothingTallStandsInFrontOfASpeedTrapSign(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        var checkedTraps = 0;
        foreach (var corner in scenery.Traps)
        {
            scenery.Step(corner - 20f, false);
            var tall = Vertices(Meshes(scenery, new[] { "cacti", "rocks" })).Select(Flat).ToArray();
            Assert.That(tall, Is.Not.Empty);
            for (var back = 3f; back < RouteScenery.TrapSight - 4f; back += 2f)
                foreach (var side in new[] { -1f, 1f })
                {
                    var beside = Flat(RaceTrack.Offset(track.Main.PoseAt(corner - back), side * (track.WidthMeters / 2f + 2f)).position);
                    Assert.That(tall.Min(v => Vector2.Distance(beside, v)), Is.GreaterThan(1.5f), $"{back} m before {corner} m");
                }
            checkedTraps++;
        }
        Assert.That(checkedTraps, Is.GreaterThan(1));
    });

    [TestCaseSource(nameof(Routes))]
    public void TheWholeRideStaysWithinTheTriangleBudget(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        var most = 0;
        for (var meters = 0f; meters <= track.Main.Length; meters += 20f)
        {
            scenery.Step(meters, false);
            most = Mathf.Max(most, scenery.GetComponentsInChildren<MeshFilter>(true).Where(f => f.sharedMesh).Sum(f => (int)f.sharedMesh.GetIndexCount(0) / 3));
            if (!scenery.Long) break;
        }
        TestContext.WriteLine($"{route}: {most} triangles at most");
        Assert.That(most, Is.LessThan(100_000));
    });

    [TestCaseSource(nameof(Routes))]
    public void ReduceMotionHidesTheRoadsideAndDriftingThingsAndBringsThemBack(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        int Shown(string name) => scenery.GetComponentsInChildren<MeshFilter>().Count(m => m.name == name);
        scenery.Step(100f, false);
        var landmarks = scenery.transform.Find("landmarks").gameObject;
        foreach (var name in roadside.Concat(drifting)) Assert.That(Shown(name), Is.GreaterThan(0), name);
        scenery.Step(700f, true);
        foreach (var name in roadside.Concat(drifting)) Assert.That(Shown(name), Is.EqualTo(0), name);
        Assert.That(landmarks.activeInHierarchy, Is.True);
        scenery.Step(700f, false);
        foreach (var name in roadside.Concat(drifting)) Assert.That(Shown(name), Is.GreaterThan(0), name);
    });

    [TestCaseSource(nameof(Routes))]
    public void DriftingThingsStayNearTheRiderAndNeverOnTheRoad(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        var half = track.WidthMeters / 2f;
        (int, int) Cell(Vector2 p) => (Mathf.FloorToInt(p.x / half), Mathf.FloorToInt(p.y / half));
        var road = Enumerable.Range(0, (int)track.Main.Length).Select(i => Flat(track.Main.PoseAt(i).position)).ToLookup(Cell);
        bool OnRoad(Vector2 v)
        {
            var (x, y) = Cell(v);
            for (var dx = -1; dx <= 1; dx++)
                for (var dy = -1; dy <= 1; dy++)
                    if (road[(x + dx, y + dy)].Any(p => (p - v).sqrMagnitude < half * half)) return true;
            return false;
        }
        var pool = Meshes(scenery, drifting).Length;
        Assert.That(pool, Is.GreaterThan(0));
        var seen = 0;
        // Along the whole road, then a broken-looking jump and back.
        var places = Enumerable.Range(0, (int)(track.Main.Length / 45f)).Select(i => i * 45f).Concat(new[] { track.Main.Length, 1e9f, -1e9f, 500f });
        foreach (var meters in places)
        {
            scenery.Step(meters, false);
            var shown = scenery.GetComponentsInChildren<MeshFilter>().Where(m => drifting.Contains(m.name)).ToArray();
            var rider = Flat(track.Main.PoseAt(meters).position);
            foreach (var v in Vertices(shown).Select(Flat))
            {
                if (Vector2.Distance(v, rider) > 120f) Assert.Fail($"left behind, at {meters} m");
                if (OnRoad(v)) Assert.Fail($"on the road, rider at {meters} m");
            }
            seen += shown.Length;
        }
        Assert.That(Meshes(scenery, drifting).Length, Is.EqualTo(pool), "a fixed pool");
        Assert.That(seen, Is.GreaterThan(places.Count() * pool / 2), "mostly in sight");
    });

    /// The drifting things themselves, shown or not.
    static Transform[] Motes(RouteScenery scenery, string[] names) => Meshes(scenery, names).Select(m => m.transform.parent).ToArray();

    [TestCaseSource(nameof(Routes))]
    public void DriftingThingsNeverPassThroughALandmark(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        foreach (var mark in scenery.Landmarks)
            for (var meters = mark.fromMeters - 60f; meters <= mark.toMeters + 10f; meters += 1f)
            {
                scenery.Step(meters, false);
                var places = Enumerable.Range((int)mark.fromMeters, (int)(mark.toMeters - mark.fromMeters) + 1)
                    .Select(m => Flat(track.Main.PoseAt(m).position)).ToArray();
                foreach (var mote in Motes(scenery, drifting).Where(m => m.gameObject.activeInHierarchy))
                    Assert.That(places.Min(p => Vector2.Distance(p, Flat(mote.position))), Is.GreaterThan(track.WidthMeters / 2f - 0.5f).And.Not.NaN);
                foreach (var mote in Motes(scenery, drifting).Where(m => m.gameObject.activeInHierarchy))
                {
                    var along = Enumerable.Range((int)mark.fromMeters - 30, (int)(mark.toMeters - mark.fromMeters) + 60)
                        .OrderBy(m => Vector2.Distance(Flat(track.Main.PoseAt(m).position), Flat(mote.position))).First();
                    Assert.That(along < mark.fromMeters - 5f || along > mark.toMeters + 5f, Is.True,
                        $"{mote.name} is among the {mark.type} at {mark.fromMeters} m, rider at {meters} m");
                }
            }
    });

    [TestCaseSource(nameof(Routes))]
    public void DriftingThingsNeverPopIntoOrOutOfSight(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        const float small = 0.25f;
        scenery.Step(0f, false);
        var motes = Motes(scenery, drifting);
        float Size(Transform mote) => mote.gameObject.activeInHierarchy ? mote.localScale.x : 0f;
        var before = motes.Select(m => (size: Size(m), at: m.position)).ToArray();
        var appeared = 0;
        for (var meters = 0.5f; meters < 900f; meters += 0.5f)
        {
            scenery.Step(meters, false);
            var rider = track.Main.PoseAt(meters);
            // Anything well behind the rider is behind the camera too.
            bool InView(Vector3 at) => Vector3.Dot(at - rider.position, rider.rotation * Vector3.forward) > -8f;
            for (var i = 0; i < motes.Length; i++)
            {
                var (size, at) = (Size(motes[i]), motes[i].position);
                var moved = Vector3.Distance(at, before[i].at) > 4f;
                if (moved && InView(at)) Assert.That(size, Is.LessThan(small), $"popped in at {meters} m");
                if (moved && InView(before[i].at)) Assert.That(before[i].size, Is.LessThan(small), $"popped out at {meters} m");
                if (!moved && InView(at)) Assert.That(Mathf.Abs(size - before[i].size), Is.LessThan(small), $"blinked at {meters} m");
                if (moved && size >= 0f) appeared++;
                before[i] = (size, at);
            }
        }
        Assert.That(appeared, Is.GreaterThan(motes.Length), "some start again up the road");
    });

    [TestCaseSource(nameof(Routes))]
    public void SpacingZeroLeavesOutDriftingThings(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        scenery.Step(100f, false);
        Assert.That(Meshes(scenery, roadside.Concat(drifting).ToArray()), Is.Empty);
    }, spacing: 0f);
}
