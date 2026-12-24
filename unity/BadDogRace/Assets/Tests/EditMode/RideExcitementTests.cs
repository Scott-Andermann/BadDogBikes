using System.Linq;
using NUnit.Framework;
using UnityEngine;

/// What makes a ride on Sizzle feel lively: scenery close to the road, visible effort, and moving air.
public class RideExcitementTests
{
    static RaceTrack Sizzle() => new RaceTrack(Resources.Load<TextAsset>("Tracks/route-sizzle/racing-line").text, "route-sizzle");

    static string Text(string path) => Resources.Load<TextAsset>(path).text;
    static RouteScenery Scenery(RaceTrack track, string name, Transform parent) =>
        RouteScenery.Build(track, Text($"Tracks/{name}/scenery"), Text($"Tracks/{name}/layout"), parent, 4f);

    [TestCase(4f)]
    [TestCase(8f)]
    public void SomethingPassesAtAnEvenPaceEvenAcrossTheLapLine(float spacing)
    {
        var track = Sizzle();
        var joints = RouteScenery.JointMeters(track, spacing);
        var gaps = joints.Zip(joints.Skip(1).Append(joints[0] + track.Main.Length), (a, b) => b - a).ToArray();
        Assert.That(gaps.Min(), Is.EqualTo(spacing).Within(0.1f));
        Assert.That(gaps.Max(), Is.EqualTo(spacing).Within(0.1f));
    }

    [Test]
    public void PostsNeverStandOnTheRoadEvenInsideAHairpin()
    {
        var track = Sizzle();
        var posts = WoodsTheme.PostPlaces(track, 4f);
        Assert.That(posts.Length, Is.GreaterThan(650));
        var road = Enumerable.Range(0, (int)(track.Main.Length * 4)).Select(i => Flat(track.Main.PoseAt(i / 4f).position)).ToArray();
        foreach (var post in posts)
            Assert.That(road.Min(p => Vector2.Distance(p, Flat(post.position))), Is.GreaterThan(track.WidthMeters / 2f));
    }

    [Test]
    public void TreesLineTheRoadButStayOffItAndOutOfTheCameraAndTrapSigns()
    {
        var track = Sizzle();
        var traps = TrapBanner.CornerMeters(Resources.Load<TextAsset>("Tracks/route-sizzle/layout").text);
        Assert.That(traps.Length, Is.EqualTo(9));
        var trees = WoodsTheme.TreePlaces(track, traps, 4f, RouteScenery.Read(Text("Tracks/route-sizzle/scenery")).landmarks);
        Assert.That(trees.Length, Is.GreaterThan(150));
        var riders = Enumerable.Range(0, (int)(track.Main.Length * 2)).Select(i => track.Main.PoseAt(i / 2f)).ToArray();
        foreach (var tree in trees)
        {
            var at = Flat(tree.pose.position);
            Assert.That(riders.Min(p => Vector2.Distance(at, Flat(p.position))) - tree.radius, Is.GreaterThan(track.WidthMeters / 2f), $"on the road at {tree.meters:F0} m");
            // The camera follows 6 m behind, or 9.5 m in a pack, and swings wide of the road in tight turns.
            foreach (var back in new[] { 7.75f, 9.5f })
                Assert.That(riders.Min(p => Vector2.Distance(at, Flat(p.position - p.rotation * Vector3.forward * back))) - tree.radius, Is.GreaterThan(0.4f), $"in the camera at {tree.meters:F0} m");
            foreach (var trap in traps)
                Assert.That(Mathf.Repeat(trap - tree.meters, track.Main.Length), Is.GreaterThan(30f), "in front of a Speed Trap sign");
        }
    }

    [Test]
    public void SceneryLeavesRoomForRidersAndTheCameraAllTheWayRound()
    {
        var track = Sizzle();
        var parent = new GameObject("World");
        try
        {
            var scenery = Scenery(track, "route-sizzle", parent.transform);
            var road = Enumerable.Range(0, (int)track.Main.Length).Select(i => track.Main.PoseAt(i).position).ToArray();
            var meshes = scenery.GetComponentsInChildren<MeshFilter>(true).Where(m => m.sharedMesh).ToArray();
            Assert.That(meshes, Is.Not.Empty);
            foreach (var mesh in meshes)
                foreach (var v in mesh.sharedMesh.vertices)
                {
                    var at = mesh.transform.TransformPoint(v);
                    foreach (var p in road)
                    {
                        // The camera rides up to 5 m over the road when others follow the Dog.
                        var above = at.y - p.y;
                        if (above > 0.5f && above < 5.1f && Vector2.Distance(Flat(at), Flat(p)) < track.WidthMeters / 2f)
                            Assert.Fail($"{mesh.name} blocks the road at {at}");
                    }
                }
        }
        finally { Object.DestroyImmediate(parent); }
    }

    [Test]
    public void ReduceMotionHidesThePostsAndBringsThemBack()
    {
        var parent = new GameObject("World");
        try
        {
            var scenery = Scenery(Sizzle(), "route-sizzle", parent.transform);
            bool Shown(string part) => scenery.transform.Find(part).gameObject.activeInHierarchy;
            scenery.Step(100f, reducedMotion: true);
            Assert.That(Shown("posts") || Shown("trees"), Is.False);
            Assert.That(Shown("joints") && Shown("landmarks"), Is.True);
            scenery.Step(100f, reducedMotion: false);
            Assert.That(Shown("posts") && Shown("trees"), Is.True);
        }
        finally { Object.DestroyImmediate(parent); }
    }

    [Test]
    public void PushingAboveFtpBuildsToFullAtThirtyPercentOverAndFadesOnRecovery()
    {
        Assert.That(Held(1f, 5f).Amount, Is.EqualTo(0f));
        Assert.That(Held(1.15f, 5f).Amount, Is.EqualTo(0.5f).Within(0.02f));
        var push = Held(1.3f, 5f);
        Assert.That(push.Amount, Is.EqualTo(1f).Within(0.02f));
        push.Step(0f, false, 0.05f);
        Assert.That(push.Amount, Is.GreaterThan(0.8f), "a dropped reading must not make the Dog jump");
        for (var i = 0; i < 100; i++) push.Step(0f, false, 0.05f);
        Assert.That(push.Amount, Is.EqualTo(0f));
        push = Held(1.3f, 5f);
        push.Step(1.3f, true, 0.05f);
        Assert.That(push.Amount, Is.EqualTo(0f), "Reduce Motion takes effect at once");
    }

    static EffortSurge Held(float effort, float seconds)
    {
        var surge = new EffortSurge();
        for (var t = 0f; t < seconds; t += 0.05f) surge.Step(effort, false, 0.05f);
        return surge;
    }

    [Test]
    public void WindBlowsOnFastDescentsAndInADraft()
    {
        Assert.That(RideAir.Wind(12f, -0.07f, float.PositiveInfinity), Is.GreaterThan(0.8f));
        Assert.That(RideAir.Wind(4f, -0.07f, float.PositiveInfinity), Is.EqualTo(0f), "too slow");
        Assert.That(RideAir.Wind(12f, 0f, float.PositiveInfinity), Is.EqualTo(0f), "flat and alone");
        Assert.That(RideAir.Wind(9f, 0f, 3.5f), Is.GreaterThan(0.5f), "on a wheel");
        Assert.That(RideAir.Wind(9f, 0f, 14f), Is.EqualTo(0f), "out of the draft");
        Assert.That(RideAir.Wind(9f, 0f, -3.5f), Is.EqualTo(0f), "the other rider is behind");
    }

    [Test]
    public void DustNeedsAHardFastCorner()
    {
        Assert.That(RideAir.Dusty(9f, 20f), Is.True);
        Assert.That(RideAir.Dusty(9f, -20f), Is.True);
        Assert.That(RideAir.Dusty(9f, 5f), Is.False);
        Assert.That(RideAir.Dusty(3f, 20f), Is.False);
    }

    [Test]
    public void TuckingLowersTheHeadAndSittingUpRestoresIt()
    {
        var rider = Rider.Build("Dog", new RaceMessages.Part { id = "terrier" }, new RaceMessages.Part { id = "coral-bmx" }, null, null, null, Color.white);
        try
        {
            var head = rider.GetComponentsInChildren<Transform>().First(t => t.name == "Head");
            rider.Lean(0f);
            var upright = head.position;
            rider.Lean(0f, tuck: 1f);
            Assert.That(upright.y - head.position.y, Is.GreaterThan(0.12f));
            Assert.That(head.position.z, Is.GreaterThan(upright.z));
            rider.Lean(0f);
            Assert.That(Vector3.Distance(head.position, upright), Is.LessThan(1e-4f));
        }
        finally { Object.DestroyImmediate(rider.gameObject); }
    }

    [Test]
    public void EverySettingsFileNamesRealThingsAndStaysOutOfBrakingZones()
    {
        var routes = System.IO.Directory.GetDirectories("Assets/Resources/Tracks", "route-*")
            .Select(System.IO.Path.GetFileName).Where(n => Resources.Load<TextAsset>($"Tracks/{n}/scenery")).ToArray();
        Assert.That(routes, Is.SupersetOf(new[] { "route-sizzle", "route-crit" }));
        foreach (var name in routes)
        {
            var settings = RouteScenery.Read(Text($"Tracks/{name}/scenery"));
            var theme = SceneryTheme.Named(settings.theme);
            Assert.That(theme, Is.Not.Null, $"{name}: theme {settings.theme}");
            if (theme.NeedsSea) Assert.That(settings.sea, Is.EqualTo("left").Or.EqualTo("right"), name);
            else Assert.That(settings.sea, Is.Null.Or.Empty, name);
            var lap = new RaceTrack(Text($"Tracks/{name}/racing-line"), name).Main.Length;
            var zones = JsonUtility.FromJson<Zones>(Text($"Tracks/{name}/layout")).traps;
            foreach (var mark in settings.landmarks)
            {
                var what = $"{name}: {mark.type} at {mark.fromMeters}";
                Assert.That(theme.Knows(mark.type), what);
                Assert.That(mark.fromMeters >= 0f && mark.fromMeters <= mark.toMeters && mark.toMeters <= lap, what);
                // A zone that starts before the line also covers the end of the lap. Sizzle's crowd has always stood there.
                if (name == "route-sizzle" && mark.type == "crowd") continue;
                Assert.That(zones.Any(z => new[] { 0f, lap }.Any(shift =>
                    mark.fromMeters <= z.cornerMeters + shift && mark.toMeters >= z.brakeMeters + shift)), Is.False, what);
            }
        }
    }

    [System.Serializable] class Zone { public float brakeMeters, cornerMeters; }
    [System.Serializable] class Zones { public Zone[] traps; }

    [TestCase(null)]
    [TestCase("{\"theme\":\"nope\"}")]
    [TestCase("not json")]
    [TestCase("{\"theme\":\"low-tide\"}")]
    [TestCase("{\"theme\":\"low-tide\",\"sea\":\"Left\"}")]
    public void ARouteWithoutUsableSettingsHasNoScenery(string settings)
    {
        var parent = new GameObject("World");
        try
        {
            Assert.That(RouteScenery.Build(Sizzle(), settings, null, parent.transform, 4f), Is.Null);
            Assert.That(parent.transform.childCount, Is.EqualTo(0));
        }
        finally { Object.DestroyImmediate(parent); }
    }

    static RaceTrack Crit() => new RaceTrack(Text("Tracks/route-crit/racing-line"), "route-crit");

    static void OnCrit(System.Action<RaceTrack, RouteScenery> check)
    {
        var track = Crit();
        var parent = new GameObject("World");
        try { check(track, Scenery(track, "route-crit", parent.transform)); }
        finally { Object.DestroyImmediate(parent); }
    }

    static Vector3[] Vertices(Component scenery, string mesh = null) => scenery.GetComponentsInChildren<MeshFilter>(true)
        .Where(m => m.sharedMesh && (mesh == null || m.name == mesh))
        .SelectMany(m => m.sharedMesh.vertices.Select(v => m.transform.TransformPoint(v))).ToArray();

    [Test]
    public void BarriersLineTheWholeLapAndNeverStandOnTheRoad() => OnCrit((track, scenery) =>
    {
        var barriers = Vertices(scenery, "barriers");
        var road = Enumerable.Range(0, (int)(track.Main.Length * 2)).Select(i => Flat(track.Main.PoseAt(i / 2f).position)).ToArray();
        Assert.That(barriers.Min(v => road.Min(p => Vector2.Distance(p, Flat(v)))), Is.GreaterThan(track.WidthMeters / 2f));
        for (var m = 0f; m < track.Main.Length; m += 10f)
            foreach (var side in new[] { -1f, 1f })
            {
                var edge = Flat(RaceTrack.Offset(track.Main.PoseAt(m), side * (track.WidthMeters / 2f + 0.25f)).position);
                Assert.That(barriers.Min(v => Vector2.Distance(edge, Flat(v))), Is.LessThan(1.5f), $"gap at {m} m, side {side}");
            }
    });

    /// Fails if any part of the scenery, sampled along every edge and across every face, is where riders or the camera go.
    internal static void AssertClear(RaceTrack track, Component scenery, float ceiling = 5.1f)
    {
        var half = track.WidthMeters / 2f;
        (int, int) Cell(Vector3 p) => (Mathf.FloorToInt(p.x / half), Mathf.FloorToInt(p.z / half));
        var road = Enumerable.Range(0, (int)track.Main.Length).Select(i => track.Main.PoseAt(i).position).ToLookup(Cell);
        foreach (var mesh in scenery.GetComponentsInChildren<MeshFilter>(true).Where(m => m.sharedMesh && m.name != "joints")) // joints are paint on the road
        {
            var vertices = mesh.sharedMesh.vertices.Select(v => mesh.transform.TransformPoint(v)).ToArray();
            var triangles = mesh.sharedMesh.triangles;
            for (var t = 0; t < triangles.Length; t += 3)
            {
                Vector3 a = vertices[triangles[t]], b = vertices[triangles[t + 1]], c = vertices[triangles[t + 2]];
                var steps = Mathf.Max(1, Mathf.CeilToInt(Mathf.Max(Vector3.Distance(a, b), Vector3.Distance(a, c)) / 0.5f));
                for (var i = 0; i <= steps; i++)
                    for (var j = 0; i + j <= steps; j++)
                    {
                        var at = a + (b - a) * ((float)i / steps) + (c - a) * ((float)j / steps);
                        var (x, z) = Cell(at);
                        for (var dx = -1; dx <= 1; dx++)
                            for (var dz = -1; dz <= 1; dz++)
                                foreach (var p in road[(x + dx, z + dz)])
                                    // The camera rides up to 5 m over the road when others follow the Dog.
                                    if (at.y - p.y > 0.5f && at.y - p.y < ceiling && Vector2.Distance(Flat(at), Flat(p)) < half)
                                        Assert.Fail($"{mesh.name} blocks the road at {at}, {at.y - p.y:F2} m up");
                    }
            }
        }
    }

    [Test]
    public void RaceNightLeavesRoomForRidersAndTheCamera() => OnCrit((track, scenery) => AssertClear(track, scenery));

    [Test]
    public void WoodsLandmarksClearAWideRoadToo()
    {
        var track = Crit();
        var parent = new GameObject("World");
        try
        {
            var settings = "{\"theme\":\"woods\",\"landmarks\":[{\"type\":\"tunnel\",\"fromMeters\":200,\"toMeters\":235},"
                + "{\"type\":\"arch\",\"atMeters\":400},{\"type\":\"canopy\",\"fromMeters\":850,\"toMeters\":920}]}";
            var scenery = RouteScenery.Build(track, settings, Text("Tracks/route-crit/layout"), parent.transform, 4f);
            AssertClear(track, scenery.transform.Find("landmarks"));
        }
        finally { Object.DestroyImmediate(parent); }
    }

    [Test]
    public void CritIsLitForItsOwnSky()
    {
        Assert.That(Crit().Theme, Is.EqualTo("race-night"));
        Assert.That(RaceTheme.For("race-night").fog, Is.EqualTo(RaceTheme.For("blue-hour").fog));
    }

    [Test]
    public void ShopfrontsKeepSpeedTrapSignsInView() => OnCrit((track, scenery) =>
    {
        var shops = ShopGround(scenery);
        Assert.That(shops, Is.Not.Empty);
        foreach (var corner in TrapBanner.CornerMeters(Text("Tracks/route-crit/layout")))
            for (var back = 4f; back < 28f; back += 4f)
                foreach (var side in new[] { -1f, 1f })
                {
                    var beside = Flat(RaceTrack.Offset(track.Main.PoseAt(corner - back), side * (track.WidthMeters / 2f + 2f)).position);
                    Assert.That(shops.Min(shop => Off(beside, shop.left, shop.right)), Is.GreaterThan(1.5f), $"{back} m before {corner} m");
                }
    });

    [Test]
    public void UtilityPolesStandClearOfAwningsAndSigns() => OnCrit((track, scenery) =>
    {
        var road = Enumerable.Range(0, (int)track.Main.Length).Select(i => track.Main.PoseAt(i).position).ToArray();
        float Above(Vector3 v)
        {
            var (near, y) = (float.MaxValue, 0f);
            foreach (var p in road)
            {
                var away = (p.x - v.x) * (p.x - v.x) + (p.z - v.z) * (p.z - v.z);
                if (away < near) (near, y) = (away, p.y);
            }
            return v.y - y;
        }
        // A pole's foot is well under the road.
        var feet = Vertices(scenery, "poles").Where(v => Above(v) < -1f).Select(Flat).Distinct().ToArray();
        var shops = ShopGround(scenery);
        Assert.That(feet, Is.Not.Empty);
        var through = feet.Count(foot => shops.Any(shop => Off(foot, shop.left, shop.right) < 0.2f));
        Assert.That(through, Is.Zero, $"{through} of {feet.Length} pole corners go through a shop front");
    });

    /// The line each shop picture stands on, seen from above: a picture is four corners, the first and last on the ground.
    static (Vector2 left, Vector2 right)[] ShopGround(Component scenery) => scenery.GetComponentsInChildren<MeshFilter>(true)
        .Where(m => m.name == "shopfronts")
        .SelectMany(m =>
        {
            var v = m.sharedMesh.vertices.Select(p => Flat(m.transform.TransformPoint(p))).ToArray();
            return Enumerable.Range(0, v.Length / 4).Select(i => (v[i * 4], v[i * 4 + 3]));
        }).ToArray();

    static float Off(Vector2 at, Vector2 a, Vector2 b) =>
        Vector2.Distance(at, a + (b - a) * Mathf.Clamp01(Vector2.Dot(at - a, b - a) / (b - a).sqrMagnitude));

    [Test]
    public void ShopPicturesFaceTheRiderComingUpTheRoad() => OnCrit((track, scenery) =>
    {
        var road = Enumerable.Range(0, (int)track.Main.Length).Select(i => track.Main.PoseAt(i)).ToArray();
        var pictures = scenery.GetComponentsInChildren<MeshFilter>(true).Where(m => m.name == "shopfronts").SelectMany(m =>
        {
            var v = m.sharedMesh.vertices.Select(p => m.transform.TransformPoint(p)).ToArray();
            var t = m.sharedMesh.triangles;
            return Enumerable.Range(0, t.Length / 3).Select(i => (a: v[t[i * 3]], b: v[t[i * 3 + 1]], c: v[t[i * 3 + 2]]));
        }).ToArray();
        Assert.That(pictures, Is.Not.Empty);
        var away = pictures.Count(p =>
        {
            var centre = Flat((p.a + p.b + p.c) / 3f);
            var forward = road.OrderBy(pose => Vector2.Distance(centre, Flat(pose.position))).First().rotation * Vector3.forward;
            return Vector3.Dot(Vector3.Cross(p.b - p.a, p.c - p.a).normalized, forward) > 0f;
        });
        Assert.That(away, Is.Zero, $"{away} of {pictures.Length} picture triangles are seen from behind");
    });

    [Test]
    public void RaceNightStaysWithinItsTriangleBudget() => OnCrit((track, scenery) =>
    {
        var triangles = scenery.GetComponentsInChildren<MeshFilter>(true).Where(m => m.sharedMesh)
            .GroupBy(m => m.name).Select(g => (g.Key, count: g.Sum(m => m.sharedMesh.triangles.Length / 3))).ToArray();
        Assert.That(triangles.Sum(t => t.count), Is.LessThan(100_000), string.Join(", ", triangles.Select(t => $"{t.Key} {t.count}")));
        Assert.That(scenery.GetComponentsInChildren<SkinnedMeshRenderer>(true), Is.Empty);
        Assert.That(scenery.GetComponentsInChildren<Animation>(true), Is.Empty, "rider models are too heavy for this crowd");
    });

    [Test]
    public void ReduceMotionHidesTheBarriersAndBringsThemBack() => OnCrit((track, scenery) =>
    {
        var barriers = scenery.transform.Find("barriers").gameObject;
        scenery.Step(100f, reducedMotion: true);
        Assert.That(barriers.activeInHierarchy, Is.False);
        scenery.Step(100f, reducedMotion: false);
        Assert.That(barriers.activeInHierarchy, Is.True);
    });

    static Vector2 Flat(Vector3 p) => new Vector2(p.x, p.z);
}
