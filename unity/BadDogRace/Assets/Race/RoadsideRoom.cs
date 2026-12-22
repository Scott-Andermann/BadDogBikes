using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Where the road runs and where the camera goes, to keep a theme's roadside out of both, and where the landmarks stand.
public class RoadsideRoom
{
    readonly RoadGrid road, camera;
    readonly float half;

    public RoadsideRoom(RaceTrack track)
    {
        List<Vector2> middle = new(), behind = new();
        for (var m = 0f; m < track.Main.Length; m += 1f)
        {
            var pose = track.Main.PoseAt(m);
            middle.Add(SceneryStretches.Flat(pose.position));
            foreach (var back in new[] { 6f, 9.5f }) behind.Add(SceneryStretches.Flat(pose.position - pose.rotation * Vector3.forward * back));
        }
        (road, camera, half) = (new RoadGrid(middle), new RoadGrid(behind), track.WidthMeters / 2f);
    }

    /// Whether something `radius` meters around `at` fits clear of the road and the camera.
    public bool For(Vector2 at, float radius) => !road.Any(at, half + radius + 0.3f) && !camera.Any(at, radius + 0.7f);

    /// The stretches landmarks take, with a margin. Two with no room for a tree between them are one.
    public static List<(float from, float to)> Taken(RouteScenery.Landmark[] landmarks)
    {
        var taken = new List<(float from, float to)>();
        foreach (var mark in landmarks.OrderBy(m => m.fromMeters))
        {
            float from = mark.fromMeters - 6f, to = mark.toMeters + 6f;
            var last = taken.Count - 1;
            if (last >= 0 && from - taken[last].to < 8f) taken[last] = (taken[last].from, Mathf.Max(to, taken[last].to));
            else taken.Add((from, to));
        }
        return taken;
    }
}
