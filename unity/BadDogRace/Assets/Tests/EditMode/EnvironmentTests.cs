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

    static readonly string[] Desert = { "posts", "reflectors", "cacti", "rocks" }, Blown = { "tumbleweed", "dust" },
        Coast = { "posts", "rails", "huts", "grass" }, Aloft = { "gull" },
        Jungle = { "posts", "buds", "ferns", "mushrooms", "lava rocks" }, Glowing = { "firefly", "ember" };

    /// Each Route with the names of its theme's roadside and moving meshes.
    static readonly object[] Routes =
    {
        new object[] { "route-tailspin", Desert, Blown },
        new object[] { "route-rattlesnake", Desert, Blown },
        new object[] { "route-dog-bone", Coast, Aloft },
        new object[] { "route-lighthouse-road", Coast, Aloft },
        new object[] { "route-caldera", Jungle, Glowing },
    };

    /// The Routes whose moving things drift beside the road, in a SceneryDrift.
    static readonly object[] Drifters = { Routes[0], Routes[1], Routes[4] };
    static readonly string[] Seaside = { "route-dog-bone", "route-lighthouse-road" };

    static void On(string route, Action<RaceTrack, RouteScenery> check, string settings = null, float spacing = Spacing, SceneryTheme theme = null)
    {
        var parent = new GameObject("World");
        try
        {
            var track = new RaceTrack(Text($"Tracks/{route}/racing-line"), route);
            var layout = Resources.Load<TextAsset>($"Tracks/{route}/layout"); // Routes only
            var scenery = RouteScenery.Build(track, settings ?? Text($"Tracks/{route}/scenery"), layout ? layout.text : null, parent.transform, spacing, theme);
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
    [TestCase("route-tailspin", 12f, 4)]
    [TestCase("route-rattlesnake", 10f, 4)]
    [TestCase("route-dog-bone", 10f, 3)]
    [TestCase("route-lighthouse-road", 10f, 4)]
    [TestCase("route-caldera", 9f, 4)]
    public void EveryLandmarkClearsTheRoadTheCameraAndOverhead(string route, float width, int kinds)
    {
        var all = RouteScenery.Read(Text($"Tracks/{route}/scenery"));
        Assert.That(all.landmarks.Select(m => m.type).Distinct().Count(), Is.EqualTo(kinds), "every kind of landmark");
        foreach (var mark in all.landmarks)
        {
            var one = FormattableString.Invariant($"{{\"theme\":\"{all.theme}\",\"sea\":\"{all.sea}\",\"landmarks\":[{{\"type\":\"{mark.type}\",\"fromMeters\":{mark.fromMeters},\"toMeters\":{mark.toMeters}}}]}}");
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
                var camera = near.SelectMany(p => new[] { 7.75f, 9.5f }.Select(back => p.position - p.rotation * Vector3.forward * back)).ToArray();
                foreach (var v in Vertices(meshes))
                    Assert.That(camera.Any(c => v.y - c.y > 0.5f && v.y - c.y < RouteScenery.Overhead && Vector2.Distance(Flat(v), Flat(c)) < 0.7f),
                        Is.False, $"{mark.type} at {mark.fromMeters} m is in the camera's path at {v}");
                // Reaches into the ground, even where it drops away beside the road.
                var here = track.Main.PoseAt(mark.fromMeters).position;
                Assert.That(Vertices(meshes).Min(v => v.y), Is.LessThan(here.y - 3f), mark.type);
            }, one, spacing: 0f);
        }
    }

    /// Every Route that has scenery, whatever its environment.
    static string[] Dressed() => System.IO.Directory.GetDirectories("Assets/Resources/Tracks")
        .Select(System.IO.Path.GetFileName).Where(n => Resources.Load<TextAsset>($"Tracks/{n}/scenery")).ToArray();

    /// A face without a normal is shaded wrongly, differently from one GPU to the next.
    [TestCaseSource(nameof(Dressed))]
    public void EveryFaceOfTheSceneryHasANormal(string route) => On(route, (track, scenery) =>
    {
        var flat = new HashSet<string>();
        for (var meters = 0f; meters <= track.Main.Length; meters += 200f)
        {
            scenery.Step(meters, false);
            foreach (var filter in scenery.GetComponentsInChildren<MeshFilter>(true).Where(f => f.sharedMesh))
                if (filter.sharedMesh.normals.Any(n => n.sqrMagnitude < 0.5f)) flat.Add(filter.name);
        }
        Assert.That(flat, Is.Empty);
    });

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
            var tall = Vertices(Meshes(scenery, new[] { "cacti", "rocks", "huts", "ferns", "mushrooms", "lava rocks" })).Select(Flat).ToArray();
            Assert.That(tall, Is.Not.Empty);
            for (var back = 3f; back < RouteScenery.TrapSight - 4f; back += 2f)
                foreach (var side in new[] { -1f, 1f })
                {
                    var beside = Flat(RaceTrack.Offset(track.Main.PoseAt(corner - back), side * (track.WidthMeters / 2f + 2f)).position);
                    Assert.That(tall.Min(v => Vector2.Distance(beside, v)), Is.GreaterThan(1.5f), $"{back} m before {corner} m");
                }
            checkedTraps++;
        }
        Assert.That(checkedTraps, Is.EqualTo(scenery.Traps.Length));
        if (route != "route-lighthouse-road") Assert.That(checkedTraps, Is.GreaterThan(1));
    });

    [TestCaseSource(nameof(Routes))]
    public void TheWholeRideStaysWithinTheTriangleBudget(string route, string[] roadside, string[] drifting) => On(route, (track, scenery) =>
    {
        int most = 0, step = 0;
        var worst = 0f;
        // Ridden a few meters at a time: a long Route builds one stretch a step, so longer strides would never build them all.
        for (var meters = 0f; meters <= track.Main.Length; meters += 2f, step++)
        {
            scenery.Step(meters, false);
            if (step % 5 != 0) continue;
            var now = scenery.GetComponentsInChildren<MeshFilter>(true).Where(f => f.sharedMesh).Sum(f => (int)f.sharedMesh.GetIndexCount(0) / 3);
            if (now > most) (most, worst) = (now, meters);
            if (!scenery.Long) break;
        }
        TestContext.WriteLine($"{route}: {most} triangles at most, at {worst} m");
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

    [TestCaseSource(nameof(Drifters))]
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

    [TestCaseSource(nameof(Drifters))]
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

    [TestCaseSource(nameof(Drifters))]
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

    /// Which side of its nearest stretch of road a place is on, 1 for the right, and how far from it.
    static (int side, float away) OffRoad(RaceTrack track, Vector3 at)
    {
        var nearest = Enumerable.Range(0, (int)track.Main.Length).Select(m => track.Main.PoseAt(m))
            .OrderBy(p => (Flat(p.position) - Flat(at)).sqrMagnitude).First();
        return (Vector3.Dot(at - nearest.position, nearest.rotation * Vector3.right) > 0f ? 1 : -1, Vector2.Distance(Flat(at), Flat(nearest.position)));
    }

    static int SeaSide(string route) => RouteScenery.Read(Text($"Tracks/{route}/scenery")).sea == "right" ? 1 : -1;

    [Test]
    public void TheBeamWheelAndBoatsHoldStillDuringReduceMotionAndGoOnAfter() => On("route-dog-bone", (track, scenery) =>
    {
        var names = new[] { "beam", "wheel", "boat" };
        Matrix4x4[] Poses(string name) => Meshes(scenery, new[] { name }).Select(m => m.transform.localToWorldMatrix).ToArray();
        scenery.Step(60f, false);
        var before = names.Select(Poses).ToArray();
        scenery.Step(60f, false);
        for (var i = 0; i < names.Length; i++)
        {
            Assert.That(Poses(names[i]), Is.Not.Empty, names[i]);
            Assert.That(Poses(names[i]), Is.Not.EqualTo(before[i]), $"the {names[i]} moves");
        }
        var held = names.Select(Poses).ToArray();
        for (var frame = 0; frame < 3; frame++)
        {
            scenery.Step(60f, true);
            for (var i = 0; i < names.Length; i++)
            {
                Assert.That(Poses(names[i]), Is.EqualTo(held[i]), $"the {names[i]} holds still");
                Assert.That(Meshes(scenery, new[] { names[i] }).Any(m => m.gameObject.activeInHierarchy), Is.True, $"the {names[i]} stays in sight");
            }
        }
        scenery.Step(60f, false);
        for (var i = 0; i < names.Length; i++) Assert.That(Poses(names[i]), Is.Not.EqualTo(held[i]), $"the {names[i]} goes on");
    }, theme: new LowTideTheme { Delta = () => 0.4f });

    [Test]
    public void LavaFallsStandBesideTheRoadOnTheUphillSide() => On("route-caldera", (track, scenery) =>
    {
        var falls = scenery.Landmarks.Where(m => m.type == "lava-falls").ToArray();
        Assert.That(falls.Length, Is.EqualTo(2));
        foreach (var mark in falls)
        {
            scenery.Step(mark.fromMeters - 30f, false);
            var road = track.Main.PoseAt(mark.fromMeters);
            // The spiral climbs anticlockwise, so the higher ground is always on the rider's left.
            var near = Meshes(scenery, new[] { "lava" }).Select(m => m.transform.TransformPoint(m.sharedMesh.bounds.center))
                .Where(p => Vector3.Distance(p, road.position) < 40f).ToArray();
            Assert.That(near, Is.Not.Empty, $"{mark.fromMeters} m");
            foreach (var at in near) Assert.That(Vector3.Dot(at - road.position, road.rotation * Vector3.right), Is.LessThan(0f));
        }
    }, spacing: 0f);

    [Test]
    public void LavaFlowsDownAndHoldsStillDuringReduceMotion() => On("route-caldera", (track, scenery) =>
    {
        Transform[] Flow() => Meshes(scenery, new[] { "lava flow" }).Select(m => m.transform.parent).ToArray();
        scenery.Step(3220f, false);
        var flow = Flow();
        Assert.That(flow, Is.Not.Empty);
        var before = flow.Select(f => (f.position.y, f.localScale.x)).ToArray();
        scenery.Step(3220f, false);
        var down = 0;
        for (var i = 0; i < flow.Length; i++)
            // Falling, or starting again at the top, which it may only do from next to nothing.
            if (flow[i].position.y < before[i].y - 0.01f) down++;
            else Assert.That(before[i].x, Is.LessThan(0.3f), "climbed back up in plain sight");
        Assert.That(down, Is.GreaterThan(flow.Length / 2), "falls");
        var held = flow.Select(f => f.localToWorldMatrix).ToArray();
        for (var frame = 0; frame < 3; frame++)
        {
            scenery.Step(3220f, true);
            Assert.That(flow.Select(f => f.localToWorldMatrix), Is.EqualTo(held), "holds still");
            Assert.That(flow.All(f => f.gameObject.activeInHierarchy), Is.True, "stays in sight");
        }
        scenery.Step(3220f, false);
        Assert.That(flow.Select(f => f.localToWorldMatrix), Is.Not.EqualTo(held), "goes on");
    }, spacing: 0f, theme: new HothouseTheme { Delta = () => 0.1f });

    [Test]
    public void EmbersRiseAndFadeRatherThanJumpBackDown()
    {
        var time = 0f;
        On("route-caldera", (track, scenery) =>
        {
            scenery.Step(500f, false);
            var embers = Motes(scenery, new[] { "ember" });
            float Size(Transform mote) => mote.gameObject.activeInHierarchy ? mote.localScale.x : 0f;
            var rose = 0;
            for (var frame = 0; frame < 100; frame++)
            {
                var before = embers.Select(m => (size: Size(m), y: m.position.y)).ToArray();
                time += 0.05f;
                scenery.Step(500f, false);
                for (var i = 0; i < embers.Length; i++)
                {
                    var (size, y) = (Size(embers[i]), embers[i].position.y);
                    if (size <= 0f || before[i].size <= 0f) continue;
                    if (y > before[i].y + 0.01f) rose++;
                    Assert.That(Mathf.Abs(size - before[i].size), Is.LessThan(0.25f), "blinked");
                    if (y < before[i].y - 0.5f) Assert.That(Mathf.Max(size, before[i].size), Is.LessThan(0.25f), "jumped down in sight");
                }
            }
            Assert.That(rose, Is.GreaterThan(embers.Length * 40), "rising");
        }, theme: new HothouseTheme { Clock = () => time });
    }

    [TestCaseSource(nameof(Seaside))]
    public void GullsStayNearTheRiderAndNeverComeLowOverTheRoad(string route)
    {
        var theme = new LowTideTheme { Delta = () => 0.7f };
        On(route, (track, scenery) =>
        {
            var road = Enumerable.Range(0, (int)track.Main.Length).Select(i => track.Main.PoseAt(i).position)
                .ToLookup(p => (Mathf.FloorToInt(p.x / 8f), Mathf.FloorToInt(p.z / 8f)));
            var pool = Meshes(scenery, Aloft).Length;
            Assert.That(pool, Is.GreaterThan(0));
            var seen = 0;
            var places = Enumerable.Range(0, 120).Select(i => i * 13f).Concat(new[] { track.Main.Length, 1e9f, -1e9f, float.NaN, 500f });
            foreach (var meters in places)
            {
                scenery.Step(meters, false);
                if (!float.IsFinite(meters)) continue;
                var rider = Flat(track.Main.PoseAt(meters).position);
                var shown = Meshes(scenery, Aloft).Where(m => m.gameObject.activeInHierarchy).ToArray();
                seen += shown.Length;
                foreach (var v in Vertices(shown))
                {
                    if (Vector2.Distance(Flat(v), rider) > 140f) Assert.Fail($"left behind, at {meters} m");
                    var (x, z) = (Mathf.FloorToInt(v.x / 8f), Mathf.FloorToInt(v.z / 8f));
                    for (var dx = -1; dx <= 1; dx++)
                        for (var dz = -1; dz <= 1; dz++)
                            foreach (var p in road[(x + dx, z + dz)])
                                if (Vector2.Distance(Flat(v), Flat(p)) < track.WidthMeters / 2f + 1f && v.y - p.y < RouteScenery.Overhead)
                                    Assert.Fail($"a gull {v.y - p.y:F1} m over the road, rider at {meters} m");
                }
            }
            Assert.That(Meshes(scenery, Aloft).Length, Is.EqualTo(pool), "a fixed pool");
            Assert.That(seen, Is.GreaterThan(places.Count() * pool / 2), "mostly in sight");
        }, theme: theme);
    }

    [TestCaseSource(nameof(Seaside))]
    public void GullsKeepOutOfTheFerrisWheel(string route)
    {
        var theme = new LowTideTheme { Delta = () => 0.35f };
        On(route, (track, scenery) =>
        {
            var hubs = Meshes(scenery, new[] { "wheel" }).Select(m => m.transform.TransformPoint(m.sharedMesh.bounds.center)).ToArray();
            Assert.That(hubs, Is.Not.Empty);
            foreach (var mark in scenery.Landmarks.Where(m => m.type == "pier-wheel"))
                for (var meters = mark.fromMeters - 100f; meters <= mark.fromMeters + 40f; meters += 0.5f)
                {
                    scenery.Step(meters, false);
                    var gulls = Meshes(scenery, Aloft).Where(m => m.gameObject.activeInHierarchy);
                    foreach (var v in Vertices(gulls))
                        if (hubs.Any(hub => Vector3.Distance(v, hub) < 12f)) Assert.Fail($"a gull in the wheel at {mark.fromMeters} m, rider at {meters} m");
                }
        }, theme: theme);
    }

    [TestCaseSource(nameof(Seaside))]
    public void BoatsFloatOnTheSeaSideWellAwayFromTheRoad(string route) => On(route, (track, scenery) =>
    {
        var level = Enumerable.Range(0, (int)track.Main.Length).Min(m => track.Main.PoseAt(m).position.y);
        var boats = 0;
        for (var meters = 0f; meters <= track.Main.Length; meters += track.Main.Length / 14f)
        {
            scenery.Step(meters, false);
            foreach (var boat in Meshes(scenery, new[] { "boat" }).Where(m => m.gameObject.activeInHierarchy))
            {
                var (side, away) = OffRoad(track, boat.transform.position);
                Assert.That(side, Is.EqualTo(SeaSide(route)), $"ashore at {meters} m");
                Assert.That(away, Is.GreaterThan(30f), $"near the road at {meters} m");
                Assert.That(boat.transform.position.y, Is.LessThan(level - 1.5f), $"above the water at {meters} m");
                boats++;
            }
        }
        Assert.That(boats, Is.GreaterThan(20));
    });

    [TestCaseSource(nameof(Seaside))]
    public void ThePierAndItsWheelStandOnTheSeaSide(string route) => On(route, (track, scenery) =>
    {
        var piers = Meshes(scenery, new[] { "pier", "wheel" });
        Assert.That(piers, Is.Not.Empty);
        foreach (var v in Vertices(piers).Where((_, i) => i % 7 == 0))
        {
            var (side, away) = OffRoad(track, v);
            Assert.That(side, Is.EqualTo(SeaSide(route)), $"across the road at {v}");
            Assert.That(away, Is.GreaterThan(track.WidthMeters / 2f + 1f));
        }
    }, spacing: 0f);
}
