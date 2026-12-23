using System.Linq;
using System.Reflection;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;

public class RaceTests
{
    [Test]
    public void EnablingReduceMotionImmediatelyRestoresTheStandardCamera()
    {
        var go = new GameObject("Chase camera");
        try
        {
            var camera = go.AddComponent<Camera>();
            var chase = go.AddComponent<ChaseCamera>();
            var dog = new Pose(Vector3.zero, Quaternion.identity);
            var ahead = Vector3.forward * 10f;
            chase.Follow(dog, dog.position, ahead, 4f, false, true, true);
            var position = go.transform.position;
            var rotation = go.transform.rotation;
            var fov = camera.fieldOfView;

            chase.Follow(dog, dog.position, ahead, 4f, false, false, true, lean: 20f, showForeground: true, wideForeground: true);
            Assert.That(go.transform.position.y, Is.LessThan(position.y));
            Assert.That(camera.fieldOfView, Is.GreaterThan(fov));

            chase.Follow(dog, dog.position, ahead, 4f, false, true, false, lean: 20f, showForeground: true, wideForeground: true);
            Assert.That(go.transform.position, Is.EqualTo(position));
            Assert.That(Quaternion.Angle(go.transform.rotation, rotation), Is.LessThan(0.001f));
            Assert.That(camera.fieldOfView, Is.EqualTo(fov));
        }
        finally { Object.DestroyImmediate(go); }
    }

    [Test]
    public void IdenticalStartupRigClearsAnEnhancedFrameFromThePreviousRide()
    {
        const BindingFlags privateInstance = BindingFlags.Instance | BindingFlags.NonPublic;
        var scene = SceneManager.GetActiveScene();
        var originalRoots = scene.GetRootGameObjects();
        var go = new GameObject("Race director");
        try
        {
            var director = go.AddComponent<RaceDirector>();
            var type = typeof(RaceDirector);
            type.GetMethod("BuildStage", privateInstance).Invoke(director, null);
            var onRig = type.GetMethod("OnRig", privateInstance);
            var rig = new RaceMessages.Rig
            {
                track = "route-sizzle", startsRide = true,
                dog = new RaceMessages.Part { id = "terrier" },
                bike = new RaceMessages.Part { id = "coral-bmx" }
            };
            onRig.Invoke(director, new object[] { rig });
            var frames = (FrameBuffer)type.GetField("frames", privateInstance).GetValue(director);
            frames.Push(new RaceFrame { reducedMotion = false }, Time.time);
            Assert.That(frames.ReduceMotion(true), Is.False);

            onRig.Invoke(director, new object[] { rig });
            Assert.That(frames.HasFrame, Is.False);
            var next = (RaceFrame)type.GetMethod("Current", privateInstance).Invoke(director, null);
            Assert.That(next.reducedMotion, Is.True);
        }
        finally
        {
            foreach (var root in scene.GetRootGameObjects().Except(originalRoots))
                Object.DestroyImmediate(root);
        }
    }

    [Test]
    public void NewRideKeepsStandardCameraUntilItsFirstFrame()
    {
        var frames = new FrameBuffer(delay: 0.15f);
        frames.Push(new RaceFrame { dogMeters = 300f, reducedMotion = false }, 1f);
        Assert.That(frames.ReduceMotion(true), Is.False, "a gap within the ride retains its preference");

        frames.BeginRide();
        Assert.That(frames.HasFrame, Is.False, "the last ride must not supply poses to the next");
        Assert.That(frames.ReduceMotion(false), Is.True, "a new ride starts with standard framing even after an enhanced ride");

        frames.Push(new RaceFrame { dogMeters = 2f, reducedMotion = true }, 4f);
        Assert.That(frames.Sample(4f).dogMeters, Is.EqualTo(2f));
        Assert.That(frames.ReduceMotion(false), Is.True);
        frames.Push(new RaceFrame { reducedMotion = false }, 4.1f);
        Assert.That(frames.ReduceMotion(true), Is.False, "the new ride owns the preference once its frame arrives");
    }

    [Test]
    public void ReduceMotionUsesTheLatestPreferenceThroughFrameGaps()
    {
        var frames = new FrameBuffer(delay: 0.15f);
        Assert.That(frames.ReduceMotion(true), Is.True, "the preview supplies the preference before live frames");
        frames.Push(new RaceFrame { reducedMotion = false }, 1f);
        frames.Push(new RaceFrame { reducedMotion = true }, 1.1f);
        Assert.That(frames.Sample(1.1f).reducedMotion, Is.True, "the preference takes effect before the delayed pose");
        Assert.That(frames.ReduceMotion(false), Is.True, "a timeout keeps the live preference");
        frames.Push(new RaceFrame { reducedMotion = false }, 4f);
        Assert.That(frames.ReduceMotion(true), Is.False, "a resumed ride can clear the preference");
    }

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
    public void RaceVisibilityUsesPhysicalDistanceOnTheSameStretchOfRoad()
    {
        const float lap = 1836f;
        Assert.That(RivalPlacement.Gap(lap + 100f, 96.5f, lap), Is.EqualTo(-3.5f).Within(0.001f));
        Assert.That(RivalPlacement.InSight(lap + 100f, 96.5f, lap), Is.True);
        Assert.That(RivalPlacement.InSight(lap + 100f, 96.5f), Is.False);
        Assert.That(RivalPlacement.InSight(lap + 100f, 400f, lap), Is.False);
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
    [TestCase("violet-heights")]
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

    /// A straight 100 m climb at 10%, then 100 m flat, as a route's racing line (Z up, like the files).
    static string RouteJson(string extra = "\"shortcuts\": []") =>
        "{\"closed\": false, \"lengthMeters\": 200.0, \"theme\": \"blue-hour\", " +
        "\"points\": [[0, 0, 0], [0, 50, 5], [0, 100, 10], [0, 150, 10], [0, 200, 10]], " + extra + "}";

    static RaceTrack Route(string json = null) => new RaceTrack(json ?? RouteJson());
    const string RoutePath = "Tracks/route-hairpin-hill";

    [Test]
    public void OpenRoute_ReadsItsClosedFlagThemeAndLength()
    {
        var route = Route();
        Assert.IsFalse(route.Closed);
        Assert.AreEqual("blue-hour", route.Theme);
        Assert.AreEqual(Mathf.Sqrt(50 * 50 + 5 * 5) * 2 + 100f, route.Main.Length, 0.1f);
        Assert.AreEqual(0, route.Shortcuts.Length);
    }

    [Test]
    public void NarrowTrack_KeepsBothRidersOnItAndApart()
    {
        const float halfBike = 0.44f; // paws on the grips, at race scale
        var narrow = Route(RouteJson("\"widthMeters\": 3.2, \"shortcuts\": []"));
        Assert.That(narrow.DogLane + halfBike, Is.LessThan(1.6f));
        Assert.That(narrow.RivalLane - halfBike, Is.GreaterThan(-1.6f));
        Assert.That(narrow.DogLane - narrow.RivalLane, Is.GreaterThan(2f * halfBike));
        Assert.AreEqual(1.4f, Route().DogLane, 1e-4f, "a file without a width is a full-width road");
    }

    [TestCase("furnace")]
    [TestCase("blue-hour")]
    public void ClosedTracks_StillLoadAsClosedWithTheirOwnTheme(string name)
    {
        var track = new RaceTrack(Resources.Load<TextAsset>($"Tracks/{name}/racing-line").text, name);
        Assert.IsTrue(track.Closed);
        Assert.AreEqual(name, track.Theme);
        Assert.Greater(track.Shortcuts.Length, 0);
    }

    [Test]
    public void MissingClosedFlag_MeansClosed()
    {
        var json = "{\"lengthMeters\": 40, \"points\": [[0,0,0],[10,0,0],[10,10,0],[0,10,0]], \"shortcuts\": []}";
        var track = new RaceTrack(json, "furnace");
        Assert.IsTrue(track.Closed);
        Assert.AreEqual("furnace", track.Theme);
        Assert.AreEqual(40f, track.Main.Length, 1e-3f);
    }

    [Test]
    public void OpenRoute_DogStaysAtTheFinishInsteadOfWrapping()
    {
        var route = Route();
        var end = route.DogPose(new RaceFrame { dogMeters = route.Main.Length, shortcutIndex = -1, shortcut = "none" });
        foreach (var past in new[] { 1f, 50f, 5000f })
        {
            var pose = route.DogPose(new RaceFrame { dogMeters = route.Main.Length + past, shortcutIndex = -1, shortcut = "none" });
            Assert.That(Vector3.Distance(pose.position, end.position), Is.LessThan(1e-3f), $"{past} m past the finish");
        }
    }

    [Test]
    public void OpenRoute_LaneMetersDoNotWrapPastTheFinish()
    {
        var cut = "\"shortcuts\": [{\"id\": \"x\", \"entryMeters\": 20, \"exitMeters\": 60, \"lengthMeters\": 30, \"gateMeters\": 5, \"points\": [[0, 20, 2], [0, 60, 6]]}]";
        var route = Route(RouteJson(cut));
        Assert.Greater(route.LaneMeters(0, 40f), 0f);
        Assert.AreEqual(-1f, route.LaneMeters(0, route.Main.Length + 40f), "a lap-wrapped 40 m would land inside the Shortcut");
    }

    [Test]
    public void AttractLoop_RestartsAnOpenRouteAndLeavesClosedTracksAlone()
    {
        var route = Route();
        Assert.AreEqual(0f, route.AttractStart);
        Assert.AreEqual(route.Main.Length + 5f, route.AttractLoop(route.Main.Length + 5f), 1e-3f, "a moment at the finish");
        Assert.AreEqual(0f, route.AttractLoop(route.Main.Length + 60f), "back to the start");
        Assert.AreEqual(-1, route.AttractShortcut(30f), "no Shortcut to ride, and no first Shortcut to index");

        var furnace = new RaceTrack(Resources.Load<TextAsset>("Tracks/furnace/racing-line").text, "furnace");
        Assert.AreEqual(furnace.Main.Length * 3f, furnace.AttractLoop(furnace.Main.Length * 3f), 1e-2f);
        Assert.AreEqual(furnace.ShortcutEntry[0] - 70f, furnace.AttractStart, 1e-3f);
        Assert.AreEqual(0, furnace.AttractShortcut(furnace.ShortcutEntry[0] + 1f));
        Assert.AreEqual(-1, furnace.AttractShortcut(furnace.ShortcutExit[0] + 50f));
    }

    [Test]
    public void DemoRoute_RidesFromStartToFinishWithoutJumpsOrKinks()
    {
        var route = LoadDemo(out _);
        var last = route.DogPose(new RaceFrame { dogMeters = 0f, shortcutIndex = -1, shortcut = "none" });
        for (var m = 0.25f; m <= route.Main.Length; m += 0.25f)
        {
            var pose = route.DogPose(new RaceFrame { dogMeters = m, shortcutIndex = -1, shortcut = "none" });
            Assert.That(Vector3.Distance(pose.position, last.position), Is.LessThan(0.5f), $"at {m} m");
            Assert.That(Quaternion.Angle(pose.rotation, last.rotation), Is.LessThan(4f), $"at {m} m");
            last = pose;
        }
    }

    [Test]
    public void DemoRoute_FinishPoseIsTheSamePastTheLengthAndMatchesItsLayout()
    {
        var route = LoadDemo(out var layout);
        var end = route.DogPose(new RaceFrame { dogMeters = layout.lengthMeters, shortcutIndex = -1, shortcut = "none" });
        var past = route.DogPose(new RaceFrame { dogMeters = layout.lengthMeters + 50f, shortcutIndex = -1, shortcut = "none" });
        Assert.That(Vector3.Distance(end.position, past.position), Is.LessThan(0.01f));
        Assert.That(Quaternion.Angle(end.rotation, past.rotation), Is.LessThan(0.1f));
        Assert.AreEqual(layout.lengthMeters, route.Main.Length, 0.1f);
        Assert.AreEqual(layout.lengthMeters, route.LengthMeters, 0.1f);
    }

    [Test]
    public void DemoRoute_ClimbsAsMuchAsItsLayoutSays()
    {
        var route = LoadDemo(out var layout);
        var climbed = 0f;
        var last = route.Main.PoseAt(0f).position.y;
        for (var m = layout.stepMeters; m < layout.lengthMeters + layout.stepMeters; m += layout.stepMeters)
        {
            var y = route.Main.PoseAt(Mathf.Min(m, layout.lengthMeters)).position.y;
            climbed += Mathf.Max(0f, y - last);
            last = y;
        }
        Assert.AreEqual(layout.climbMeters, climbed, layout.climbMeters * 0.05f);
    }

    [Test]
    public void LoopRoute_RidesOverTheLineIntoTheNextLapWithoutAJump()
    {
        var route = new RaceTrack(Resources.Load<TextAsset>("Tracks/route-sizzle/racing-line").text, "route-sizzle");
        var layout = JsonUtility.FromJson<DemoLayout>(Resources.Load<TextAsset>("Tracks/route-sizzle/layout").text);
        Assert.IsTrue(route.Closed);
        Assert.AreEqual(layout.lengthMeters, route.Main.Length, 0.1f, "a lap is as long in the app as in Unity");
        RaceFrame At(float m) => new RaceFrame { dogMeters = m, shortcutIndex = -1, shortcut = "none" };
        for (var m = route.Main.Length - 20f; m < route.Main.Length + 20f; m += 0.25f)
            Assert.That(Vector3.Distance(route.DogPose(At(m)).position, route.DogPose(At(m + 0.25f)).position), Is.LessThan(0.5f), $"at {m} m");
        Assert.That(Vector3.Distance(route.DogPose(At(50f)).position, route.DogPose(At(2 * route.Main.Length + 50f)).position), Is.LessThan(0.1f));
    }

    [System.Serializable] class DemoLayout { public float lengthMeters, climbMeters, stepMeters; }

    static RaceTrack LoadDemo(out DemoLayout layout)
    {
        var line = Resources.Load<TextAsset>($"{RoutePath}/racing-line");
        var info = Resources.Load<TextAsset>($"{RoutePath}/layout");
        Assert.IsNotNull(line, "run ArtSync.Sync with the demo route imported");
        Assert.IsNotNull(info, "layout.json is synced beside the racing line");
        layout = JsonUtility.FromJson<DemoLayout>(info.text);
        return new RaceTrack(line.text, "route-hairpin-hill");
    }

    /// A rider passing in a Race swings 1.7 m to the side, which is off the edge of a 3.2 m track.
    [Test]
    public void OnRoad_KeepsAPassingRiderOnANarrowTrack()
    {
        var narrow = new RaceTrack(Resources.Load<TextAsset>("Tracks/route-sizzle/racing-line").text);
        Assert.That(Mathf.Abs(narrow.DogLane + narrow.OnRoad(-1.7f)), Is.LessThan(narrow.WidthMeters / 2f - 0.4f));
        Assert.That(narrow.OnRoad(-1.7f), Is.LessThan(-1.2f)); // still clear of the rider being passed
        var wide = new RaceTrack(Resources.Load<TextAsset>("Tracks/furnace/racing-line").text);
        Assert.AreEqual(-1.7f, wide.OnRoad(-1.7f), 1e-4f);
    }

    /// Every banner has to stand over its own corner with room to ride under it, in the order the app numbers them.
    [TestCase("route-sizzle", 9)]
    [TestCase("route-hairpin-hill", 3)]
    public void TrapBanners_HangOverTheRoadAtEachCornerEntry(string name, int count)
    {
        var track = new RaceTrack(Resources.Load<TextAsset>($"Tracks/{name}/racing-line").text, name);
        var world = new GameObject("world");
        try
        {
            var banners = TrapBanner.BuildAll(track, Resources.Load<TextAsset>($"Tracks/{name}/layout").text, world.transform);
            Assert.AreEqual(count, banners.Length);
            foreach (var banner in banners)
            {
                var road = track.Main.PoseAt(banner.Meters);
                Assert.That(Vector3.Distance(banner.transform.position, road.position), Is.LessThan(0.01f));
                foreach (var mesh in banner.GetComponentsInChildren<MeshFilter>())
                    foreach (var v in mesh.sharedMesh.vertices)
                        Assert.That(Mathf.Abs(v.x) > track.WidthMeters / 2f || v.y > 3.4f, $"blocks the road at {v}");
            }
        }
        finally { Object.DestroyImmediate(world); }
    }

    /// The app rounds the same speeds for its own text, so the two must agree, halves included.
    [TestCase(1f, 25)]
    [TestCase(1.02f, 26)] // 25.5
    [TestCase(1.1f, 28)] // 27.5
    public void TrapBanners_ShowTheRidersOwnCornerSpeed(float corner, int kmh)
    {
        var track = new RaceTrack(Resources.Load<TextAsset>("Tracks/route-hairpin-hill/racing-line").text, "route-hairpin-hill");
        var world = new GameObject("world");
        RaceMessages.Rig got = null;
        void Keep(RaceMessages.Rig r) => got = r;
        RaceMessages.RigReceived += Keep;
        try
        {
            RaceMessages.Receive("{\"v\":2,\"type\":\"rig\",\"corner\":" + corner.ToString(System.Globalization.CultureInfo.InvariantCulture) + "}");
            var banners = TrapBanner.BuildAll(track, "{\"traps\":[{\"cornerMeters\":100,\"targetKmh\":25}]}", world.transform, got.corner);
            Assert.AreEqual(kmh, banners[0].Kmh);
        }
        finally { RaceMessages.RigReceived -= Keep; Object.DestroyImmediate(world); }
    }

    /// Color alone doesn't reach every rider, so each state has its own shape, and only one shows at a time.
    [Test]
    public void TrapBanners_ShowOneSymbolForTheState()
    {
        var track = new RaceTrack(Resources.Load<TextAsset>("Tracks/route-hairpin-hill/racing-line").text, "route-hairpin-hill");
        var world = new GameObject("world");
        try
        {
            var banner = TrapBanner.BuildAll(track, "{\"traps\":[{\"cornerMeters\":100,\"targetKmh\":25}]}", world.transform)[0];
            string Shown() => string.Join(",", banner.GetComponentsInChildren<MeshRenderer>().Where(r => r.enabled && r.name.StartsWith("symbol-")).Select(r => r.name));
            string After(string state) { banner.Show(state, true); return Shown(); }
            Assert.AreEqual("", Shown());
            Assert.AreEqual("symbol-slow", After("slow"));
            Assert.AreEqual("symbol-stop", After("stop"));
            Assert.AreEqual("symbol-check", After("ready"));
            Assert.AreEqual("symbol-check", After("cleared"));
            Assert.AreEqual("symbol-cross", After("busted"));
            Assert.AreEqual("", After(null));
        }
        finally { Object.DestroyImmediate(world); }
    }

    /// Where the red starts is where to ease off, so it has to be the right place, and stay put while the speed wavers.
    [Test]
    public void BrakeSurface_RunsFromTheBrakingPointToTheCorner()
    {
        var track = new RaceTrack(Resources.Load<TextAsset>("Tracks/route-hairpin-hill/racing-line").text, "route-hairpin-hill");
        var world = new GameObject("world");
        try
        {
            var roads = BrakeSurface.BuildAll(track, "{\"traps\":[{\"cornerMeters\":300,\"exitMeters\":320},{\"cornerMeters\":365,\"exitMeters\":380}]}", world.transform);
            float Red(int trap, float? brake, bool coming = true) { roads[trap].Show(brake, coming, 0f, true); return roads[trap].Meters; }
            Assert.AreEqual(0f, Red(0, null));
            Assert.AreEqual(35f, Red(0, 36f));
            // What is drawn, not only what is counted: from 35 m before the corner up to the corner itself.
            var mesh = roads[0].GetComponent<MeshFilter>().sharedMesh;
            var drawn = mesh.GetIndices(0).Select(i => mesh.vertices[i]).ToArray();
            float Nearest(float meters) => drawn.Min(v => Vector3.Distance(v, RaceTrack.Offset(track.Main.PoseAt(meters), track.WidthMeters / 2f - 0.42f).position));
            Assert.That(Nearest(300f), Is.LessThan(0.1f));
            Assert.That(Nearest(265f), Is.LessThan(0.1f));
            Assert.That(Nearest(260f), Is.GreaterThan(4f));
            Assert.AreEqual(35f, Red(0, 33f), "wavering");
            Assert.AreEqual(10f, Red(0, 12f));
            Assert.AreEqual(10f, Red(0, 0f, coming: false), "slow enough, so it stays");
            Assert.AreEqual(60f, Red(0, 60f));
            Assert.AreEqual(60f, Red(0, 25f, coming: false), "past the braking point, so it stays");
            Assert.AreEqual(0f, Red(0, null), "through the corner");
            Assert.AreEqual(0f, Red(0, 0f, coming: false), "never too fast");
            Assert.AreEqual(BrakeSurface.Reach, Red(0, 400f));
            Assert.AreEqual(45f, Red(1, 100f), "back into the corner before");
            roads[0].Show(null, false, 0f, false);
            roads[0].Show(60f, true, 0.5f, false);
            Assert.AreEqual(30f, roads[0].Meters, "grows out from the corner");
        }
        finally { Object.DestroyImmediate(world); }
    }

    /// Round a hairpin the road ahead is off to the side, and a Spill slides the Dog to the other side.
    [Test]
    public void ChaseCamera_KeepsTheDogInViewRoundACorner([Values("route-sizzle", "route-hairpin-hill")] string name, [Values] bool spilling)
    {
        var track = new RaceTrack(Resources.Load<TextAsset>($"Tracks/{name}/racing-line").text, name);
        var world = new GameObject("world");
        var eye = new GameObject("eye", typeof(Camera), typeof(ChaseCamera));
        try
        {
            var view = eye.GetComponent<Camera>();
            view.aspect = 9f / 19.5f;
            foreach (var trap in TrapBanner.BuildAll(track, Resources.Load<TextAsset>($"Tracks/{name}/layout").text, world.transform))
                for (var m = trap.Meters; m <= trap.Meters + 14f; m += 2f)
                {
                    var centre = track.Main.PoseAt(m);
                    var road = RaceTrack.Offset(centre, track.DogLane);
                    var turn = SpillMoves.TurnDirection(track.Main, trap.Meters);
                    var dog = !spilling ? road.position : RaceTrack.Offset(centre, track.DogLane + track.OnRoad(-turn * track.WidthMeters)).position;
                    eye.GetComponent<ChaseCamera>().Follow(road, dog, RaceTrack.Offset(track.Main.PoseAt(m + 10f), track.DogLane).position, 5f, false, true, snap: true);
                    var seen = view.WorldToViewportPoint(dog + Vector3.up);
                    Assert.That(seen.z, Is.GreaterThan(0f), $"behind the camera at {m} m");
                    Assert.That(seen.x, Is.InRange(0.1f, 0.9f), $"out of the side of the view at {m} m");
                    Assert.That(seen.y, Is.InRange(0.1f, 0.9f), $"out of the view at {m} m");
                }
        }
        finally { Object.DestroyImmediate(world); Object.DestroyImmediate(eye); }
    }

    [Test]
    public void Sample_MovesTheGhostSmoothlyAndNeverFromNowhere()
    {
        var buffer = new FrameBuffer(delay: 0f);
        buffer.Push(new RaceFrame { dogMeters = 0f }, 0f);
        buffer.Push(new RaceFrame { dogMeters = 1f, hasGhost = true, ghostMeters = 100f }, 1f);
        buffer.Push(new RaceFrame { dogMeters = 2f, hasGhost = true, ghostMeters = 110f }, 2f);
        Assert.That(buffer.Sample(0.5f).ghostMeters, Is.EqualTo(100f), "a ghost that just appeared doesn't slide in from 0");
        Assert.That(buffer.Sample(1.5f).ghostMeters, Is.EqualTo(105f).Within(0.01f));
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
    public void Sample_InterpolatesTheLateralPositionsSentByTheSim()
    {
        var buffer = new FrameBuffer(delay: 0f);
        buffer.Push(new RaceFrame { hasLateral = true, lateral = 1.1f, rivals = new[] { new RivalFrame { lateral = -1.1f } } }, 0f);
        buffer.Push(new RaceFrame { hasLateral = true, lateral = 3.3f, rivals = new[] { new RivalFrame { lateral = 0f } } }, 0.1f);
        var frame = buffer.Sample(0.05f);
        Assert.AreEqual(2.2f, frame.lateral, 1e-4f);
        Assert.AreEqual(-0.55f, frame.rivals[0].lateral, 1e-4f);
    }

    [Test]
    public void Sample_FinishLineRemainsAtItsAbsolutePositionUntilRecovery()
    {
        var buffer = new FrameBuffer(delay: 0.125f);
        buffer.Push(JsonUtility.FromJson<RaceFrame>("{\"phase\":\"warmup\"}"), 0f);
        buffer.Push(JsonUtility.FromJson<RaceFrame>("{\"phase\":\"challenge\",\"dogMeters\":96,\"hasFinish\":true,\"finishMeters\":100}"), 0.125f);
        buffer.Push(JsonUtility.FromJson<RaceFrame>("{\"phase\":\"challenge\",\"dogMeters\":98,\"hasFinish\":true,\"finishMeters\":100}"), 0.25f);
        buffer.Push(JsonUtility.FromJson<RaceFrame>("{\"phase\":\"recovery\",\"dogMeters\":100}"), 0.375f);

        Assert.IsFalse(buffer.Sample(0.1875f).hasFinish);
        Assert.AreEqual(100f, buffer.Sample(0.3125f).finishMeters);
        var crossing = buffer.Sample(0.4375f);
        Assert.IsTrue(crossing.hasFinish);
        Assert.AreEqual(99f, crossing.dogMeters);
        Assert.AreEqual(100f, crossing.finishMeters);
        Assert.IsFalse(buffer.Sample(0.5f).hasFinish);
    }

    [Test]
    public void Sample_HoldsTheLatestFrameWhenFramesStop()
    {
        var buffer = new FrameBuffer(delay: 0.1f);
        buffer.Push(new RaceFrame { dogMeters = 3f }, 0f);
        buffer.Push(new RaceFrame { dogMeters = 4f }, 0.1f);
        Assert.AreEqual(4f, buffer.Sample(9f).dogMeters, 1e-4f);
    }

    /// The app's timer runs late, so every tenth message carries two steps of riding. Read by the real parser.
    [Test]
    public void Sample_MovesAtAnEvenPaceWhenAMessageCarriesTwoSteps()
    {
        var buffer = new FrameBuffer(delay: 0.2f);
        var received = 0f;
        void Keep(RaceFrame f) => buffer.Push(f, received);
        RaceMessages.FrameReceived += Keep;
        try
        {
            var sent = 0;
            var last = float.NaN;
            for (var now = 0f; now < 12f; now += 1f / 60f)
            {
                while ((sent + 1) * 0.11f <= now)
                {
                    received = ++sent * 0.11f;
                    var at = (sent * 110 / 100) / 10.0; // the last 100 ms step the app's clock had reached
                    RaceMessages.Receive(string.Format(System.Globalization.CultureInfo.InvariantCulture,
                        "{{\"v\":2,\"type\":\"frame\",\"at\":{0},\"dogMeters\":{1}}}", at, at * 8));
                }
                if (now < 2f) continue;
                var meters = buffer.Sample(now).dogMeters;
                if (!float.IsNaN(last)) Assert.AreEqual(8f, (meters - last) * 60f, 1.5f, $"drawn speed at {now} s");
                last = meters;
            }
        }
        finally { RaceMessages.FrameReceived -= Keep; }
    }

    /// The app's clock counts at most a second of a stall, so afterwards every message comes that much later.
    [Test]
    public void Sample_RunsEvenlyAgainSoonAfterTheAppStalls()
    {
        var buffer = new FrameBuffer(delay: 0.2f);
        var sent = 0;
        var last = float.NaN;
        for (var now = 0f; now < 8f; now += 1f / 60f)
        {
            // Sent every 100 ms, except for a 1.4 s stall at 3 s of which the clock counts 1 s.
            while (true)
            {
                var at = (sent + 1) * 0.1 + (sent >= 30 ? 0.9 : 0.0);
                var arrives = (float)(sent >= 30 ? at + 0.4 : at);
                if (arrives > now) break;
                buffer.Push(new RaceFrame { at = at, dogMeters = (float)at * 8f }, arrives);
                sent++;
            }
            if (now < 2f) continue;
            var meters = buffer.Sample(now).dogMeters;
            if (now > 5f) Assert.AreEqual(8f, (meters - last) * 60f, 1.5f, $"drawn speed at {now} s");
            last = meters;
        }
    }

    /// A new ride restarts the clock, and a suspended app leaves it behind: neither may strand the playback.
    [TestCase(100.0, 0.1)] // a new ride
    [TestCase(1.0, 1.2)] // the app slept for a minute
    public void Sample_FollowsTheClockAfterItJumps(double before, double after)
    {
        var buffer = new FrameBuffer(delay: 0.1f);
        buffer.Push(new RaceFrame { at = before, dogMeters = 500f }, 10f);
        buffer.Push(new RaceFrame { at = before + 0.1, dogMeters = 501f }, 10.1f);
        buffer.Push(new RaceFrame { at = after, dogMeters = 0f }, 70f);
        buffer.Push(new RaceFrame { at = after + 0.1, dogMeters = 1f }, 70.1f);
        Assert.AreEqual(0.5f, buffer.Sample(70.15f).dogMeters, 1e-3f);
    }

    /// While paused the app repeats itself, and a repeated time must not break the sampling.
    [Test]
    public void Sample_TakesTheNewestMessageForARepeatedTime()
    {
        var buffer = new FrameBuffer(delay: 0f);
        buffer.Push(new RaceFrame { at = 1.0, dogMeters = 5f, cadence = 90f }, 1f);
        buffer.Push(new RaceFrame { at = 1.0, dogMeters = 5f, cadence = 0f }, 1.1f);
        Assert.AreEqual(0f, buffer.Sample(1.1f).cadence);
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
            RaceMessages.Receive("{\"v\":2,\"type\":\"frame\",\"phase\":\"race\",\"dogMeters\":812.5,\"inLine\":true,\"wide\":true,\"rivals\":[{\"meters\":815.9,\"cadence\":91,\"wide\":false},{\"meters\":700,\"cadence\":80,\"wide\":true}],\"shortcut\":\"none\",\"shortcutIndex\":-1,\"traps\":[{\"index\":3,\"state\":\"busted\"},{\"index\":4,\"state\":\"slow\"}]}");
        }
        finally { RaceMessages.FrameReceived -= Keep; }
        Assert.AreEqual(812.5f, got.dogMeters);
        Assert.IsTrue(got.inLine && got.wide);
        Assert.AreEqual(2, got.rivals.Length);
        Assert.AreEqual(815.9f, got.rivals[0].meters, 1e-3f);
        Assert.IsTrue(got.rivals[1].wide);
        Assert.AreEqual(4, got.traps[1].index);
        Assert.AreEqual("slow", got.traps[1].state);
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
    public void Receive_SynchronizesEachSpillWithItsRider()
    {
        var buffer = new FrameBuffer(delay: 0f);
        float received = 0f;
        void Keep(RaceFrame f) => buffer.Push(f, received);
        RaceMessages.FrameReceived += Keep;
        try
        {
            RaceMessages.Receive("{\"v\":2,\"type\":\"frame\",\"spill\":\"spinout\",\"spillAge\":1,\"spillTrap\":2,\"rivals\":[{\"meters\":20}]}");
            received = 0.1f;
            RaceMessages.Receive("{\"v\":2,\"type\":\"frame\",\"spill\":\"spinout\",\"spillAge\":1.1,\"spillTrap\":2,\"rivals\":[{\"meters\":21,\"spill\":\"flat\",\"spillAge\":0,\"spillRepair\":15,\"spillTrap\":3}]}");
        }
        finally { RaceMessages.FrameReceived -= Keep; }
        var between = buffer.Sample(0.05f);
        Assert.AreEqual("spinout", between.spill);
        Assert.AreEqual(1.05f, between.spillAge, 1e-4f);
        Assert.AreEqual(2, between.spillTrap);
        Assert.IsTrue(string.IsNullOrEmpty(between.rivals[0].spill));
        Assert.AreEqual(0, between.rivals[0].spillTrap);
        var rival = buffer.Sample(0.1f).rivals[0];
        Assert.AreEqual("flat", rival.spill);
        Assert.AreEqual(15f, rival.spillRepair);
        Assert.AreEqual(3, rival.spillTrap);
    }

    [TestCase(-1f)]
    [TestCase(1f)]
    public void SpillMoves_FollowTheTurn(float side)
    {
        var road = new SplinePath(new[] { Vector3.zero, Vector3.forward * 12f, new Vector3(side * 10f, 0f, 18f) }, closed: false);
        var turn = SpillMoves.TurnDirection(road, 12f);
        var spin = SpillMoves.At("spinout", 0.9f, 0f, false, turn);
        var fall = SpillMoves.At("wipeout", 1f, 0f, false, turn);
        Assert.AreEqual(side * 180f, spin.yaw, 1e-3f);
        Assert.AreEqual(-side * 72f, fall.roll, 1e-3f);
        Assert.AreEqual(side * 0.62f, fall.dogOffset.x, 1e-3f);
    }

    [Test]
    public void SpillMoves_ComeBackUpright([Values("fishtail", "spinout", "wipeout", "flat", "chain")] string kind)
    {
        foreach (var age in new[] { 0f, SpillMoves.Seconds(kind) })
        {
            var p = SpillMoves.At(kind, age, 0f, false);
            Assert.That(Quaternion.Angle(Quaternion.Euler(-p.noseUp, p.yaw, p.roll), Quaternion.identity), Is.LessThan(0.1f));
            Assert.AreEqual(0f, SpillMoves.Roadside(kind, age, 0f), 1e-4f);
            Assert.AreEqual(Vector3.zero, p.dogOffset);
        }
    }

    [Test]
    public void Spinout_ReduceMotionAvoidsTheFullTurn()
    {
        Assert.AreEqual(180f, SpillMoves.At("spinout", 0.9f, 0f, false).yaw, 1e-3f);
        Assert.That(Mathf.Abs(SpillMoves.At("spinout", 0.9f, 0f, true).yaw), Is.LessThan(15f));
    }

    /// Jointed heads once tipped every hat and collar 90° forward.
    [Test]
    public void Accessories_SitUprightOnEveryDog([Values("terrier", "greyhound", "corgi", "husky", "dalmatian", "whippet", "dachshund", "pug", "border-collie", "bulldog", "shiba", "saint-bernard")] string dog)
    {
        RaceMessages.Part Part(string id) => new() { id = id, color = "#FFFFFF" };
        var rider = Rider.Build("test", Part(dog), Part("coral-bmx"), Part("bucket-hat"), Part("bell-collar"), null, Color.white);
        try
        {
            var hat = rider.GetComponentsInChildren<Transform>().First(t => t.name == "head-bucket-hat").GetComponentInChildren<Renderer>().bounds;
            Assert.That(hat.size.y, Is.LessThan(hat.size.z * 0.7f), "the brim is level");
            Assert.That(hat.center.y, Is.GreaterThan(1.6f), "the hat is on top of the head");
        }
        finally { Object.DestroyImmediate(rider.gameObject); }
    }

    [Test]
    public void SignatureMoves_StartAndEndAtRest([Values("alley-backflip", "ghost-sprint", "biscuit-hop", "sausage-roll", "snort-rocket", "moon-howl", "round-up", "spot-spin", "wrecking-ball", "side-eye", "lightning-dash", "avalanche")] string move)
    {
        foreach (var t in new[] { 0f, SignatureMoves.Seconds(move) })
        {
            var p = SignatureMoves.At(move, t);
            Assert.That(p.hidden, Is.False);
            Assert.That(p.offset.magnitude, Is.LessThan(0.02f), $"offset at {t}");
            Assert.That(Quaternion.Angle(Quaternion.Euler(p.noseUp, p.yaw, p.roll), Quaternion.identity), Is.LessThan(1f), $"turn at {t}");
            Assert.That(Mathf.Abs(p.headUp) + Mathf.Abs(p.jaw) + Mathf.Abs(p.armLeft) + Mathf.Abs(p.armRight), Is.LessThan(3f), $"joints at {t}");
        }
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
