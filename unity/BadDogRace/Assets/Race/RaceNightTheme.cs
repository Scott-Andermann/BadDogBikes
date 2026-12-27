using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// A downtown criterium after dark: a lantern railing all the way round, utility cables, neon shopfronts and grandstands,
/// with a neon arch, a footbridge and floodlights to mark the lap. No names or lettering anywhere.
public class RaceNightTheme : SceneryTheme
{
    static readonly Color32 Steel = Hex(0xA7A2C8), Frame = Hex(0x6D4BA8), Plum = Hex(0x4A3372), Stone = Hex(0x5B5488), Dark = Hex(0x262347), Board = Hex(0x3B3566), Back = Hex(0x2E2458),
        Coral = Hex(0xFF7A6B), Teal = Hex(0x2F8F9D), Cyan = Hex(0x62E6F2), Pink = Hex(0xF477DC), Warm = Hex(0xFFD69D), White = Hex(0xF5F0FA);

    /// Meters between railing posts, between utility poles, and between shopfronts.
    const float Rail = 2.5f, Poles = 40f, Shopfront = 20f;

    public override bool Knows(string type) => type is "grandstand" or "arch" or "footbridge" or "floodlight";

    public override void Dress(RouteScenery s, float spacing)
    {
        if (spacing > 0f)
        {
            if (s.Sea == 0)
            {
                AddBarriers(s, s.Group("barriers", hiddenByReducedMotion: true).transform);
                AddCables(s);
            }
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

    static bool BeforeTrap(RouteScenery s, float meters) => RoadsideRoom.TrapInSight(s.Traps, meters, s.Track.Main.Length);

    /// The canal-side railing from the concept art: dark posts and two rails, with a lantern on every third post.
    static void AddBarriers(RouteScenery s, Transform parent)
    {
        var track = s.Track;
        var edge = track.WidthMeters / 2f + 0.25f;
        var clear = track.WidthMeters / 2f + 0.1f;
        var joints = RouteScenery.JointMeters(track, Rail);
        foreach (var stretch in Enumerable.Range(0, joints.Length).GroupBy(i => (int)(joints[i] / RouteScenery.ChunkMeters)))
        {
            SceneryMesh mesh = new(), lanterns = new();
            foreach (var i in stretch)
                foreach (var side in new[] { -1f, 1f })
                {
                    float from = joints[i], to = i + 1 < joints.Length ? joints[i + 1] : track.Main.Length;
                    var a = RaceTrack.Offset(RouteScenery.Upright(track, from), side * edge);
                    var b = RaceTrack.Offset(RouteScenery.Upright(track, to), side * edge).position;
                    // Inside a hairpin the edge folds back over the road.
                    if (RouteScenery.OnRoad(track, a.position, from, clear) || RouteScenery.OnRoad(track, b, to, clear)
                        || RouteScenery.OnRoad(track, (a.position + b) / 2f, (from + to) / 2f, clear)) continue;
                    var lit = i % 3 == 0;
                    Post(mesh, a, lit ? 1.25f : 1f, 0.12f, Dark);
                    if (lit)
                    {
                        lanterns.Box(a, new Vector3(0f, 1.48f, 0f), new Vector3(0.3f, 0.45f, 0.3f), Warm);
                        mesh.Box(a, new Vector3(0f, 1.76f, 0f), new Vector3(0.42f, 0.1f, 0.42f), Dark);
                    }
                    var p = a.position;
                    Vector3 up = Vector3.up;
                    Both(mesh, p + up * 0.88f, p + up * 0.96f, b + up * 0.96f, b + up * 0.88f, Stone);
                    Both(mesh, p + up * 0.46f, p + up * 0.52f, b + up * 0.52f, b + up * 0.46f, Stone);
                }
            s.Add(mesh, "barriers", parent, s.Solid);
            s.Add(lanterns, "lantern lights", parent, s.Glow);
        }
    }

    /// A square post standing on `at`, without the faces nobody sees.
    static void Post(SceneryMesh mesh, Pose at, float height, float thick, Color32 color)
    {
        Vector3 P(float x, float y, float z) => at.position + at.rotation * new Vector3(x * thick / 2f, y, z * thick / 2f);
        foreach (var (x, z, nextX, nextZ) in new[] { (-1f, -1f, -1f, 1f), (-1f, 1f, 1f, 1f), (1f, 1f, 1f, -1f), (1f, -1f, -1f, -1f) })
            mesh.Facing(P(x, -0.1f, z), P(x, height, z), P(nextX, height, nextZ), P(nextX, -0.1f, nextZ),
                at.rotation * new Vector3(x + nextX, 0f, z + nextZ), color);
    }

    /// Utility poles taking turns beside the road, with two sagging cables to the next, none where they could sit in
    /// front of a Speed Trap sign.
    static void AddCables(RouteScenery s)
    {
        var track = s.Track;
        var off = track.WidthMeters / 2f + 0.6f;
        const float high = 8f, sag = 0.9f;
        var group = s.Group("cables").transform;
        SceneryMesh poles = new(), wires = new();
        var here = new Pose(Vector3.zero, Quaternion.identity);
        // Halfway between two shops. The pictures stand farther back than the poles.
        var shops = RouteScenery.JointMeters(track, Shopfront);
        var joints = Enumerable.Range(0, shops.Length / 2).Select(i => shops[i * 2] + track.Main.Length / shops.Length / 2f).ToArray();
        Pose? last = null;
        for (var i = 0; i < joints.Length; i++)
        {
            var meters = joints[i];
            var pose = RaceTrack.Offset(RouteScenery.Upright(track, meters), (i % 2 == 0 ? -1f : 1f) * off);
            if (meters < 10f || meters > track.Main.Length - 10f || BeforeTrap(s, meters) || Near(s, meters, 8f)
                || RouteScenery.OnRoad(track, pose.position, meters, off - 0.2f))
            {
                last = null;
                continue;
            }
            poles.Box(pose, new Vector3(0f, (high - RouteScenery.Deep) / 2f, 0f), new Vector3(0.22f, high + RouteScenery.Deep, 0.22f), Dark);
            poles.Box(pose, new Vector3(0f, high - 0.2f, 0f), new Vector3(0.9f, 0.12f, 0.12f), Dark);
            if (last is { } before && !BeforeTrap(s, meters - Poles / 2f) && !Near(s, meters - Poles / 2f, Poles / 2f))
                foreach (var arm in new[] { -0.35f, 0.35f }) // short of the shop fronts
                {
                    Vector3 from = before.position + before.rotation * new Vector3(arm, high - 0.1f, 0f);
                    Vector3 to = pose.position + pose.rotation * new Vector3(arm, high - 0.1f, 0f);
                    Vector3 Wire(float t) => Vector3.Lerp(from, to, t) + Vector3.down * sag * (1f - (2f * t - 1f) * (2f * t - 1f));
                    for (var k = 0; k < 4; k++) wires.Bar(here, Wire(k / 4f), Wire((k + 1) / 4f), 0.06f, Dark);
                }
            last = pose;
        }
        s.Add(poles, "poles", group, s.Solid);
        s.Add(wires, "wires", group, s.Solid);
    }

    /// Neon shops behind the railing, with pavement reflections. On the waterfront they stand on the town side.
    static void AddShopfronts(RouteScenery s)
    {
        var track = s.Track;
        var length = track.Main.Length;
        var half = track.WidthMeters / 2f;
        var roadPoints = new List<Vector2>();
        var cameraPoints = new List<Vector2>();
        var shortcutPoints = new List<Vector2>();
        for (var m = 0f; m < length; m += 1f)
        {
            var pose = track.Main.PoseAt(m);
            roadPoints.Add(SceneryStretches.Flat(pose.position));
            foreach (var behind in new[] { 7.75f, 9.5f })
                cameraPoints.Add(SceneryStretches.Flat(pose.position - pose.rotation * Vector3.forward * behind));
        }
        foreach (var path in track.Shortcuts)
            for (var m = 0f; m <= path.Length; m += 1f)
                shortcutPoints.Add(SceneryStretches.Flat(path.PoseAt(m).position));
        var road = new RoadGrid(roadPoints);
        var camera = new RoadGrid(cameraPoints);
        var shortcuts = new RoadGrid(shortcutPoints);
        bool InTheWay(Vector3 point)
        {
            var p = SceneryStretches.Flat(point);
            return road.Any(p, half + 1f) || camera.Any(p, 1.5f) || shortcuts.Any(p, 4.5f);
        }
        var group = s.Group("shopfronts").transform;
        var paint = s.Keep(NeonShopfront.Paint());
        var next = 0;
        var sides = s.Sea == 0 ? new[] { -1f, 1f } : new[] { (float)-s.Sea };
        var meters = RouteScenery.JointMeters(track, Shopfront);
        foreach (var stretch in meters.GroupBy(m => (int)(m / RouteScenery.ChunkMeters)))
        {
            var pictures = new NeonShopfront();
            SceneryMesh backs = new(), pavement = new(), reflections = new();
            foreach (var m in stretch)
                foreach (var side in sides)
                {
                    if (Near(s, m, 14f) || m < 14f || m > length - 14f
                        || new[] { -10f, -5f, 0f, 5f, 10f }.Any(along => BeforeTrap(s, m + along))) continue;
                    var at = RouteScenery.Upright(track, m);
                    var (left, right, facing) = NeonShopfront.Ground(at, side, half);
                    // Check the illustrated front and the block behind it against the roads and the chase camera.
                    if (Enumerable.Range(0, 24).Any(i => InTheWay(Vector3.Lerp(left, right, i / 23f))
                            || InTheWay(Vector3.Lerp(left, right, i / 23f) - facing * 2.5f))) continue;

                    // Each end stands on the road's height beside it, so a picture on a slope doesn't float.
                    float Lift(Vector3 end) => track.Main.PoseAt(m + Vector3.Dot(end - at.position, at.rotation * Vector3.forward)).position.y - at.position.y;
                    var shopIndex = next++;
                    var shop = pictures.Pick(shopIndex);
                    pictures.Add(shop, left + Vector3.up * Lift(left), right + Vector3.up * Lift(right));

                    if (shopIndex % 3 == 0)
                    {
                        var vending = shopIndex % 6 == 0;
                        var prop = vending ? pictures.VendingMachine : pictures.DeliveryCrates;
                        var centre = Vector3.Lerp(left, right, side < 0f ? 0.77f : 0.23f) + facing * 0.9f;
                        var span = (right - left).normalized * (vending ? 1.25f : 1.65f);
                        var propLeft = centre - span;
                        var propRight = centre + span;
                        if (!InTheWay(propLeft) && !InTheWay(centre) && !InTheWay(propRight))
                            pictures.Add(prop, propLeft + Vector3.up * Lift(propLeft), propRight + Vector3.up * Lift(propRight));
                    }

                    // Something solid behind the lower half, so it isn't a sheet of paper.
                    var tall = NeonShopfront.Wide * shop.h / shop.w * 0.55f;
                    var back = new Pose((left + right) / 2f - facing * 1.3f, Quaternion.LookRotation(facing));
                    backs.Box(back, new Vector3(0f, (tall - RouteScenery.Deep) / 2f, 0f),
                        new Vector3(NeonShopfront.Wide * 0.8f, tall + RouteScenery.Deep, 2.4f), Back);
                    AddPavement(pavement, reflections, track, m, side, shop.neon);
                }
            s.Keep(pictures.Build("shopfronts", group, paint));
            s.Add(backs, "shopfront backs", group, s.Solid);
            s.Add(pavement, "pavement", group, s.Solid);
            s.Add(reflections, "reflections", group, s.Solid);
        }
    }

    /// The pavement in front of one shop, following the road's height, with its lights smeared across it.
    static void AddPavement(SceneryMesh pavement, SceneryMesh reflections, RaceTrack track, float meters, float side, int neon)
    {
        var edge = track.WidthMeters / 2f;
        Vector3 P(float along, float out_, float lift) =>
            RaceTrack.Offset(track.Main.PoseAt(meters + along), side * (edge + out_)).position + Vector3.up * lift;
        for (var along = -Shopfront / 2f; along < Shopfront / 2f - 0.1f; along += Shopfront / 4f)
            pavement.Facing(P(along, 0.02f, -0.04f), P(along + Shopfront / 4f, 0.02f, -0.04f), P(along + Shopfront / 4f, 1.2f, -0.04f), P(along, 1.2f, -0.04f),
                Vector3.up, Stone);
        void Smear(float along, float thick, Color32 color) =>
            reflections.Facing(P(along - thick, 0.1f, -0.03f), P(along + thick, 0.1f, -0.03f), P(along + thick, 1.15f, -0.03f), P(along - thick, 1.15f, -0.03f),
                Vector3.up, color);
        if (neon != 0)
        {
            var dim = Color32.Lerp(RouteScenery.Hex(neon), Stone, 0.35f);
            foreach (var along in new[] { -2.6f, -1.9f, 0.4f }) Smear(along, 0.16f, dim);
        }
        Smear(-0.6f, 0.3f, Color32.Lerp(Warm, Stone, 0.4f));
    }

    /// A neon hoop over the road where the first climb ends.
    static void AddArch(RouteScenery s, float meters)
    {
        SceneryMesh frame = new(), neon = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var post = s.Track.WidthMeters / 2f + 0.7f;
        foreach (var x in new[] { -post, post })
            frame.Box(pose, new Vector3(x, (RouteScenery.Overhead - RouteScenery.Deep) / 2f, 0f), new Vector3(0.6f, RouteScenery.Overhead + RouteScenery.Deep, 0.6f), Frame);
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
            span.Box(pose, new Vector3(x, (under + 2f - RouteScenery.Deep) / 2f, 0f), new Vector3(1.2f, under + 2f + RouteScenery.Deep, 2.2f), Frame);
            lights.Box(pose, new Vector3(x, 3.2f, -1.13f), new Vector3(0.7f, 2.4f, 0.05f), Warm);
        }
        span.Box(pose, new Vector3(0f, under + 0.25f, 0f), new Vector3(2f * post, 0.5f, 2f), Plum);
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
            mast.Box(pose, new Vector3(0f, (12f - RouteScenery.Deep) / 2f, 0f), new Vector3(0.3f, 12f + RouteScenery.Deep, 0.3f), Frame);
            mast.Box(pose, new Vector3(0f, 12.3f, 0f), new Vector3(0.35f, 1.1f, 2.6f), Dark);
            foreach (var z in new[] { -0.9f, 0f, 0.9f })
                lamps.Box(pose, new Vector3(-side * 0.2f, 12.3f, z), new Vector3(0.08f, 0.7f, 0.65f), White);
            break;
        }
        s.Add(mast, "floodlight", s.LandmarkGroup, s.Solid);
        s.Add(lamps, "floodlight lamps", s.LandmarkGroup, s.Glow);
    }
}
