using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// A downtown criterium after dark: crowd barriers all the way round, strings of bulbs, lit shopfronts and grandstands,
/// with a neon arch, a footbridge and floodlights to mark the lap. No names or lettering anywhere.
public class RaceNightTheme : SceneryTheme
{
    static readonly Color32 Steel = Hex(0xA7A2C8), Stone = Hex(0x5B5488), Dark = Hex(0x262347), Board = Hex(0x3B3566),
        Coral = Hex(0xFF7A6B), Teal = Hex(0x2F8F9D), Cyan = Hex(0x62E6F2), Pink = Hex(0xF477DC), Warm = Hex(0xFFD69D), White = Hex(0xF5F0FA);
    static readonly Color32[] Walls = { Hex(0x4A3F6E), Hex(0x3F4A73), Hex(0x6A3F63), Hex(0x355064) };
    static Color32 Hex(int rgb) => RouteScenery.Hex(rgb);

    /// Meters of one barrier, between the bulb strings, and between shopfronts.
    const float Barrier = 2f, Strings = 24f, Shopfront = 8f;
    const float ShopWide = 6.4f, ShopDeep = 3f;

    public override bool Knows(string type) => type is "grandstand" or "arch" or "footbridge" or "floodlight";

    public override void Dress(RouteScenery s, float spacing)
    {
        var barriers = s.Group("barriers", hiddenByReducedMotion: true).transform;
        if (spacing > 0f)
        {
            AddBarriers(s, barriers);
            AddStrings(s);
            AddShopfronts(s);
        }
        foreach (var mark in s.Landmarks)
            switch (mark.type)
            {
                case "grandstand": s.AddCrowd(mark, bothSides: true, simple: true, Stone, Board, Cyan, Pink); break;
                case "arch": AddArch(s, mark.fromMeters); break;
                case "footbridge": AddFootbridge(s, mark.fromMeters); break;
                case "floodlight": AddFloodlight(s, mark.fromMeters); break;
            }
    }

    static void Both(SceneryMesh mesh, Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color32 color)
    {
        mesh.Quad(a, b, c, d, color);
        mesh.Quad(d, c, b, a, color);
    }

    static bool Near(RouteScenery s, float meters, float margin) =>
        s.Landmarks.Any(mark => meters > mark.fromMeters - margin && meters < mark.toMeters + margin);

    static bool BeforeTrap(RouteScenery s, float meters) =>
        s.Traps.Any(trap => Mathf.Repeat(trap - meters, s.Track.Main.Length) < RouteScenery.TrapSight);

    static void AddBarriers(RouteScenery s, Transform parent)
    {
        var track = s.Track;
        var edge = track.WidthMeters / 2f + 0.25f;
        var clear = track.WidthMeters / 2f + 0.1f;
        var joints = RouteScenery.JointMeters(track, Barrier);
        var panels = new[] { Coral, Board, Teal, Board };
        foreach (var stretch in Enumerable.Range(0, joints.Length).GroupBy(i => (int)(joints[i] / RouteScenery.ChunkMeters)))
        {
            var mesh = new SceneryMesh();
            foreach (var i in stretch)
                foreach (var side in new[] { -1f, 1f })
                {
                    float from = joints[i], to = i + 1 < joints.Length ? joints[i + 1] : track.Main.Length;
                    var a = RaceTrack.Offset(RouteScenery.Upright(track, from), side * edge);
                    var b = RaceTrack.Offset(RouteScenery.Upright(track, to), side * edge).position;
                    // Inside a hairpin the edge folds back over the road.
                    if (RouteScenery.OnRoad(track, a.position, from, clear) || RouteScenery.OnRoad(track, b, to, clear)
                        || RouteScenery.OnRoad(track, (a.position + b) / 2f, (from + to) / 2f, clear)) continue;
                    mesh.Box(a, new Vector3(0f, 0.2f, 0f), new Vector3(0.08f, 1.4f, 0.08f), Steel);
                    var p = a.position;
                    Vector3 up = Vector3.up;
                    Both(mesh, p + up * 0.82f, p + up * 0.9f, b + up * 0.9f, b + up * 0.82f, Steel);
                    Both(mesh, p + up * 0.3f, p + up * 0.72f, b + up * 0.72f, b + up * 0.3f, panels[i % panels.Length]);
                }
            s.Add(mesh, "barriers", parent, s.Solid);
        }
    }

    /// Bulbs on a sagging wire across the road, none where they could sit in front of a Speed Trap sign.
    static void AddStrings(RouteScenery s)
    {
        var track = s.Track;
        var post = track.WidthMeters / 2f + 0.6f;
        const float high = 7.1f, sag = 0.7f;
        var group = s.Group("strings").transform;
        SceneryMesh poles = new(), bulbs = new();
        foreach (var meters in RouteScenery.JointMeters(track, Strings))
        {
            if (meters < 10f || meters > track.Main.Length - 10f || BeforeTrap(s, meters) || Near(s, meters, 8f)) continue;
            var pose = RouteScenery.Upright(track, meters);
            if (new[] { -post, post }.Any(x => RouteScenery.OnRoad(track, RaceTrack.Offset(pose, x).position, meters, post - 0.2f))) continue;
            foreach (var x in new[] { -post, post })
                poles.Box(pose, new Vector3(x, (high - RouteScenery.Deep) / 2f, 0f), new Vector3(0.14f, high + RouteScenery.Deep, 0.14f), Dark);
            Vector3 Wire(float t) => new Vector3(Mathf.Lerp(-post, post, t), high - sag * (1f - (2f * t - 1f) * (2f * t - 1f)), 0f);
            for (var i = 0; i < 4; i++) poles.Bar(pose, Wire(i / 4f), Wire((i + 1) / 4f), 0.04f, Dark);
            for (var i = 1; i < 8; i++) bulbs.Box(pose, Wire(i / 8f) + Vector3.down * 0.1f, new Vector3(0.16f, 0.2f, 0.16f), i % 3 == 0 ? White : Warm);
        }
        s.Add(poles, "string poles", group, s.Solid);
        s.Add(bulbs, "bulbs", group, s.Glow);
    }

    /// Lit shop blocks close behind the barriers, in every other stretch of the lap.
    static void AddShopfronts(RouteScenery s)
    {
        var track = s.Track;
        var length = track.Main.Length;
        var half = track.WidthMeters / 2f;
        var random = new System.Random(1839); // the same street every ride
        var road = new List<Vector3>();
        var camera = new List<Vector3>();
        for (var m = 0f; m < length; m += 1f)
        {
            var pose = track.Main.PoseAt(m);
            road.Add(pose.position);
            foreach (var back in new[] { 6f, 9.5f }) camera.Add(pose.position - pose.rotation * Vector3.forward * back);
        }
        var group = s.Group("shopfronts").transform;
        var meters = RouteScenery.JointMeters(track, Shopfront);
        foreach (var stretch in meters.Where(m => (int)(m / 100f) % 2 == 0).GroupBy(m => (int)(m / RouteScenery.ChunkMeters)))
        {
            SceneryMesh body = new(), lights = new();
            foreach (var m in stretch)
                foreach (var side in new[] { -1f, 1f })
                {
                    var height = Mathf.Lerp(3.5f, 8.5f, (float)random.NextDouble());
                    var wall = Walls[random.Next(Walls.Length)];
                    if (Near(s, m, 8f) || m < 8f || m > length - 8f
                        || new[] { -ShopWide / 2f, 0f, ShopWide / 2f }.Any(along => BeforeTrap(s, m + along))) continue;
                    var pose = RaceTrack.Offset(RouteScenery.Upright(track, m), side * (half + 1.2f + ShopDeep / 2f));
                    var turned = Quaternion.Inverse(pose.rotation);
                    // How far a point is from the block's footprint.
                    float Away(Vector3 p)
                    {
                        var local = turned * (p - pose.position);
                        return new Vector2(Mathf.Max(0f, Mathf.Abs(local.x) - ShopDeep / 2f), Mathf.Max(0f, Mathf.Abs(local.z) - ShopWide / 2f)).magnitude;
                    }
                    if (road.Any(p => Away(p) < half + 0.6f) || camera.Any(p => Away(p) < 0.7f)) continue;
                    body.Box(pose, new Vector3(0f, (height - RouteScenery.Deep) / 2f, 0f), new Vector3(ShopDeep, height + RouteScenery.Deep, ShopWide), wall);
                    body.Box(pose, new Vector3(0f, height + 0.1f, 0f), new Vector3(ShopDeep + 0.3f, 0.2f, ShopWide + 0.3f), Dark);
                    var front = -side * (ShopDeep / 2f + 0.03f); // the face toward the road
                    body.Box(pose, new Vector3(front - side * 0.3f, 2.4f, 0f), new Vector3(0.6f, 0.12f, ShopWide - 0.8f), random.Next(2) == 0 ? Coral : Teal);
                    lights.Box(pose, new Vector3(front, 1.3f, 0f), new Vector3(0.05f, 1.5f, ShopWide - 1.6f), Warm);
                    for (var floor = 3.4f; floor < height - 0.6f; floor += 1.6f)
                        foreach (var z in new[] { -1.8f, 0f, 1.8f })
                            if (random.Next(3) > 0) lights.Box(pose, new Vector3(front, floor, z), new Vector3(0.05f, 0.7f, 0.9f), random.Next(4) == 0 ? Cyan : Warm);
                }
            s.Add(body, "shopfronts", group, s.Solid);
            s.Add(lights, "shop lights", group, s.Glow);
        }
    }

    /// A neon hoop over the road where the first climb ends.
    static void AddArch(RouteScenery s, float meters)
    {
        SceneryMesh frame = new(), neon = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var post = s.Track.WidthMeters / 2f + 0.7f;
        foreach (var x in new[] { -post, post })
            frame.Box(pose, new Vector3(x, (RouteScenery.Overhead - RouteScenery.Deep) / 2f, 0f), new Vector3(0.6f, RouteScenery.Overhead + RouteScenery.Deep, 0.6f), Stone);
        foreach (var (lift, color) in new[] { (0f, Pink), (0.7f, Cyan) })
        {
            Vector3 P(int i) { var a = Mathf.PI * i / 12f; return new Vector3(-Mathf.Cos(a) * post, RouteScenery.Overhead + 0.3f + lift + Mathf.Sin(a) * 2.6f, 0f); }
            for (var i = 0; i < 12; i++) neon.Bar(pose, P(i), P(i + 1), 0.24f, color);
            foreach (var x in new[] { -post, post })
                neon.Bar(pose, new Vector3(x, 0.8f, -0.35f - lift / 3f), new Vector3(x, RouteScenery.Overhead + 0.3f + lift, -0.35f - lift / 3f), 0.14f, color);
        }
        s.Add(frame, "arch", s.LandmarkGroup, s.Solid);
        s.Add(neon, "arch lights", s.LandmarkGroup, s.Glow);
    }

    /// A walkway over the road on two towers.
    static void AddFootbridge(RouteScenery s, float meters)
    {
        SceneryMesh span = new(), lights = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var post = s.Track.WidthMeters / 2f + 1.1f;
        const float under = 6f;
        foreach (var x in new[] { -post, post })
        {
            span.Box(pose, new Vector3(x, (under + 2f - RouteScenery.Deep) / 2f, 0f), new Vector3(1.2f, under + 2f + RouteScenery.Deep, 2.2f), Stone);
            lights.Box(pose, new Vector3(x, 3.2f, -1.13f), new Vector3(0.7f, 2.4f, 0.05f), Warm);
        }
        span.Box(pose, new Vector3(0f, under + 0.25f, 0f), new Vector3(2f * post, 0.5f, 2f), Board);
        foreach (var z in new[] { -0.95f, 0.95f })
        {
            span.Box(pose, new Vector3(0f, under + 1.45f, z), new Vector3(2f * post, 0.1f, 0.1f), Steel);
            for (var x = -post + 1f; x < post - 0.5f; x += 1.2f) span.Box(pose, new Vector3(x, under + 0.95f, z), new Vector3(0.08f, 0.9f, 0.08f), Steel);
        }
        lights.Box(pose, new Vector3(0f, under + 0.35f, -1.03f), new Vector3(2f * post - 1.4f, 0.22f, 0.05f), Cyan);
        lights.Box(pose, new Vector3(0f, under + 0.1f, -1.03f), new Vector3(2f * post - 1.4f, 0.1f, 0.05f), Pink);
        s.Add(span, "footbridge", s.LandmarkGroup, s.Solid);
        s.Add(lights, "footbridge lights", s.LandmarkGroup, s.Glow);
    }

    /// A tall mast of lamps beside the road, on the outside of the bend if there is room.
    static void AddFloodlight(RouteScenery s, float meters)
    {
        var track = s.Track;
        SceneryMesh mast = new(), lamps = new();
        var turn = Vector3.Cross(track.Main.PoseAt(meters - 10f).rotation * Vector3.forward, track.Main.PoseAt(meters + 10f).rotation * Vector3.forward).y;
        var outside = turn > 0f ? -1f : 1f;
        var off = track.WidthMeters / 2f + 2.2f;
        foreach (var side in new[] { outside, -outside })
        {
            var pose = RaceTrack.Offset(RouteScenery.Upright(track, meters), side * off);
            if (RouteScenery.OnRoad(track, pose.position, meters, off - 0.3f)) continue;
            mast.Box(pose, new Vector3(0f, (12f - RouteScenery.Deep) / 2f, 0f), new Vector3(0.3f, 12f + RouteScenery.Deep, 0.3f), Stone);
            mast.Box(pose, new Vector3(0f, 12.3f, 0f), new Vector3(0.35f, 1.1f, 2.6f), Dark);
            foreach (var z in new[] { -0.9f, 0f, 0.9f })
                lamps.Box(pose, new Vector3(-side * 0.2f, 12.3f, z), new Vector3(0.08f, 0.7f, 0.65f), White);
            break;
        }
        s.Add(mast, "floodlight", s.LandmarkGroup, s.Solid);
        s.Add(lamps, "floodlight lamps", s.LandmarkGroup, s.Glow);
    }
}
