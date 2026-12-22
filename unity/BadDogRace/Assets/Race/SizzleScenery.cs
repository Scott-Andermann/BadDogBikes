using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Things close to Sizzle's road, so that slow riding still looks like moving: trees, posts and paving joints every few meters,
/// and a landmark or two to look forward to each lap. It only decorates; the road and its Speed Traps are in the track model.
/// Landmarks stand clear of every Braking Zone. Replacing Sizzle's GPX means placing them again.
public class SizzleScenery : MonoBehaviour
{
    public const string Track = "route-sizzle";
    const float TunnelStart = 452f, TunnelEnd = 486f, ArchAt = 1132f, CanopyStart = 1150f, CanopyEnd = 1222f, CrowdStart = 1450f;
    /// How deep things reach below the road, to meet the ground beside it.
    const float Deep = 4.5f;
    /// Nothing over the road comes lower than this: the camera rides at up to 5 m.
    const float Overhead = 5.6f;
    const float ChunkMeters = 60f;
    const float CrowdSight = 90f;

    static readonly Color32 Joint = Hex(0x463F68), Post = Hex(0x8C7FB8), Wall = Hex(0x33305A), WallDark = Hex(0x262347),
        Portal = Hex(0x5B5488), Trunk = Hex(0x4A3A5C), LeafDark = Hex(0x24505E), Leaf = Hex(0x2D6974), Board = Hex(0x3B3566);
    static readonly Color32 Cyan = Hex(0x62E6F2), Pink = Hex(0xF477DC), Warm = Hex(0xFFD69D), Violet = Hex(0xA072CB);
    static Color32 Hex(int rgb) => new Color32((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb, 255);

    /// A tree beside the road at `meters`, taking the place of a post.
    public struct Tree { public Pose pose; public float meters, side, radius, height; public bool pine; }

    /// Trees keep this far back from a Speed Trap, so its signs are in plain view while the rider slows.
    const float TrapSight = 32f;

    class Fan { public Transform body; public Vector3 rest; public float phase; }

    RaceTrack track;
    GameObject posts, trees, crowd;
    readonly List<Fan> fans = new();
    readonly List<Material> materials = new();
    readonly List<Mesh> meshes = new();

    /// Evenly spaced places along the lap, as near to `spacing` apart as a whole number of them allows.
    public static float[] JointMeters(RaceTrack track, float spacing)
    {
        var count = Mathf.RoundToInt(track.Main.Length / spacing);
        return Enumerable.Range(0, count).Select(i => i * track.Main.Length / count).ToArray();
    }

    /// A tree in every other post's place, wherever it fits clear of the road, the camera, Speed Traps and landmarks.
    public static Tree[] TreePlaces(RaceTrack track, float[] traps, float spacing)
    {
        var random = new System.Random(75); // the same trees every ride
        float Between(float low, float high) => Mathf.Lerp(low, high, (float)random.NextDouble());
        var length = track.Main.Length;
        var kept = new List<Vector2>(); // where the road runs, and where the camera goes
        var road = new List<Vector2>();
        for (var m = 0f; m < length; m += 1f)
        {
            var pose = track.Main.PoseAt(m);
            road.Add(Flat(pose.position));
            foreach (var back in new[] { 6f, 9.5f }) kept.Add(Flat(pose.position - pose.rotation * Vector3.forward * back));
        }
        var trees = new List<Tree>();
        var joints = JointMeters(track, spacing);
        for (var i = 0; i < joints.Length; i++)
        {
            var side = i % 2 == 0 ? -1f : 1f; // opposite sides take turns, so one passes at every joint
            var tree = new Tree { meters = joints[i], side = side, radius = Between(0.8f, 1.5f), pine = random.Next(3) > 0 };
            tree.height = tree.radius * Between(2.6f, 3.4f);
            tree.pose = RaceTrack.Offset(Upright(track, tree.meters), side * (track.WidthMeters / 2f + tree.radius + Between(0.45f, 1.6f)));
            if (Landmark(tree.meters) || traps.Any(trap => Mathf.Repeat(trap - tree.meters, length) < TrapSight)) continue;
            var at = Flat(tree.pose.position);
            if (road.Any(p => Vector2.Distance(p, at) < track.WidthMeters / 2f + tree.radius + 0.3f)) continue;
            if (kept.Any(p => Vector2.Distance(p, at) < tree.radius + 0.7f)) continue;
            trees.Add(tree);
        }
        return trees.ToArray();
    }

    static bool Landmark(float meters) =>
        meters > TunnelStart - 6f && meters < TunnelEnd + 6f || meters > ArchAt - 6f && meters < CanopyEnd + 6f || meters > CrowdStart - 6f || meters < 4f;

    static Vector2 Flat(Vector3 p) => new Vector2(p.x, p.z);

    /// Both roadsides at each joint, leaving out posts that would land on the road inside a tight turn, and those a tree replaces.
    public static Pose[] PostPlaces(RaceTrack track, float spacing, Tree[] trees = null)
    {
        var clear = track.WidthMeters / 2f + 0.1f;
        var places = new List<Pose>();
        foreach (var meters in JointMeters(track, spacing))
            foreach (var side in new[] { -1f, 1f })
            {
                if (trees != null && trees.Any(t => t.meters == meters && t.side == side)) continue;
                var place = RaceTrack.Offset(Upright(track, meters), side * (track.WidthMeters / 2f + 0.17f));
                var blocked = false;
                for (var near = -14f; near <= 14f && !blocked; near += 0.25f)
                {
                    var away = track.Main.PoseAt(meters + near).position - place.position;
                    away.y = 0f;
                    blocked = away.magnitude < clear;
                }
                if (!blocked) places.Add(place);
            }
        return places.ToArray();
    }

    static Pose Upright(RaceTrack track, float meters)
    {
        var pose = track.Main.PoseAt(meters);
        return new Pose(pose.position, Quaternion.LookRotation(Vector3.ProjectOnPlane(pose.rotation * Vector3.forward, Vector3.up), Vector3.up));
    }

    /// `spacing` is the distance between posts; 0 leaves out the posts, trees and joints.
    public static SizzleScenery Build(RaceTrack track, Transform parent, float spacing)
    {
        var scenery = new GameObject("Sizzle scenery").AddComponent<SizzleScenery>();
        scenery.transform.SetParent(parent, false);
        scenery.track = track;
        var solid = scenery.Paint(0f);
        var glow = scenery.Paint(2f);
        scenery.posts = scenery.Group("posts");
        scenery.trees = scenery.Group("trees");
        var joints = scenery.Group("joints");
        if (spacing > 0f)
        {
            var layout = Resources.Load<TextAsset>($"Tracks/{Track}/layout");
            var trees = TreePlaces(track, layout ? TrapBanner.CornerMeters(layout.text) : new float[0], spacing);
            scenery.AddTrees(trees, solid);
            scenery.AddPosts(spacing, trees, solid, glow);
            scenery.AddJoints(joints.transform, spacing, solid);
        }
        var landmarks = scenery.Group("landmarks").transform;
        scenery.AddTunnel(landmarks, solid, glow);
        scenery.AddArch(landmarks, solid, glow);
        scenery.AddCanopy(landmarks, solid, glow);
        scenery.crowd = new GameObject("crowd");
        scenery.crowd.transform.SetParent(landmarks, false);
        scenery.AddCrowd(solid, glow);
        return scenery;
    }

    Material Paint(float emission)
    {
        var paint = RaceLook.Make(emission, outline: 0f);
        paint.SetColor("_RimColor", Color.black);
        paint.SetShaderPassEnabled("SRPDefaultUnlit", false);
        materials.Add(paint);
        return paint;
    }

    GameObject Group(string name)
    {
        var group = new GameObject(name);
        group.transform.SetParent(transform, false);
        return group;
    }

    void Add(SceneryMesh shape, string name, Transform parent, Material material) =>
        meshes.Add(shape.Build(name, parent, material).GetComponent<MeshFilter>().sharedMesh);

    void AddTrees(Tree[] places, Material solid)
    {
        foreach (var stretch in places.GroupBy(t => (int)(t.meters / ChunkMeters)))
        {
            var mesh = new SceneryMesh();
            foreach (var tree in stretch)
            {
                float r = tree.radius, h = tree.height, turn = tree.meters;
                mesh.Box(tree.pose, new Vector3(0f, (h * 0.6f - Deep) / 2f, 0f), new Vector3(0.2f, h * 0.6f + Deep, 0.2f), Trunk);
                if (tree.pine)
                    for (var tier = 0; tier < 3; tier++)
                        mesh.Cone(tree.pose, new Vector3(0f, h * (0.2f + 0.24f * tier), 0f), r * (1f - 0.24f * tier), h * 0.42f, turn + tier, tier % 2 == 0 ? LeafDark : Leaf);
                else
                {
                    mesh.Clump(tree.pose, new Vector3(0f, h * 0.62f, 0f), r, turn, Leaf);
                    mesh.Clump(tree.pose, new Vector3(r * 0.2f, h * 0.62f + r * 0.65f, 0f), r * 0.65f, turn + 1f, LeafDark);
                }
            }
            Add(mesh, "trees", trees.transform, solid);
        }
    }

    void AddPosts(float spacing, Tree[] instead, Material solid, Material glow)
    {
        // In stretches, so the camera skips the ones it can't see.
        foreach (var stretch in PostPlaces(track, spacing, instead).Select((pose, i) => (pose, i)).GroupBy(p => (int)(p.i * spacing / 2f / ChunkMeters)))
        {
            SceneryMesh body = new(), tip = new();
            foreach (var (pose, _) in stretch)
            {
                body.Box(pose, new Vector3(0f, 0.05f, 0f), new Vector3(0.12f, 0.9f, 0.12f), Post);
                tip.Box(pose, new Vector3(0f, 0.54f, 0f), new Vector3(0.13f, 0.09f, 0.13f), Violet);
            }
            Add(body, "posts", posts.transform, solid);
            Add(tip, "reflectors", posts.transform, glow);
        }
    }

    void AddJoints(Transform parent, float spacing, Material solid)
    {
        var half = track.WidthMeters / 2f - 0.42f; // inside the painted edge lines
        foreach (var stretch in JointMeters(track, spacing).GroupBy(m => (int)(m / ChunkMeters)))
        {
            var mesh = new SceneryMesh();
            foreach (var m in stretch)
            {
                Vector3 P(float along, float across) => RaceTrack.Offset(track.Main.PoseAt(m + along), across).position + Vector3.up * 0.045f;
                mesh.Quad(P(-0.07f, -half), P(0.07f, -half), P(0.07f, half), P(-0.07f, half), Joint);
            }
            Add(mesh, "joints", parent, solid);
        }
    }

    /// A short underpass with a hoop of light every few meters.
    void AddTunnel(Transform parent, Material solid, Material glow)
    {
        SceneryMesh shell = new(), lights = new();
        Vector2[] inner = { new(-2.9f, -Deep), new(-2.9f, 4f), new(-1.9f, 5.9f), new(1.9f, 5.9f), new(2.9f, 4f), new(2.9f, -Deep) };
        Vector2[] outer = { new(-3.5f, -Deep), new(-3.5f, 4.4f), new(-2.2f, 6.7f), new(2.2f, 6.7f), new(3.5f, 4.4f), new(3.5f, -Deep) };
        const float step = 2f;
        Vector3 P(float meters, Vector2 p) { var pose = Upright(track, meters); return pose.position + pose.rotation * new Vector3(p.x, p.y, 0f); }
        for (var m = TunnelStart; m < TunnelEnd; m += step)
            for (var i = 0; i + 1 < inner.Length; i++)
            {
                shell.Quad(P(m, inner[i]), P(m + step, inner[i]), P(m + step, inner[i + 1]), P(m, inner[i + 1]), i % 2 == 0 ? Wall : WallDark);
                shell.Quad(P(m, outer[i + 1]), P(m + step, outer[i + 1]), P(m + step, outer[i]), P(m, outer[i]), WallDark);
            }
        for (var i = 0; i + 1 < inner.Length; i++)
        {
            shell.Quad(P(TunnelStart, inner[i]), P(TunnelStart, inner[i + 1]), P(TunnelStart, outer[i + 1]), P(TunnelStart, outer[i]), Portal);
            shell.Quad(P(TunnelEnd, outer[i]), P(TunnelEnd, outer[i + 1]), P(TunnelEnd, inner[i + 1]), P(TunnelEnd, inner[i]), Portal);
        }
        // Six meters apart, so even a fast descent passes fewer than three a second.
        for (var m = TunnelStart + 2f; m < TunnelEnd; m += 6f)
        {
            var pose = Upright(track, m);
            Vector3[] hoop = { new(-2.84f, 0.2f), new(-2.84f, 3.98f), new(-1.87f, 5.82f), new(1.87f, 5.82f), new(2.84f, 3.98f), new(2.84f, 0.2f) };
            for (var i = 0; i + 1 < hoop.Length; i++) lights.Bar(pose, hoop[i], hoop[i + 1], 0.09f, (int)(m / 6f) % 2 == 0 ? Cyan : Violet);
        }
        Add(shell, "tunnel", parent, solid);
        Add(lights, "tunnel lights", parent, glow);
    }

    /// Two peaks of neon where the steep part of the climb ends.
    void AddArch(Transform parent, Material solid, Material glow)
    {
        SceneryMesh frame = new(), neon = new();
        var pose = Upright(track, ArchAt);
        foreach (var side in new[] { -1f, 1f })
            frame.Box(pose, new Vector3(side * 2.7f, (Overhead - Deep) / 2f, 0f), new Vector3(0.5f, Overhead + Deep, 0.5f), Portal);
        foreach (var (z, lift, color) in new[] { (-0.3f, 0f, Pink), (-0.3f, 0.55f, Cyan), (0.3f, 0f, Pink) })
        {
            Vector3[] peaks = { new(-2.7f, 0.6f, z), new(-2.7f, Overhead + lift, z), new(-1.35f, Overhead + 1.7f + lift, z), new(0f, Overhead + 0.5f + lift, z),
                new(1.35f, Overhead + 1.7f + lift, z), new(2.7f, Overhead + lift, z), new(2.7f, 0.6f, z) };
            for (var i = 0; i + 1 < peaks.Length; i++)
                if (lift == 0f || i is > 0 and < 5) neon.Bar(pose, peaks[i], peaks[i + 1], 0.16f, color);
        }
        Add(frame, "climb arch", parent, solid);
        Add(neon, "climb arch lights", parent, glow);
    }

    /// Trees that meet over the road, with a string of lanterns under them.
    void AddCanopy(Transform parent, Material solid, Material glow)
    {
        SceneryMesh trees = new(), lanterns = new();
        var n = 0;
        for (var m = CanopyStart; m <= CanopyEnd; m += 6f, n++)
        {
            var pose = Upright(track, m);
            var side = n % 2 == 0 ? -1f : 1f;
            var turn = n * 1.7f;
            trees.Box(pose, new Vector3(side * 3.6f, (6.4f - Deep) / 2f, 0f), new Vector3(0.42f, 6.4f + Deep, 0.42f), Trunk);
            trees.Bar(pose, new Vector3(side * 3.6f, 5.2f, 0f), new Vector3(side * 1.2f, 7.1f, 0f), 0.26f, Trunk);
            trees.Clump(pose, new Vector3(side * 3.7f, 7.4f, 0f), 2.4f, turn, LeafDark);
            trees.Clump(pose, new Vector3(side * 1.2f, 7.6f, 1.4f), 2.1f, turn + 1f, Leaf);
            trees.Clump(pose, new Vector3(-side * 1.1f, 7.9f, -1.2f), 1.9f, turn + 2f, LeafDark);
            for (var x = -2; x <= 2; x++)
                lanterns.Box(pose, new Vector3(x * 0.8f, 5.75f + 0.09f * x * x, 0f), new Vector3(0.13f, 0.17f, 0.13f), Warm);
        }
        Add(trees, "canopy", parent, solid);
        Add(lanterns, "lanterns", parent, glow);
    }

    /// Dogs behind boards on the way to the finish line, only there while the rider is close enough to see them.
    void AddCrowd(Material solid, Material glow)
    {
        SceneryMesh stand = new(), strip = new();
        var dogs = new[] { "corgi", "husky", "pug", "dalmatian", "shiba", "bulldog" };
        for (var i = 0; i < dogs.Length; i++)
        {
            var side = i % 2 == 0 ? -1f : 1f;
            var pose = RaceTrack.Offset(Upright(track, CrowdStart + i * 3.6f), side * (track.WidthMeters / 2f + 1.9f));
            stand.Box(pose, new Vector3(0f, -Deep / 2f, 0f), new Vector3(1.8f, Deep, 3.8f), Portal);
            stand.Box(pose, new Vector3(-side * 0.85f, 0.55f, 0f), new Vector3(0.1f, 1.1f, 3.8f), Board);
            stand.Box(pose, new Vector3(0f, 0.55f, -1.85f), new Vector3(1.8f, 1.1f, 0.1f), Board);
            strip.Box(pose, new Vector3(-side * 0.91f, 0.96f, 0f), new Vector3(0.05f, 0.1f, 3.8f), i % 4 < 2 ? Cyan : Pink);
            AddFan(dogs[i], new Pose(pose.position + pose.rotation * new Vector3(side * 0.2f, -0.25f, -0.9f), pose.rotation * Quaternion.Euler(0f, -side * 125f, 0f)), i);
        }
        Add(stand, "stand", crowd.transform, solid);
        Add(strip, "stand lights", crowd.transform, glow);
    }

    void AddFan(string dog, Pose at, int i)
    {
        var model = Resources.Load<GameObject>("Riders/dog-" + dog);
        if (!model) return;
        var fan = Instantiate(model, crowd.transform, false);
        fan.name = "fan " + dog;
        foreach (var legs in fan.GetComponentsInChildren<Renderer>())
            if (legs.name.StartsWith("Foot") || legs.name.StartsWith("Shin") || legs.name.StartsWith("Haunch")) legs.enabled = false; // behind the boards
        foreach (var pedaling in fan.GetComponentsInChildren<Animation>()) pedaling.enabled = false;
        var coat = Paint(0f);
        RaceLook.Apply(fan, coat, coat);
        // Model files face different ways, so turn the Dog by where its paws are.
        Vector3 Spot(string part) => fan.GetComponentsInChildren<Transform>().First(t => t.name == part).position;
        var facing = Vector3.ProjectOnPlane(Spot("paw_left") + Spot("paw_right") - 2f * Spot("seat_anchor"), Vector3.up);
        fan.transform.SetPositionAndRotation(at.position, at.rotation * Quaternion.Inverse(Quaternion.LookRotation(facing)) * fan.transform.rotation);
        fan.transform.localScale *= 1.25f;
        fans.Add(new Fan { body = fan.transform, rest = fan.transform.localPosition, phase = i * 1.3f });
    }

    /// `meters` is where the Dog is.
    public void Step(float meters, bool reducedMotion)
    {
        posts.SetActive(!reducedMotion);
        trees.SetActive(!reducedMotion);
        var lead = Mathf.Repeat(CrowdStart + 9f - meters, track.Main.Length);
        crowd.SetActive(lead < CrowdSight || lead > track.Main.Length - 25f);
        if (!crowd.activeSelf) return;
        foreach (var fan in fans)
            fan.body.localPosition = fan.rest + Vector3.up * (reducedMotion ? 0f : 0.18f * Mathf.Abs(Mathf.Sin(Time.time * 5f + fan.phase)));
    }

    void OnDestroy()
    {
        foreach (var mesh in meshes) Remove(mesh);
        foreach (var paint in materials) Remove(paint);
    }

    static void Remove(Object made) { if (Application.isPlaying) Destroy(made); else DestroyImmediate(made); }
}
