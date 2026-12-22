using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Sizzle's look: trees, posts and paving joints every few meters, with a tunnel, a neon arch, a tree canopy and a crowd.
public class WoodsTheme : SceneryTheme
{
    static readonly Color32 Post = Hex(0x8C7FB8), Wall = Hex(0x33305A), WallDark = Hex(0x262347),
        Portal = Hex(0x5B5488), Trunk = Hex(0x4A3A5C), LeafDark = Hex(0x24505E), Leaf = Hex(0x2D6974), Board = Hex(0x3B3566);
    static readonly Color32 Cyan = Hex(0x62E6F2), Pink = Hex(0xF477DC), Warm = Hex(0xFFD69D), Violet = Hex(0xA072CB);
    static Color32 Hex(int rgb) => RouteScenery.Hex(rgb);

    /// A tree beside the road at `meters`, taking the place of a post.
    public struct Tree { public Pose pose; public float meters, side, radius, height; public bool pine; }

    /// Where the road runs and where the camera goes, to keep trees out of both.
    class Room
    {
        readonly RoadGrid road, camera;
        readonly float half;

        public Room(RaceTrack track)
        {
            List<Vector2> middle = new(), behind = new();
            for (var m = 0f; m < track.Main.Length; m += 1f)
            {
                var pose = track.Main.PoseAt(m);
                middle.Add(Flat(pose.position));
                foreach (var back in new[] { 6f, 9.5f }) behind.Add(Flat(pose.position - pose.rotation * Vector3.forward * back));
            }
            (road, camera, half) = (new RoadGrid(middle), new RoadGrid(behind), track.WidthMeters / 2f);
        }

        public bool For(Vector2 at, float radius) => !road.Any(at, half + radius + 0.3f) && !camera.Any(at, radius + 0.7f);
    }

    Transform posts, trees;
    Room room; // for stretches

    public override bool Knows(string type) => type is "tunnel" or "arch" or "canopy" or "crowd";

    public override void Dress(RouteScenery s, float spacing)
    {
        posts = s.Group("posts", hiddenByReducedMotion: true).transform;
        trees = s.Group("trees", hiddenByReducedMotion: true).transform;
        if (spacing > 0f)
        {
            var places = TreePlaces(s.Track, s.Traps, spacing, s.Landmarks);
            // In stretches, so the camera skips the ones it can't see.
            foreach (var stretch in places.GroupBy(t => (int)(t.meters / RouteScenery.ChunkMeters))) AddTrees(s, stretch);
            foreach (var stretch in PostPlaces(s.Track, spacing, places).Select((pose, i) => (pose, i)).GroupBy(p => (int)(p.i * spacing / 2f / RouteScenery.ChunkMeters)))
                AddPosts(s, stretch.Select(p => p.pose));
        }
        foreach (var mark in s.Landmarks)
            switch (mark.type)
            {
                case "tunnel": AddTunnel(s, mark); break;
                case "arch": AddArch(s, mark); break;
                case "canopy": AddCanopy(s, mark); break;
                case "crowd": s.AddCrowd(mark, bothSides: false, simple: s.Long, Portal, Board, Cyan, Pink); break;
            }
    }

    public override bool ByStretch => true;

    public override void DressStretch(RouteScenery s, Stretch stretch)
    {
        room ??= new Room(s.Track);
        var places = TreePlaces(s.Track, s.Traps, s.Joints, stretch.FirstJoint, stretch.EndJoint, s.Landmarks, room, new System.Random(75 + stretch.Index)).ToArray();
        if (places.Length > 0) AddTrees(s, places);
        AddPosts(s, PostPlaces(s.Track, s.Joints[stretch.FirstJoint..stretch.EndJoint], places));
    }

    /// A tree in every other post's place, wherever it fits clear of the road, the camera, Speed Traps and landmarks.
    public static Tree[] TreePlaces(RaceTrack track, float[] traps, float spacing, RouteScenery.Landmark[] landmarks)
    {
        var joints = RouteScenery.JointMeters(track, spacing);
        return TreePlaces(track, traps, joints, 0, joints.Length, landmarks, new Room(track), new System.Random(75)).ToArray(); // the same trees every ride
    }

    static IEnumerable<Tree> TreePlaces(RaceTrack track, float[] traps, float[] joints, int first, int end, RouteScenery.Landmark[] landmarks, Room room, System.Random random)
    {
        float Between(float low, float high) => Mathf.Lerp(low, high, (float)random.NextDouble());
        var length = track.Main.Length;
        var taken = Taken(landmarks);
        for (var i = first; i < end; i++)
        {
            var side = i % 2 == 0 ? -1f : 1f; // opposite sides take turns, so one passes at every joint
            var tree = new Tree { meters = joints[i], side = side, radius = Between(0.8f, 1.5f), pine = random.Next(3) > 0 };
            tree.height = tree.radius * Between(2.6f, 3.4f);
            tree.pose = RaceTrack.Offset(RouteScenery.Upright(track, tree.meters), side * (track.WidthMeters / 2f + tree.radius + Between(0.45f, 1.6f)));
            if (tree.meters < 4f || taken.Any(t => tree.meters > t.from && tree.meters < t.to)
                || traps.Any(trap => Mathf.Repeat(trap - tree.meters, length) < RouteScenery.TrapSight)) continue;
            if (room.For(Flat(tree.pose.position), tree.radius)) yield return tree;
        }
    }

    /// The stretches landmarks take, with a margin. Two with no room for a tree between them are one.
    static List<(float from, float to)> Taken(RouteScenery.Landmark[] landmarks)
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

    static Vector2 Flat(Vector3 p) => new Vector2(p.x, p.z);

    /// Both roadsides at each joint, leaving out posts that would land on the road inside a tight turn, and those a tree replaces.
    public static Pose[] PostPlaces(RaceTrack track, float spacing, Tree[] trees = null) => PostPlaces(track, RouteScenery.JointMeters(track, spacing), trees);

    static Pose[] PostPlaces(RaceTrack track, float[] joints, Tree[] trees)
    {
        var clear = track.WidthMeters / 2f + 0.1f;
        var places = new List<Pose>();
        foreach (var meters in joints)
            foreach (var side in new[] { -1f, 1f })
            {
                if (trees != null && trees.Any(t => t.meters == meters && t.side == side)) continue;
                var place = RaceTrack.Offset(RouteScenery.Upright(track, meters), side * (track.WidthMeters / 2f + 0.17f));
                if (!RouteScenery.OnRoad(track, place.position, meters, clear)) places.Add(place);
            }
        return places.ToArray();
    }

    void AddTrees(RouteScenery s, IEnumerable<Tree> places)
    {
        var mesh = new SceneryMesh();
        foreach (var tree in places)
        {
            float r = tree.radius, h = tree.height, turn = tree.meters;
            mesh.Box(tree.pose, new Vector3(0f, (h * 0.6f - RouteScenery.Deep) / 2f, 0f), new Vector3(0.2f, h * 0.6f + RouteScenery.Deep, 0.2f), Trunk);
            if (tree.pine)
                for (var tier = 0; tier < 3; tier++)
                    mesh.Cone(tree.pose, new Vector3(0f, h * (0.2f + 0.24f * tier), 0f), r * (1f - 0.24f * tier), h * 0.42f, turn + tier, tier % 2 == 0 ? LeafDark : Leaf);
            else
            {
                mesh.Clump(tree.pose, new Vector3(0f, h * 0.62f, 0f), r, turn, Leaf);
                mesh.Clump(tree.pose, new Vector3(r * 0.2f, h * 0.62f + r * 0.65f, 0f), r * 0.65f, turn + 1f, LeafDark);
            }
        }
        s.Add(mesh, "trees", trees, s.Solid);
    }

    void AddPosts(RouteScenery s, IEnumerable<Pose> places)
    {
        SceneryMesh body = new(), tip = new();
        foreach (var pose in places)
        {
            body.Box(pose, new Vector3(0f, 0.05f, 0f), new Vector3(0.12f, 0.9f, 0.12f), Post);
            tip.Box(pose, new Vector3(0f, 0.54f, 0f), new Vector3(0.13f, 0.09f, 0.13f), Violet);
        }
        s.Add(body, "posts", posts, s.Solid);
        s.Add(tip, "reflectors", posts, s.Glow);
    }

    /// How much farther out each side stands than on Sizzle's 3.2 m road, which the landmarks were drawn for.
    static float Widening(RouteScenery s) => Mathf.Max(0f, s.Track.WidthMeters / 2f - 1.6f);
    static Vector2 Wider(Vector2 p, float by) => new Vector2(p.x + Mathf.Sign(p.x) * by, p.y);
    static Vector3 Wider(Vector3 p, float by) => new Vector3(p.x + (p.x > 0f ? by : p.x < 0f ? -by : 0f), p.y, p.z);

    /// A short underpass with a hoop of light every few meters.
    static void AddTunnel(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh shell = new(), lights = new();
        Vector2[] inner = { new(-2.9f, -RouteScenery.Deep), new(-2.9f, 4f), new(-1.9f, 5.9f), new(1.9f, 5.9f), new(2.9f, 4f), new(2.9f, -RouteScenery.Deep) };
        Vector2[] outer = { new(-3.5f, -RouteScenery.Deep), new(-3.5f, 4.4f), new(-2.2f, 6.7f), new(2.2f, 6.7f), new(3.5f, 4.4f), new(3.5f, -RouteScenery.Deep) };
        var by = Widening(s);
        inner = System.Array.ConvertAll(inner, p => Wider(p, by));
        outer = System.Array.ConvertAll(outer, p => Wider(p, by));
        const float step = 2f;
        Vector3 P(float meters, Vector2 p) { var pose = RouteScenery.Upright(s.Track, meters); return pose.position + pose.rotation * new Vector3(p.x, p.y, 0f); }
        for (var m = mark.fromMeters; m < mark.toMeters; m += step)
            for (var i = 0; i + 1 < inner.Length; i++)
            {
                shell.Quad(P(m, inner[i]), P(m + step, inner[i]), P(m + step, inner[i + 1]), P(m, inner[i + 1]), i % 2 == 0 ? Wall : WallDark);
                shell.Quad(P(m, outer[i + 1]), P(m + step, outer[i + 1]), P(m + step, outer[i]), P(m, outer[i]), WallDark);
            }
        for (var i = 0; i + 1 < inner.Length; i++)
        {
            shell.Quad(P(mark.fromMeters, inner[i]), P(mark.fromMeters, inner[i + 1]), P(mark.fromMeters, outer[i + 1]), P(mark.fromMeters, outer[i]), Portal);
            shell.Quad(P(mark.toMeters, outer[i]), P(mark.toMeters, outer[i + 1]), P(mark.toMeters, inner[i + 1]), P(mark.toMeters, inner[i]), Portal);
        }
        // Six meters apart, so even a fast descent passes fewer than three a second.
        for (var m = mark.fromMeters + 2f; m < mark.toMeters; m += 6f)
        {
            var pose = RouteScenery.Upright(s.Track, m);
            Vector3[] hoop = { new(-2.84f, 0.2f), new(-2.84f, 3.98f), new(-1.87f, 5.82f), new(1.87f, 5.82f), new(2.84f, 3.98f), new(2.84f, 0.2f) };
            for (var i = 0; i + 1 < hoop.Length; i++) lights.Bar(pose, Wider(hoop[i], by), Wider(hoop[i + 1], by), 0.09f, (int)(m / 6f) % 2 == 0 ? Cyan : Violet);
        }
        s.Add(shell, "tunnel", s.LandmarkGroup, s.Solid);
        s.Add(lights, "tunnel lights", s.LandmarkGroup, s.Glow);
    }

    /// Two peaks of neon where the steep part of the climb ends.
    static void AddArch(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh frame = new(), neon = new();
        var pose = RouteScenery.Upright(s.Track, mark.fromMeters);
        foreach (var side in new[] { -1f, 1f })
            frame.Box(pose, new Vector3(side * (2.7f + Widening(s)), (RouteScenery.Overhead - RouteScenery.Deep) / 2f, 0f), new Vector3(0.5f, RouteScenery.Overhead + RouteScenery.Deep, 0.5f), Portal);
        foreach (var (z, lift, color) in new[] { (-0.3f, 0f, Pink), (-0.3f, 0.55f, Cyan), (0.3f, 0f, Pink) })
        {
            Vector3[] peaks = { new(-2.7f, 0.6f, z), new(-2.7f, RouteScenery.Overhead + lift, z), new(-1.35f, RouteScenery.Overhead + 1.7f + lift, z), new(0f, RouteScenery.Overhead + 0.5f + lift, z),
                new(1.35f, RouteScenery.Overhead + 1.7f + lift, z), new(2.7f, RouteScenery.Overhead + lift, z), new(2.7f, 0.6f, z) };
            for (var i = 0; i + 1 < peaks.Length; i++)
                if (lift == 0f || i is > 0 and < 5) neon.Bar(pose, Wider(peaks[i], Widening(s)), Wider(peaks[i + 1], Widening(s)), 0.16f, color);
        }
        s.Add(frame, "climb arch", s.LandmarkGroup, s.Solid);
        s.Add(neon, "climb arch lights", s.LandmarkGroup, s.Glow);
    }

    /// Trees that meet over the road, with a string of lanterns under them.
    static void AddCanopy(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh trees = new(), lanterns = new();
        var n = 0;
        var by = Widening(s);
        for (var m = mark.fromMeters; m <= mark.toMeters; m += 6f, n++)
        {
            var pose = RouteScenery.Upright(s.Track, m);
            var side = n % 2 == 0 ? -1f : 1f;
            var turn = n * 1.7f;
            trees.Box(pose, new Vector3(side * (3.6f + by), (6.4f - RouteScenery.Deep) / 2f, 0f), new Vector3(0.42f, 6.4f + RouteScenery.Deep, 0.42f), Trunk);
            trees.Bar(pose, new Vector3(side * (3.6f + by), 5.2f, 0f), new Vector3(side * 1.2f, 7.1f, 0f), 0.26f, Trunk);
            trees.Clump(pose, new Vector3(side * (3.7f + by), 7.4f, 0f), 2.4f, turn, LeafDark);
            trees.Clump(pose, new Vector3(side * 1.2f, 7.6f, 1.4f), 2.1f, turn + 1f, Leaf);
            trees.Clump(pose, new Vector3(-side * 1.1f, 7.9f, -1.2f), 1.9f, turn + 2f, LeafDark);
            for (var x = -2; x <= 2; x++)
                lanterns.Box(pose, new Vector3(x * (0.8f + by / 2f), 5.75f + 0.09f * x * x, 0f), new Vector3(0.13f, 0.17f, 0.13f), Warm);
        }
        s.Add(trees, "canopy", s.LandmarkGroup, s.Solid);
        s.Add(lanterns, "lanterns", s.LandmarkGroup, s.Glow);
    }
}
