using System.Linq;
using NUnit.Framework;
using UnityEngine;

/// Sizzle's giant trees: far taller than the rider, and still out of the way of riding.
public class RainforestSceneryTests
{
    static string Text(string name) => Resources.Load<TextAsset>($"Tracks/route-sizzle/{name}").text;
    static RaceTrack Sizzle() => new RaceTrack(Text("racing-line"), "route-sizzle");

    [Test]
    public void GiantsTowerAlongTheWholeLapClearOfTheRoadCameraAndTrapSigns()
    {
        var track = Sizzle();
        var traps = TrapBanner.CornerMeters(Text("layout"));
        var trees = RainforestTheme.TreePlaces(track, traps, 4f, RouteScenery.Read(Text("scenery")).landmarks);
        Assert.That(trees.Length, Is.GreaterThan(60));
        var riders = Enumerable.Range(0, (int)(track.Main.Length * 2)).Select(i => track.Main.PoseAt(i / 2f)).ToArray();
        foreach (var tree in trees)
        {
            Assert.That(tree.height, Is.GreaterThanOrEqualTo(20f), "the top has to be out of view from beside it");
            Assert.That(tree.trunk * 2f, Is.GreaterThanOrEqualTo(1.4f), "thick trunks");
            var at = Flat(tree.pose.position);
            Assert.That(riders.Min(p => Vector2.Distance(at, Flat(p.position))) - tree.foot, Is.GreaterThan(track.WidthMeters / 2f), $"on the road at {tree.meters:F0} m");
            foreach (var back in new[] { 7.75f, 9.5f })
                Assert.That(riders.Min(p => Vector2.Distance(at, Flat(p.position - p.rotation * Vector3.forward * back))) - tree.foot, Is.GreaterThan(0.4f), $"in the camera at {tree.meters:F0} m");
            // Before a Speed Trap, only well back from the road.
            if (traps.Any(trap => Mathf.Repeat(trap - tree.meters, track.Main.Length) < 30f))
                Assert.That(riders.Min(p => Vector2.Distance(at, Flat(p.position))) - tree.foot, Is.GreaterThan(track.WidthMeters / 2f + 4f), $"crowds a Speed Trap at {tree.meters:F0} m");
        }
        // Trunks behind the corners too, except where the road doubles back and there is no room.
        Assert.That(traps.Count(trap =>
        {
            var pose = track.Main.PoseAt(trap - 8f);
            var past = Flat(track.Main.PoseAt(trap).position + pose.rotation * Vector3.forward * 25f);
            return trees.Any(t => Vector2.Distance(Flat(t.pose.position), past) < 18f);
        }), Is.GreaterThanOrEqualTo(7));
        Assert.That(track.BoardPositions.Length, Is.EqualTo(traps.Length));
        for (var index = 0; index < traps.Length; index++)
        {
            var trap = traps[index];
            Assert.That(trees.Count(t => Mathf.Repeat(trap - t.meters, track.Main.Length) < 30f), Is.GreaterThan(0), $"a clearing before {trap} m");
            var board = Flat(track.BoardPositions[index]);
            for (var back = 4f; back <= 32f; back += 1f)
            {
                var pose = track.Main.PoseAt(trap - back);
                var eye = Flat(pose.position - pose.rotation * Vector3.forward * 7.75f);
                var halfBoard = Flat(track.Main.PoseAt(trap).rotation * Vector3.right) * 2.125f;
                foreach (var target in new[] { board, board - halfBoard, board + halfBoard })
                    Assert.That(trees.Min(t => Off(Flat(t.pose.position), eye, target) - t.trunk), Is.GreaterThan(0f),
                        $"board at {trap} m hidden from {back} m back");
            }
        }
    }

    [Test]
    public void LowPlantsFillTheVergeWithoutReachingTheRoadOrTheSigns()
    {
        var track = Sizzle();
        var plants = RainforestTheme.PlantPlaces(track, RouteScenery.Read(Text("scenery")).landmarks);
        Assert.That(plants.Length, Is.GreaterThan(400));
        var road = Enumerable.Range(0, (int)(track.Main.Length * 2)).Select(i => Flat(track.Main.PoseAt(i / 2f).position)).ToArray();
        foreach (var plant in plants)
        {
            Assert.That(road.Min(p => Vector2.Distance(p, Flat(plant.pose.position))) - plant.reach, Is.GreaterThan(track.WidthMeters / 2f));
            Assert.That(plant.height, Is.LessThan(2.6f), "boards start above 3 m");
        }
    }

    [TestCase("route-sizzle")]
    [TestCase("route-crit")] // a road nearly four times as wide
    public void TheForestAndItsLandmarksNeverBlockTheRoad(string route)
    {
        var track = new RaceTrack(Resources.Load<TextAsset>($"Tracks/{route}/racing-line").text, route);
        var parent = new GameObject("World");
        try
        {
            var settings = route == "route-sizzle" ? Text("scenery")
                : "{\"theme\":\"rainforest\",\"landmarks\":[{\"type\":\"tunnel\",\"fromMeters\":200,\"toMeters\":235},"
                    + "{\"type\":\"arch\",\"atMeters\":400},{\"type\":\"canopy\",\"fromMeters\":850,\"toMeters\":920}]}";
            var scenery = RouteScenery.Build(track, settings, Resources.Load<TextAsset>($"Tracks/{route}/layout").text, parent.transform, 4f);
            RideExcitementTests.AssertClear(track, scenery);
            var triangles = scenery.GetComponentsInChildren<MeshFilter>(true).Where(m => m.sharedMesh
                    && !m.GetComponentsInParent<Transform>(true).Any(t => t.name.StartsWith("fan "))) // the crowd's Dogs, the same as before
                .Sum(m => m.sharedMesh.triangles.Length / 3);
            Assert.That(triangles, Is.LessThan(100_000));
        }
        finally { Object.DestroyImmediate(parent); }
    }

    static float Off(Vector2 at, Vector2 a, Vector2 b) =>
        Vector2.Distance(at, a + (b - a) * Mathf.Clamp01(Vector2.Dot(at - a, b - a) / (b - a).sqrMagnitude));

    static Vector2 Flat(Vector3 p) => new Vector2(p.x, p.z);
}
