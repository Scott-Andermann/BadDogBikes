using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Where the road runs and where the camera goes, to keep a theme's roadside out of both, and where the landmarks stand.
public class RoadsideRoom
{
    readonly RaceTrack track;
    readonly RoadGrid road, camera;
    readonly float half;

    public RoadsideRoom(RaceTrack track)
    {
        this.track = track;
        List<Vector2> middle = new(), behind = new();
        for (var m = 0f; m < track.Main.Length; m += 1f)
        {
            var pose = track.Main.PoseAt(m);
            middle.Add(SceneryStretches.Flat(pose.position));
            foreach (var back in new[] { 7.75f, 9.5f }) behind.Add(SceneryStretches.Flat(pose.position - pose.rotation * Vector3.forward * back));
        }
        (road, camera, half) = (new RoadGrid(middle), new RoadGrid(behind), track.WidthMeters / 2f);
    }

    /// Whether something `radius` meters around `at` fits clear of the road and the camera.
    public bool For(Vector2 at, float radius) => !road.Any(at, half + radius + 0.3f) && !camera.Any(at, radius + 0.7f);

    /// A place beside the road: at `meters` along it, on the left (`side` -1) or right (1), for something `radius` meters around.
    public struct Place { public Pose pose; public float meters, side, radius; }

    /// One place for each joint from `first` up to `end`, the sides taking turns, `gap` meters beyond the road's edge.
    /// Joints with no room, among the landmarks or before a Speed Trap get none. The same `random` gives the same places.
    public IEnumerable<Place> Beside(float[] joints, int first, int end, RouteScenery.Landmark[] landmarks, float[] traps,
        System.Random random, Vector2 radius, Vector2 gap)
    {
        float Between(Vector2 range) => Mathf.Lerp(range.x, range.y, (float)random.NextDouble());
        var taken = Taken(landmarks);
        for (var i = first; i < end; i++)
        {
            var place = new Place { meters = joints[i], side = i % 2 == 0 ? -1f : 1f, radius = Between(radius) };
            place.pose = RaceTrack.Offset(RouteScenery.Upright(track, place.meters), place.side * (half + place.radius + Between(gap)));
            if (place.meters < 4f || taken.Any(t => place.meters > t.from && place.meters < t.to)
                || TrapInSight(traps, place.meters, track.Main.Length)) continue;
            if (For(SceneryStretches.Flat(place.pose.position), place.radius)) yield return place;
        }
    }

    /// Both edges of the road at each joint, `beyond` meters out from it, leaving out any that would land on the road inside a tight turn.
    public static IEnumerable<(Pose pose, float meters, float side)> Edges(RaceTrack track, IEnumerable<float> joints, float beyond)
    {
        var clear = track.WidthMeters / 2f + 0.1f;
        foreach (var meters in joints)
            foreach (var side in new[] { -1f, 1f })
            {
                var place = RaceTrack.Offset(RouteScenery.Upright(track, meters), side * (track.WidthMeters / 2f + beyond));
                if (!RouteScenery.OnRoad(track, place.position, meters, clear)) yield return (place, meters, side);
            }
    }

    /// Whether something at `meters` would stand between a rider and the sign of a Speed Trap they are coming to.
    public static bool TrapInSight(float[] traps, float meters, float length) =>
        traps.Any(trap => Mathf.Repeat(trap - meters, length) < RouteScenery.TrapSight);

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
