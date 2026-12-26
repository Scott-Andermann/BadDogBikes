using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using Object = UnityEngine.Object;

/// Things close to a Route's road, so that slow riding still looks like moving, and landmarks to look forward to each lap.
/// assets/scenery/<route id>.json picks a theme and places the landmarks. It only decorates; the road and its Speed Traps
/// are in the track model.
public class RouteScenery : MonoBehaviour
{
    /// How deep things reach below the road, to meet the ground beside it.
    public const float Deep = 4.5f;
    /// Nothing over the road comes lower than this: the camera rides at up to 5 m.
    public const float Overhead = 5.6f;
    public const float ChunkMeters = 60f;
    /// Scenery beside the road keeps this far back from a Speed Trap, so its signs are in plain view while the rider slows.
    public const float TrapSight = 32f;
    const float CrowdSight = 90f;
    /// A Route longer than this builds its roadside around the rider. All of it at once would be too much for a phone.
    public const float LongMeters = 4000f;
    /// Moving farther than this between two frames is a jump, not riding.
    const float Jump = 30f;

    static readonly Color32 Joint = Hex(0x463F68);
    public static Color32 Hex(int rgb) => new Color32((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb, 255);

    [Serializable] public class Landmark { public string type; public float atMeters, fromMeters, toMeters; }
    [Serializable] public class Settings { public string theme, sea; public Landmark[] landmarks; }

    class Fan { public Transform body; public Vector3 rest; public float phase; }
    class Crowd { public GameObject group; public float centre, reach; public readonly List<Fan> fans = new(); }

    public RaceTrack Track { get; private set; }
    public Landmark[] Landmarks { get; private set; }
    /// Where each Speed Trap's corner is, in meters along the lap.
    public float[] Traps { get; private set; }
    /// Which side of the road the sea is on: -1 left, 1 right, 0 where there is none.
    public int Sea { get; private set; }
    public Material Solid { get; private set; }
    public Material Glow { get; private set; }
    public Transform LandmarkGroup { get; private set; }
    /// Whether the roadside is built around the rider.
    public bool Long { get; private set; }
    /// The places along the lap where something stands beside the road.
    public float[] Joints { get; private set; }

    /// Groups that Reduce Motion hides.
    readonly List<GameObject> moving = new();
    readonly List<Crowd> crowds = new();
    readonly List<Material> materials = new();
    readonly HashSet<Mesh> meshes = new();

    SceneryTheme theme;
    SceneryStretches stretches; // these four are for a long Route only
    Transform jointGroup;
    readonly Dictionary<int, List<GameObject>> built = new();
    List<GameObject> building; // what the stretch being built is made of
    Vector2? rider; // where the rider was in the last frame

    /// A settings file, or null when there is none or it can't be read.
    public static Settings Read(string json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        Settings settings;
        try { settings = JsonUtility.FromJson<Settings>(json); }
        catch (ArgumentException) { return null; }
        if (settings == null) return null;
        settings.landmarks ??= new Landmark[0];
        foreach (var mark in settings.landmarks)
            if (mark.atMeters > 0f) mark.fromMeters = mark.toMeters = mark.atMeters;
            else if (mark.toMeters < mark.fromMeters) mark.toMeters = mark.fromMeters;
        return settings;
    }

    /// Null when the Route has no settings, they name a theme there isn't, or their `sea` doesn't suit it. Tests can pass their own `theme` instead.
    public static RouteScenery Build(RaceTrack track, string settingsJson, string layoutJson, Transform parent, float spacing, SceneryTheme theme = null, bool addJoints = true)
    {
        if (settingsJson == null) return null;
        var settings = Read(settingsJson);
        theme ??= SceneryTheme.Named(settings?.theme);
        var sea = settings?.sea switch { "left" => -1, "right" => 1, _ => 0 };
        if (theme == null || (theme.NeedsSea && sea == 0))
        {
            Debug.LogWarning($"Route scenery: unreadable settings, unknown theme '{settings?.theme}' or unknown sea side '{settings?.sea}'.");
            return null;
        }
        var scenery = new GameObject("Route scenery").AddComponent<RouteScenery>();
        scenery.transform.SetParent(parent, false);
        scenery.Track = track;
        scenery.Sea = sea;
        scenery.Traps = layoutJson != null ? TrapBanner.CornerMeters(layoutJson) : new float[0];
        scenery.Landmarks = settings.landmarks.Where(mark =>
        {
            var fits = theme.Knows(mark.type) && mark.fromMeters >= 0f && mark.toMeters <= track.Main.Length;
            if (!fits) Debug.LogWarning($"Route scenery: left out '{mark.type}' at {mark.fromMeters} m.");
            return fits;
        }).ToArray();
        scenery.Solid = scenery.Paint(0f);
        scenery.Glow = scenery.Paint(2f);
        scenery.LandmarkGroup = scenery.Group("landmarks").transform;
        scenery.theme = theme;
        scenery.Joints = spacing > 0f ? JointMeters(track, spacing) : new float[0];
        scenery.Long = spacing > 0f && track.Main.Length > LongMeters && theme.ByStretch;
        theme.Dress(scenery, scenery.Long ? 0f : spacing);
        if (addJoints) scenery.jointGroup = scenery.Group("joints").transform;
        if (scenery.Long) scenery.stretches = new SceneryStretches(track, scenery.Joints);
        else if (addJoints)
            foreach (var stretch in scenery.Joints.GroupBy(m => (int)(m / ChunkMeters))) scenery.AddJoints(stretch);
        return scenery;
    }

    /// Builds what the rider is coming up to and drops what they have left behind.
    void Follow(float meters)
    {
        if (!float.IsFinite(meters)) return;
        var here = SceneryStretches.Flat(Track.Main.PoseAt(meters).position);
        // One stretch a frame keeps riding smooth. After a jump everything in view is missing, so it can't wait.
        var jumped = rider == null || Vector2.Distance(rider.Value, here) > Jump;
        rider = here;
        Stretch? nearest = null;
        var least = SceneryStretches.Build;
        foreach (var stretch in stretches.All)
        {
            var away = stretches.Away(stretch, here);
            if (built.ContainsKey(stretch.Index))
            {
                if (away > SceneryStretches.Drop) DropStretch(stretch.Index);
            }
            else if (jumped && away <= SceneryStretches.Build) BuildStretch(stretch);
            else if (away <= least) (nearest, least) = (stretch, away);
        }
        if (nearest is { } next) BuildStretch(next);
    }

    void BuildStretch(Stretch stretch)
    {
        built[stretch.Index] = building = new List<GameObject>();
        theme.DressStretch(this, stretch);
        if (jointGroup) AddJoints(Joints[stretch.FirstJoint..stretch.EndJoint]);
        building = null;
    }

    void DropStretch(int index)
    {
        foreach (var part in built[index])
        {
            // Destroying an object leaves its mesh in memory, and a ride can last for hours.
            var mesh = part.GetComponent<MeshFilter>().sharedMesh;
            meshes.Remove(mesh);
            Remove(mesh);
            Remove(part);
        }
        built.Remove(index);
    }

    /// Evenly spaced places along the lap, as near to `spacing` apart as a whole number of them allows.
    public static float[] JointMeters(RaceTrack track, float spacing)
    {
        var count = Mathf.RoundToInt(track.Main.Length / spacing);
        return Enumerable.Range(0, count).Select(i => i * track.Main.Length / count).ToArray();
    }

    /// The road's pose at `meters`, standing upright on a slope.
    public static Pose Upright(RaceTrack track, float meters)
    {
        var pose = track.Main.PoseAt(meters);
        return new Pose(pose.position, Quaternion.LookRotation(Vector3.ProjectOnPlane(pose.rotation * Vector3.forward, Vector3.up), Vector3.up));
    }

    /// Whether `at` is within `clear` meters of the road near `meters`, as happens inside a tight turn.
    public static bool OnRoad(RaceTrack track, Vector3 at, float meters, float clear)
    {
        for (var near = -14f; near <= 14f; near += 0.25f)
        {
            var away = track.Main.PoseAt(meters + near).position - at;
            away.y = 0f;
            if (away.magnitude < clear) return true;
        }
        return false;
    }

    public GameObject Group(string name, bool hiddenByReducedMotion = false, Transform parent = null)
    {
        var group = new GameObject(name);
        group.transform.SetParent(parent ? parent : transform, false);
        if (hiddenByReducedMotion) moving.Add(group);
        return group;
    }

    public void Add(SceneryMesh shape, string name, Transform parent, Material material)
    {
        var made = shape.Build(name, parent, material);
        meshes.Add(made.GetComponent<MeshFilter>().sharedMesh);
        building?.Add(made);
    }

    /// Takes on an object a theme made itself, so its mesh is freed with the scenery. Null is ignored.
    public void Keep(GameObject made)
    {
        if (!made) return;
        meshes.Add(made.GetComponent<MeshFilter>().sharedMesh);
        building?.Add(made);
    }

    /// Takes on a material a theme made itself, freed with the scenery.
    public Material Keep(Material paint)
    {
        materials.Add(paint);
        return paint;
    }

    /// A vertex-colored material of its own, freed with the scenery.
    public Material Paint(float emission)
    {
        var paint = RaceLook.Make(emission, outline: 0f);
        paint.SetColor("_RimColor", Color.black);
        paint.SetShaderPassEnabled("SRPDefaultUnlit", false);
        materials.Add(paint);
        return paint;
    }

    void AddJoints(IEnumerable<float> places)
    {
        var half = Track.WidthMeters / 2f - 0.42f; // inside the painted edge lines
        var mesh = new SceneryMesh();
        foreach (var m in places)
        {
            Vector3 P(float along, float across) => RaceTrack.Offset(Track.Main.PoseAt(m + along), across).position + Vector3.up * 0.045f;
            mesh.Quad(P(-0.07f, -half), P(0.07f, -half), P(0.07f, half), P(-0.07f, half), Joint);
        }
        Add(mesh, "joints", jointGroup, Solid);
    }

    /// Dogs behind boards along `mark`, only there while the rider is close enough to see them.
    /// The rider models are about 13,000 triangles each, so only a small crowd can afford them; `simple` builds blocky Dogs instead.
    public void AddCrowd(Landmark mark, bool bothSides, bool simple, Color32 floor, Color32 board, Color32 first, Color32 second)
    {
        var crowd = new Crowd
        {
            group = Group("crowd", parent: LandmarkGroup),
            centre = (mark.fromMeters + mark.toMeters) / 2f,
            reach = Mathf.Max(0f, (mark.toMeters - mark.fromMeters) / 2f - 9f),
        };
        crowds.Add(crowd);
        SceneryMesh stand = new(), strip = new();
        var dogs = new[] { "corgi", "husky", "pug", "dalmatian", "shiba", "bulldog" };
        var sections = Mathf.FloorToInt((mark.toMeters - mark.fromMeters) / 3.6f + 0.01f) + 1;
        for (var i = 0; i < sections; i++)
            foreach (var side in bothSides ? new[] { -1f, 1f } : new[] { i % 2 == 0 ? -1f : 1f })
            {
                var meters = mark.fromMeters + i * 3.6f;
                var pose = RaceTrack.Offset(Upright(Track, meters), side * (Track.WidthMeters / 2f + 1.9f));
                if (OnRoad(Track, pose.position, meters, Track.WidthMeters / 2f + 0.8f)) continue;
                stand.Box(pose, new Vector3(0f, -Deep / 2f, 0f), new Vector3(1.8f, Deep, 3.8f), floor);
                stand.Box(pose, new Vector3(-side * 0.85f, 0.55f, 0f), new Vector3(0.1f, 1.1f, 3.8f), board);
                stand.Box(pose, new Vector3(0f, 0.55f, -1.85f), new Vector3(1.8f, 1.1f, 0.1f), board);
                strip.Box(pose, new Vector3(-side * 0.91f, 0.96f, 0f), new Vector3(0.05f, 0.1f, 3.8f), i % 4 < 2 ? first : second);
                if (simple)
                    foreach (var z in new[] { -0.9f, 0.9f })
                        AddSimpleFan(crowd, pose.position + pose.rotation * new Vector3(side * 0.2f, 0f, z), pose.rotation * Quaternion.Euler(0f, -side * 90f, 0f), crowd.fans.Count);
                else
                    AddFan(crowd, dogs[i % dogs.Length],
                        new Pose(pose.position + pose.rotation * new Vector3(side * 0.2f, -0.25f, -0.9f), pose.rotation * Quaternion.Euler(0f, -side * 125f, 0f)), i);
            }
        Add(stand, "stand", crowd.group.transform, Solid);
        Add(strip, "stand lights", crowd.group.transform, Glow);
    }

    static readonly Color32[] Coats = { Hex(0xE89B4B), Hex(0xC9C6DA), Hex(0xD8B48A), Hex(0x8A5A44), Hex(0xF5F0FA), Hex(0x4A4466) };

    /// A sitting Dog made of a few blocks, facing `facing`.
    void AddSimpleFan(Crowd crowd, Vector3 at, Quaternion facing, int i)
    {
        var shape = new SceneryMesh();
        var here = new Pose(Vector3.zero, Quaternion.identity);
        var coat = Coats[i % Coats.Length];
        shape.Box(here, new Vector3(0f, 0.75f, 0f), new Vector3(0.6f, 0.8f, 0.45f), coat);
        shape.Box(here, new Vector3(0f, 1.42f, 0.05f), new Vector3(0.55f, 0.5f, 0.5f), coat);
        shape.Box(here, new Vector3(0f, 1.33f, 0.38f), new Vector3(0.26f, 0.2f, 0.22f), Coats[4]);
        foreach (var x in new[] { -0.18f, 0.18f })
        {
            shape.Cone(here, new Vector3(x, 1.65f, 0f), 0.13f, 0.28f, i, coat);
            shape.Box(here, new Vector3(x * 0.7f, 1.5f, 0.31f), new Vector3(0.07f, 0.07f, 0.03f), Joint);
        }
        var holder = new GameObject("fan simple");
        holder.transform.SetParent(crowd.group.transform, false);
        holder.transform.SetPositionAndRotation(at, facing);
        Add(shape, "fan mesh", holder.transform, Solid);
        crowd.fans.Add(new Fan { body = holder.transform, rest = holder.transform.localPosition, phase = i * 1.3f });
    }

    void AddFan(Crowd crowd, string dog, Pose at, int i)
    {
        var model = Resources.Load<GameObject>("Riders/dog-" + dog);
        if (!model) return;
        var fan = Instantiate(model, crowd.group.transform, false);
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
        crowd.fans.Add(new Fan { body = fan.transform, rest = fan.transform.localPosition, phase = i * 1.3f });
    }

    /// `meters` is where the Dog is.
    public void Step(float meters, bool reducedMotion)
    {
        if (Long) Follow(meters);
        if (float.IsFinite(meters)) theme.Step(this, meters, reducedMotion);
        foreach (var group in moving) group.SetActive(!reducedMotion);
        foreach (var crowd in crowds)
        {
            var lead = Mathf.Repeat(crowd.centre - meters, Track.Main.Length);
            crowd.group.SetActive(lead < CrowdSight + crowd.reach || lead > Track.Main.Length - 25f - crowd.reach);
            if (!crowd.group.activeSelf) continue;
            foreach (var fan in crowd.fans)
                fan.body.localPosition = fan.rest + Vector3.up * (reducedMotion ? 0f : 0.18f * Mathf.Abs(Mathf.Sin(Time.time * 5f + fan.phase)));
        }
    }

    void OnDestroy()
    {
        foreach (var mesh in meshes) Remove(mesh);
        foreach (var paint in materials) Remove(paint);
    }

    static void Remove(Object made) { if (Application.isPlaying) Destroy(made); else DestroyImmediate(made); }
}
