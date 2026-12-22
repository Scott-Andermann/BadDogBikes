using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Hothouse: a volcano jungle at midnight, with ferns and glowing mushrooms beside the road, fireflies and rising embers,
/// and lava falls, a rope bridge, a tunnel of vines and a gate with two stone Dogs to look out for. No words anywhere.
public class HothouseTheme : SceneryTheme
{
    static readonly Color32 Leaf = Hex(0x2C9A62), LeafDark = Hex(0x1C7248), LeafLight = Hex(0x48BC78),
        Stalk = Hex(0x1D4A34), Bud = Hex(0x4FF0B4), Stem = Hex(0xBFE6D6), Gill = Hex(0xE6FFF2),
        Pink = Hex(0xE048C0), Cyan = Hex(0x22C4DC), Amber = Hex(0xF09A2C), Spot = Hex(0xFFF2D8),
        Basalt = Hex(0x4C3A50), BasaltDark = Hex(0x322638), BasaltLight = Hex(0x6A5064),
        Lava = Hex(0xFF5A1E), LavaHot = Hex(0xFFA62C), LavaWhite = Hex(0xFFE070),
        Timber = Hex(0x8A5636), TimberDark = Hex(0x5C3628), Plank = Hex(0xB0763E), Rope = Hex(0xD9B26A),
        RopeDark = Hex(0xA8844E), Vine = Hex(0x4A5A30), VineDark = Hex(0x35401F),
        Stone = Hex(0x8FA8A0), StoneDark = Hex(0x647C7A), StoneLight = Hex(0xB4CCBE), Moss = Hex(0x3E8A58),
        Firefly = Hex(0xD6FF6A), Ember = Hex(0xFF7A2A);

    /// Where the jungle floor lies beside the road, about, below the road itself.
    const float Ground = -0.65f;

    /// Seconds since the last frame, which moves the lava, and the time that moves what drifts. Tests give their own.
    public Func<float> Delta = () => Time.deltaTime;
    public Func<float> Clock = () => Time.time;

    class Fall { public Transform blob; public Vector3[] path; public float along, length, speed; }

    Transform posts, plants, mushrooms;
    RoadsideRoom room;
    Material soft; // a gentler glow than the lights'
    readonly List<SceneryDrift> drifting = new();
    readonly List<Fall> flowing = new();

    public override bool Knows(string type) => type is "lava-falls" or "rope-bridge" or "vine-tunnel" or "dog-gate";

    public override bool ByStretch => true;

    public override void Dress(RouteScenery s, float spacing)
    {
        room = new RoadsideRoom(s.Track);
        soft = s.Paint(1.2f);
        posts = s.Group("posts", hiddenByReducedMotion: true).transform;
        plants = s.Group("plants", hiddenByReducedMotion: true).transform;
        mushrooms = s.Group("mushrooms", hiddenByReducedMotion: true).transform;
        InStretches(s, spacing, AddRoadside);
        flowing.Clear();
        foreach (var mark in s.Landmarks)
            switch (mark.type)
            {
                case "lava-falls": AddLavaFalls(s, mark.fromMeters); break;
                case "rope-bridge": AddRopeBridge(s, mark.fromMeters); break;
                case "vine-tunnel": AddVineTunnel(s, mark); break;
                case "dog-gate": AddDogGate(s, mark.fromMeters); break;
            }
        AddDrifting(s);
    }

    public override void DressStretch(RouteScenery s, Stretch stretch) =>
        AddRoadside(s, s.Joints, stretch.FirstJoint, stretch.EndJoint, stretch.Index);

    public override void Step(RouteScenery scenery, float meters, bool reducedMotion)
    {
        if (reducedMotion) return; // the drifting things are hidden and the lava stays where it is
        foreach (var drift in drifting) drift.Step(meters);
        var delta = Delta();
        foreach (var fall in flowing)
        {
            fall.along = Mathf.Repeat(fall.along + fall.speed * delta, fall.length);
            Place(fall);
        }
    }

    // ------------------------------------------------------------ the roadside

    void AddRoadside(RouteScenery s, float[] joints, int first, int end, int stretch)
    {
        SceneryMesh stalks = new(), buds = new(), leaves = new(), stems = new(), caps = new();
        foreach (var (pose, _, _) in RoadsideRoom.Edges(s.Track, joints[first..end], 0.25f))
        {
            // Three faces to a stalk and three to its bud: there are thousands.
            Vector3 Corner(int i, float r, float y) => pose.position + pose.rotation *
                new Vector3(Mathf.Cos(i * 2.094f + 0.52f) * r, y, Mathf.Sin(i * 2.094f + 0.52f) * r);
            var tip = pose.position + Vector3.up * 0.54f;
            for (var i = 0; i < 3; i++)
            {
                stalks.Quad(Corner(i, 0.06f, -1.5f), Corner(i, 0.05f, 0.34f), Corner(i + 1, 0.05f, 0.34f), Corner(i + 1, 0.06f, -1.5f), Stalk);
                buds.Triangle(Corner(i, 0.085f, 0.36f), tip, Corner(i + 1, 0.085f, 0.36f), Bud);
            }
        }
        var random = new System.Random(2026 + stretch); // the same jungle every ride
        foreach (var place in room.Beside(joints, first, end, s.Landmarks, s.Traps, random, new Vector2(0.9f, 1.4f), new Vector2(0.4f, 2.6f)))
        {
            var choice = random.Next(20);
            if (choice < 9) AddMushrooms(stems, caps, place.pose, place.radius, random);
            else if (choice < 17) AddFern(leaves, place.pose, place.radius, random);
        }
        s.Add(stalks, "posts", posts, s.Solid);
        s.Add(buds, "buds", posts, s.Glow);
        s.Add(leaves, "ferns", plants, s.Solid);
        s.Add(stems, "stems", mushrooms, s.Solid);
        s.Add(caps, "mushrooms", mushrooms, soft);
    }

    /// A blade of a plant, seen from both sides.
    static void Blade(SceneryMesh mesh, Vector3 a, Vector3 b, Vector3 c, Color32 color)
    {
        mesh.Triangle(a, b, c, color);
        mesh.Triangle(c, b, a, color);
    }

    static void AddFern(SceneryMesh mesh, Pose at, float radius, System.Random random)
    {
        Vector3 P(Vector3 p) => at.position + at.rotation * p;
        var height = radius * Between(random, 0.9f, 2f);
        var root = new Vector3(0f, Ground, 0f);
        mesh.Prism(at, new Vector3(0f, -RouteScenery.Deep, 0f), new Vector3(0f, Ground + height * 0.3f, 0f), 0.12f, 0.07f, 3, 0f, Stalk, Stalk);
        var turn = Between(random, 0f, 6.28f);
        for (var i = 0; i < 6; i++)
        {
            var a = turn + i * 1.047f;
            var way = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a));
            var side = new Vector3(-way.z, 0f, way.x) * radius * 0.24f;
            var middle = root + way * radius * 0.5f + Vector3.up * height * Between(random, 0.8f, 1.05f);
            var tip = root + way * radius * 0.98f + Vector3.up * height * Between(random, 0.35f, 0.7f);
            var color = i % 3 == 0 ? Leaf : i % 3 == 1 ? LeafDark : LeafLight;
            Blade(mesh, P(root + Vector3.up * height * 0.25f), P(middle - side), P(middle + side), color);
            Blade(mesh, P(middle - side), P(tip), P(middle + side), color);
        }
    }

    /// Two or three mushrooms together, their caps glowing one color.
    static void AddMushrooms(SceneryMesh stems, SceneryMesh caps, Pose at, float radius, System.Random random)
    {
        var color = random.Next(3) switch { 0 => Pink, 1 => Cyan, _ => Amber };
        var count = random.Next(3) == 0 ? 3 : 2;
        var turn = Between(random, 0f, 6.28f);
        for (var i = 0; i < count; i++)
        {
            var out_ = i == 0 ? 0f : radius * 0.62f;
            var a = turn + i * 2.4f;
            var size = i == 0 ? Between(random, 1f, 2.3f) : Between(random, 0.4f, 0.95f);
            var wide = i == 0 ? Mathf.Min(radius * 0.92f, size * 0.7f) : size * 0.5f;
            AddMushroom(stems, caps, at, new Vector3(Mathf.Cos(a) * out_, Ground, Mathf.Sin(a) * out_), size, wide, a, color);
        }
    }

    static void AddMushroom(SceneryMesh stems, SceneryMesh caps, Pose at, Vector3 foot, float height, float wide, float turn, Color32 color)
    {
        Vector3 P(int i, float r, float y) => at.position + at.rotation *
            (foot + new Vector3(Mathf.Cos(turn + i * 1.047f) * r, y, Mathf.Sin(turn + i * 1.047f) * r));
        var top = at.position + at.rotation * (foot + Vector3.up * (height + wide * 0.75f));
        var under = at.position + at.rotation * (foot + Vector3.up * (height + wide * 0.08f));
        var thick = 0.06f + wide * 0.16f;
        for (var i = 0; i < 4; i++)
        {
            // A square stem, reaching down into the ground.
            Vector3 Q(int k, float r, float y) => at.position + at.rotation *
                (foot + new Vector3(Mathf.Cos(turn + k * 1.571f) * r, y, Mathf.Sin(turn + k * 1.571f) * r));
            stems.Quad(Q(i, thick * 1.3f, -RouteScenery.Deep - Ground), Q(i, thick, height + wide * 0.1f), Q(i + 1, thick, height + wide * 0.1f),
                Q(i + 1, thick * 1.3f, -RouteScenery.Deep - Ground), Stem);
        }
        for (var i = 0; i < 6; i++)
        {
            Vector3 a = P(i, wide, height), b = P(i + 1, wide, height), c = P(i, wide * 0.68f, height + wide * 0.5f), d = P(i + 1, wide * 0.68f, height + wide * 0.5f);
            caps.Quad(a, c, d, b, color);
            caps.Triangle(c, top, d, color);
            if (height > 1f) caps.Triangle(under, a, b, Gill); // a low cap's underside is never seen
            if (i % 2 == 0 && wide > 0.4f)
            {
                var middle = Vector3.Lerp(Vector3.Lerp(c, d, 0.5f), top, 0.35f);
                var lift = (middle - under).normalized * 0.03f;
                caps.Triangle(Vector3.Lerp(middle, c, 0.28f) + lift, Vector3.Lerp(middle, top, 0.3f) + lift, Vector3.Lerp(middle, d, 0.28f) + lift, Spot);
            }
        }
    }

    // ------------------------------------------------------------ drifting things

    void AddDrifting(RouteScenery s)
    {
        drifting.Clear();
        var flies = s.Group("fireflies", hiddenByReducedMotion: true).transform;
        var embers = s.Group("embers", hiddenByReducedMotion: true).transform;
        Action<SceneryMesh, System.Random> Specks(int count, float spread, float size, Color32 color) => (mesh, random) =>
        {
            for (var i = 0; i < count; i++)
            {
                var p = new Vector3(Between(random, -spread, spread), Between(random, -spread, spread), Between(random, -spread, spread));
                mesh.Box(new Pose(p, Quaternion.Euler(45f, 45f, 0f)), Vector3.zero, Vector3.one * size * Between(random, 0.7f, 1.3f), color);
            }
        };
        drifting.Add(new SceneryDrift(s, room, new SceneryDrift.Kind
        {
            name = "firefly", count = 14, radius = 0.8f, beyond = new Vector2(0.2f, 3f), height = new Vector2(0.5f, 2.4f),
            speed = -0.6f, hop = 0.35f, clock = Clock, shape = Specks(5, 0.55f, 0.075f, Firefly),
        }, flies, s.Glow));
        drifting.Add(new SceneryDrift(s, room, new SceneryDrift.Kind
        {
            name = "ember", count = 12, radius = 0.6f, beyond = new Vector2(0.4f, 4f), height = new Vector2(-0.3f, 0.3f),
            speed = -0.5f, rise = 0.9f, climb = 4f, clock = Clock, shape = Specks(7, 0.45f, 0.1f, Ember),
        }, embers, s.Glow));
    }

    // ------------------------------------------------------------ lava falls

    /// Which side of the road at `meters` is uphill: the side whose next lap over is the higher. -1 left, 1 right.
    static float Uphill(RaceTrack track, float meters)
    {
        var road = RouteScenery.Upright(track, meters);
        float Height(float side)
        {
            var at = SceneryStretches.Flat(RaceTrack.Offset(road, side * 90f).position);
            var nearest = (away: float.MaxValue, height: 0f);
            for (var m = 0f; m < track.Main.Length; m += 6f)
            {
                if (Mathf.Abs(m - meters) < 300f) continue; // this same part of the road
                var p = track.Main.PoseAt(m).position;
                var away = (SceneryStretches.Flat(p) - at).sqrMagnitude;
                if (away < nearest.away) nearest = (away, p.y);
            }
            return nearest.height;
        }
        return Height(1f) > Height(-1f) ? 1f : -1f;
    }

    /// A face of black rock on the uphill side, with lava pouring over its lip into a pool.
    void AddLavaFalls(RouteScenery s, float meters)
    {
        SceneryMesh rock = new(), lava = new(), green = new();
        var side = Uphill(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        var road = RouteScenery.Upright(s.Track, meters);
        var place = RaceTrack.Offset(road, side * (half + 5.8f)).position;
        // Half turned to the rider coming up, so the fall shows from well before.
        var back = -(road.rotation * Vector3.forward);
        var inward = road.rotation * (Vector3.right * -side);
        var face = new Pose(place, Quaternion.LookRotation((back + inward).normalized));
        const float tall = 12.5f;
        var rough = new System.Random(3050);
        // Columns of basalt, lower toward the ends, with a notch in the middle where the lava comes over.
        for (var i = -4; i <= 4; i++)
        {
            var x = i * 1.25f;
            var height = tall - Mathf.Abs(i) * 1.25f + Between(rough, -0.7f, 0.9f) - (i == 0 ? 0.9f : 0f);
            var z = -0.7f - Between(rough, 0f, 0.5f) - (i == 0 ? 0.4f : 0f);
            rock.Prism(face, new Vector3(x, -RouteScenery.Deep, z), new Vector3(x, height, z - 0.3f), 1.05f, 0.82f, 6,
                Between(rough, 0f, 1f), i % 2 == 0 ? Basalt : BasaltDark, BasaltLight);
            if (i % 2 == 0)
                rock.Prism(face, new Vector3(x * 0.95f, -RouteScenery.Deep, z - 1.5f), new Vector3(x * 0.9f, height * 0.75f, z - 1.8f), 1.5f, 0.9f, 6,
                    Between(rough, 0f, 1f), BasaltDark, Basalt);
        }
        // The fall: its path down the face, from the lip to the pool.
        var path = new[] { new Vector3(0.1f, tall - 0.75f, -0.9f), new Vector3(0f, tall - 1.1f, 0.55f), new Vector3(-0.45f, 7.6f, 0.6f),
            new Vector3(0.4f, 4.7f, 0.7f), new Vector3(-0.2f, 1.8f, 0.8f), new Vector3(0.1f, Ground + 0.2f, 1.2f) };
        var widths = new[] { 1.3f, 1.2f, 0.9f, 1.3f, 1.1f, 2f };
        Vector3 P(Vector3 p) => face.position + face.rotation * p;
        var front = face.rotation * Vector3.forward;
        for (var i = 0; i + 1 < path.Length; i++)
            foreach (var (share, proud, color) in new[] { (1f, 0f, Lava), (0.55f, 0.04f, LavaHot) })
            {
                Vector3 a = path[i] + Vector3.forward * proud, b = path[i + 1] + Vector3.forward * proud;
                Vector3 wa = Vector3.right * widths[i] * share, wb = Vector3.right * widths[i + 1] * share;
                lava.Facing(P(a - wa), P(a + wa), P(b + wb), P(b - wb), front + Vector3.up, color);
            }
        // Thin runnels beside it.
        foreach (var (x, top, low) in new[] { (-2.6f, 8.4f, 3.2f), (2.45f, 7.6f, 0.4f) })
        {
            lava.Box(face, new Vector3(x, (top + low) / 2f, -0.02f), new Vector3(0.16f, top - low, 0.12f), Lava);
            lava.Box(face, new Vector3(x + 0.12f, low - 0.3f, 0.05f), new Vector3(0.3f, 0.5f, 0.12f), LavaHot);
        }
        // The pool it lands in, rimmed with rocks.
        foreach (var (radius, y, color) in new[] { (2.3f, 0.12f, Lava), (1.3f, 0.16f, LavaHot) })
        {
            var centre = new Vector3(0f, Ground + y, 1.9f);
            for (var i = 0; i < 12; i++)
            {
                Vector3 Rim(int k) => P(centre + new Vector3(Mathf.Cos(k * 0.524f) * radius * 1.3f, 0f, Mathf.Sin(k * 0.524f) * radius * 0.75f));
                lava.Facing(P(centre), Rim(i), Rim(i + 1), Vector3.up, color);
            }
        }
        for (var i = 0; i <= 8; i++)
        {
            var a = i * Mathf.PI / 8f;
            var at = new Vector3(Mathf.Cos(a) * 3.2f, 0f, 1.9f + Mathf.Sin(a) * 1.9f);
            rock.Prism(face, at + Vector3.down * RouteScenery.Deep, at + Vector3.up * Between(rough, -0.35f, 0.15f), 0.65f, 0.4f, 6, i, BasaltDark, Basalt);
        }
        foreach (var x in new[] { -5.2f, 5f, -4.2f, 4.1f })
            AddFern(green, new Pose(P(new Vector3(x, 0f, 0.6f)), face.rotation), 1.1f, rough);
        AddFern(green, new Pose(P(new Vector3(-3.8f, tall - 3.6f, -0.8f)), face.rotation), 1.3f, rough);
        s.Add(rock, "lava falls", s.LandmarkGroup, s.Solid);
        s.Add(green, "lava falls ferns", s.LandmarkGroup, s.Solid);
        s.Add(lava, "lava", s.LandmarkGroup, s.Glow);

        // Bright clots that slide down the fall.
        var world = path.Select(p => P(p + Vector3.forward * 0.12f)).ToArray();
        var length = 0f;
        for (var i = 1; i < world.Length; i++) length += Vector3.Distance(world[i - 1], world[i]);
        for (var i = 0; i < 10; i++)
        {
            var holder = s.Group("lava flow " + i, parent: s.LandmarkGroup).transform;
            var clot = new SceneryMesh();
            var tail = Between(rough, 0.5f, 0.9f);
            clot.Prism(Here, new Vector3(0f, -tail * 0.4f, 0f), Vector3.zero, 0.04f, 0.19f, 5, 0f, LavaWhite, LavaWhite);
            clot.Prism(Here, Vector3.zero, new Vector3(0f, tail, 0f), 0.19f, 0.02f, 5, 0f, LavaWhite, LavaHot);
            s.Add(clot, "lava flow", holder, s.Glow);
            // Spread evenly, and to either side of the middle.
            var fall = new Fall
            {
                blob = holder, path = world.Select(p => p + face.rotation * Vector3.right * Between(rough, -0.35f, 0.35f)).ToArray(),
                along = i * length / 10f, length = length, speed = Between(rough, 2.2f, 2.8f),
            };
            flowing.Add(fall);
            Place(fall);
        }
    }

    /// Puts a clot where it has slid to, growing from nothing at the lip and sinking into nothing in the pool.
    static void Place(Fall fall)
    {
        var left = fall.along;
        var i = 1;
        while (i < fall.path.Length - 1 && left > Vector3.Distance(fall.path[i - 1], fall.path[i]))
            left -= Vector3.Distance(fall.path[i - 1], fall.path[i++]);
        var way = fall.path[i] - fall.path[i - 1];
        fall.blob.position = fall.path[i - 1] + way.normalized * Mathf.Min(left, way.magnitude);
        fall.blob.rotation = Quaternion.FromToRotation(Vector3.down, way);
        fall.blob.localScale = Vector3.one * Mathf.Clamp01(Mathf.Min(fall.along, fall.length - fall.along) / 1.2f);
    }

    // ------------------------------------------------------------ rope bridge

    /// A rope bridge sagging across the road between two pairs of timber posts.
    static void AddRopeBridge(RouteScenery s, float meters)
    {
        SceneryMesh wood = new(), lamps = new(), green = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        var end = half + 1.7f;
        const float deep = -RouteScenery.Deep, low = 6.25f, high = 8f, wide = 1f, rail = 1.35f;
        // The deck hangs in a curve: lowest over the middle of the road.
        float Deck(float x) => low + (high - low) * (x * x) / (end * end);
        Vector3 At(float x, float y, float z) => new(x, y, z);
        foreach (var x in new[] { -end, end })
            foreach (var z in new[] { -wide, wide })
            {
                wood.Prism(pose, At(x * 1.04f, deep, z * 1.15f), At(x, high + rail + 0.5f, z), 0.3f, 0.2f, 6, 0.3f, Timber, TimberDark);
                lamps.Prism(pose, At(x, high + rail + 0.5f, z), At(x, high + rail + 0.85f, z), 0.22f, 0.12f, 5, 0f, Amber, Amber);
                // Stays down into the ground behind.
                wood.Bar(pose, At(x, high + rail, z), At(x + Mathf.Sign(x) * 3f, deep, z * 1.6f), 0.09f, Rope);
            }
        const int planks = 16;
        for (var i = 0; i < planks; i++)
        {
            float a = Mathf.Lerp(-end, end, (float)i / planks), b = Mathf.Lerp(-end, end, (i + 1f) / planks);
            var middle = (a + b) / 2f;
            var turn = Mathf.Atan2(Deck(b) - Deck(a), b - a) * Mathf.Rad2Deg;
            var tread = new Pose(pose.position + pose.rotation * At(middle, Deck(middle), 0f), pose.rotation * Quaternion.Euler(0f, 0f, turn));
            wood.Box(tread, Vector3.zero, At((b - a) * 0.82f, 0.14f, wide * 2f), i % 2 == 0 ? Plank : Timber);
            foreach (var z in new[] { -wide, wide })
            {
                wood.Bar(pose, At(a, Deck(a) - 0.04f, z), At(b, Deck(b) - 0.04f, z), 0.13f, Rope);
                wood.Bar(pose, At(a, Deck(a) + rail, z), At(b, Deck(b) + rail, z), 0.13f, Rope);
                wood.Bar(pose, At(b, Deck(b), z), At(b, Deck(b) + rail, z), 0.07f, Rope);
                wood.Bar(pose, At(a, Deck(a), z), At(b, Deck(b) + rail, z), 0.05f, RopeDark);
            }
        }
        // Creepers trailing from the outer ends.
        var random = new System.Random((int)meters);
        foreach (var side in new[] { -1f, 1f })
            for (var i = 0; i < 4; i++)
            {
                var x = side * (half + 0.7f + i * 0.3f);
                var hang = Between(random, 0.6f, 1.8f);
                if (i > 1) hang += 1.5f;
                var from = At(x, Deck(x) - 0.1f, wide * (i % 2 == 0 ? -1f : 1f));
                var to = from + Vector3.down * (Mathf.Abs(x) < half + 0.4f ? 0.2f : hang);
                green.Bar(pose, from, to, 0.05f, Vine);
                green.Cone(pose, to - Vector3.up * 0.1f, 0.14f, 0.25f, i, Leaf);
            }
        s.Add(wood, "rope bridge", s.LandmarkGroup, s.Solid);
        s.Add(green, "rope bridge creepers", s.LandmarkGroup, s.Solid);
        s.Add(lamps, "rope bridge lamps", s.LandmarkGroup, s.Glow);
    }

    // ------------------------------------------------------------ vine tunnel

    /// Vines arching over the road and leaves meeting overhead, hung with softly glowing flowers.
    void AddVineTunnel(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh wood = new(), green = new(), flowers = new();
        var half = s.Track.WidthMeters / 2f;
        float from = mark.fromMeters, to = Mathf.Max(mark.toMeters, from + 10f);
        var ribs = Mathf.Max(2, Mathf.RoundToInt((to - from) / 5f));
        var random = new System.Random((int)from);
        // Half of the vault from its foot to its crown, mirrored for the other side.
        Vector2[] arch = { new(half + 1.5f, -RouteScenery.Deep), new(half + 1.4f, 2.6f), new(half + 1.1f, 5.4f), new(half * 0.8f, 6.9f),
            new(half * 0.35f, 7.5f), new(0f, 7.8f) };
        Vector3 P(float meters, float x, float y)
        {
            var pose = RouteScenery.Upright(s.Track, meters);
            return pose.position + pose.rotation * new Vector3(x, y, 0f);
        }
        Vector2 Along(float t) // 0 the foot of the left side, 1 the right
        {
            var side = t < 0.5f ? -1f : 1f;
            var at = (t < 0.5f ? t : 1f - t) * 2f * (arch.Length - 1);
            var i = Mathf.Min((int)at, arch.Length - 2);
            var p = Vector2.Lerp(arch[i], arch[i + 1], at - i);
            return new Vector2(p.x * side, p.y);
        }
        var step = (to - from) / ribs;
        var colors = new[] { LeafLight, Leaf, LeafDark, Leaf };
        for (var r = 0; r <= ribs; r++)
        {
            var meters = from + r * step;
            foreach (var side in new[] { -1f, 1f })
                for (var i = 0; i + 1 < arch.Length; i++)
                {
                    var thick = 0.42f - i * 0.05f;
                    wood.Bar(Here, P(meters, side * arch[i].x, arch[i].y), P(meters, side * arch[i + 1].x, arch[i + 1].y),
                        thick, i % 2 == 0 ? Vine : VineDark);
                }
            if (r == ribs) break;
            // Runners from this rib to the next, twisting round the vault.
            foreach (var t in new[] { 0.24f, 0.5f, 0.76f })
            {
                var a = Along(t);
                var b = Along(Mathf.Clamp01(t + Between(random, -0.09f, 0.09f)));
                wood.Bar(Here, P(meters, a.x, a.y), P(meters + step, b.x, b.y), 0.1f, VineDark);
            }
            // Great leaves hanging across the vault, tipped every way, so it looks solid from ahead. None comes down over the road.
            for (var i = 0; i < 40; i++)
            {
                var t = (i % 20 + Between(random, 0f, 1f)) / 20f * 0.84f + 0.08f;
                var m = meters + (i < 20 ? 0.25f : 0.72f) * step + Between(random, -0.9f, 0.9f);
                var spot = Along(t);
                var round = (Along(t + 0.02f) - spot).normalized;
                var up = new Vector2(-round.y, round.x);
                if (up.y < 0f || (spot.y < 4f && up.x * spot.x < 0f)) up = -up;
                var size = Between(random, 0.8f, 1.35f);
                spot += up * Between(random, -0.15f, 0.45f);
                // A leaf reaches `size` from its middle: one that could come over the road hangs high, or else stands back.
                if (Mathf.Abs(spot.x) - size < half + 0.3f)
                    if (spot.y > 5.2f) spot.y = Mathf.Max(spot.y, 6f + size);
                    else spot.x = Mathf.Sign(spot.x) * (half + 0.3f + size);
                var turn = Between(random, -0.9f, 0.9f);
                Vector2 along = round * Mathf.Cos(turn) + up * Mathf.Sin(turn), across = new Vector2(-along.y, along.x) * 0.42f;
                var lean = Between(random, -0.7f, 0.7f) * size;
                Vector3 tip = P(m + lean, spot.x + along.x * size, spot.y + along.y * size), tail = P(m - lean, spot.x - along.x * size, spot.y - along.y * size),
                    one = P(m + lean * 0.4f, spot.x + across.x * size, spot.y + across.y * size), other = P(m - lean * 0.4f, spot.x - across.x * size, spot.y - across.y * size);
                Blade(green, tail, one, tip, colors[i % 4]);
                Blade(green, tail, tip, other, colors[(i + 1) % 4]);
            }
        }
        // Flowers: one bunch every 6 m, the sides and colors taking turns, hanging just under the leaves.
        var bunch = 0;
        for (var m = from + 1.5f; m < to - 0.5f; m += 6f, bunch++)
        {
            var color = (bunch % 3) switch { 0 => Pink, 1 => Cyan, _ => Amber };
            var side = bunch % 2 == 0 ? -1f : 1f;
            foreach (var (t, late, size) in new[] { (0.22f, 0f, 0.34f), (0.34f, 0.8f, 0.24f), (0.43f, -0.6f, 0.2f) })
            {
                var spot = Along(side < 0f ? t : 1f - t);
                spot = new Vector2(spot.x * 0.93f, spot.y - 0.35f);
                if (Mathf.Abs(spot.x) < half + 0.9f) spot.y = Mathf.Max(spot.y, 6.2f);
                var pose = RouteScenery.Upright(s.Track, m + late);
                var here = new Pose(P(m + late, spot.x, spot.y), pose.rotation * Quaternion.Euler(25f, 180f, 0f));
                wood.Bar(Here, here.position, P(m + late, spot.x, spot.y + 0.6f), 0.05f, VineDark);
                for (var k = 0; k < 5; k++)
                {
                    var a = k * 1.2566f;
                    flowers.Disc(here, new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0f) * size * 0.75f, size * 0.55f, 5, color);
                }
                flowers.Disc(here, new Vector3(0f, 0f, 0.03f), size * 0.4f, 6, Spot);
            }
        }
        s.Add(wood, "vine tunnel", s.LandmarkGroup, s.Solid);
        s.Add(green, "vine tunnel leaves", s.LandmarkGroup, s.Solid);
        s.Add(flowers, "vine tunnel flowers", s.LandmarkGroup, soft);
    }

    // ------------------------------------------------------------ dog gate

    /// A stone gate over the road with a bone on its lintel, and a great stone Dog sitting at either side of it.
    static void AddDogGate(RouteScenery s, float meters)
    {
        SceneryMesh stone = new(), glow = new(), green = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        var pillar = half + 1.2f;
        const float deep = -RouteScenery.Deep, under = 6.4f;
        Vector3 At(float x, float y, float z) => new(x, y, z);
        foreach (var side in new[] { -1f, 1f })
        {
            // Pillars of stacked blocks, each with a fire bowl.
            for (var i = 0; i < 6; i++)
            {
                var bottom = i == 0 ? deep : i * 1.2f - 0.4f;
                var top = i * 1.2f + 0.75f;
                stone.Box(pose, At(side * pillar, (bottom + top) / 2f, 0f), At(i % 2 == 0 ? 1.3f : 1.15f, top - bottom, i % 2 == 0 ? 1.3f : 1.15f),
                    i % 2 == 0 ? StoneDark : Stone);
            }
            stone.Box(pose, At(side * pillar, 8.35f, 0f), At(1.6f, 0.4f, 1.6f), StoneLight);
            stone.Prism(pose, At(side * pillar, 8.55f, 0f), At(side * pillar, 8.95f, 0f), 0.35f, 0.65f, 8, 0f, StoneDark, StoneDark);
            glow.Prism(pose, At(side * pillar, 8.95f, 0f), At(side * pillar, 9.45f, 0f), 0.45f, 0.3f, 6, 0f, Ember, Amber);
            glow.Prism(pose, At(side * pillar, 9.45f, 0f), At(side * pillar, 10.1f, 0f), 0.3f, 0.02f, 6, 0.5f, Amber, LavaWhite);
            // The plinth, and the Dog on it, facing whoever rides up and turned a little to the road.
            var seat = pose.position + pose.rotation * At(side * (half + 2.7f), 0f, -2f);
            var facing = pose.rotation * Quaternion.Euler(0f, 180f + side * 20f, 0f);
            var dog = new Pose(seat, facing);
            stone.Box(dog, At(0f, (1.4f + deep) / 2f, 0f), At(2.3f, 1.4f - deep, 2.6f), StoneDark);
            stone.Box(dog, At(0f, 1.5f, 0f), At(2.6f, 0.25f, 2.9f), StoneLight);
            AddBone(glow, dog, At(0f, 0.75f, 1.32f), 1.5f, Bud);
            AddStoneDog(stone, glow, new Pose(dog.position + Vector3.up * 1.62f, facing));
            // The Dog faces back down the road, so its own left is the road's right.
            foreach (var (x, z) in new[] { (1.9f, 0.9f), (1.5f, -1.4f) })
                AddFern(green, new Pose(dog.position + dog.rotation * At(-side * x, 0f, z), facing), 1.1f, new System.Random((int)(meters + x * 7f + side)));
        }
        // The lintel, its stones proud of one another, with a bone lit in the middle of both faces.
        stone.Box(pose, At(0f, under + 0.55f, 0f), At(pillar * 2f + 1.8f, 1.1f, 1.1f), Stone);
        stone.Box(pose, At(0f, under + 1.25f, 0f), At(pillar * 2f + 2.4f, 0.3f, 1.4f), StoneLight);
        stone.Box(pose, At(0f, under + 1.7f, 0f), At(4.2f, 0.6f, 0.9f), StoneDark);
        foreach (var turn in new[] { 180f, 0f })
        {
            var front = new Pose(pose.position, pose.rotation * Quaternion.Euler(0f, turn, 0f));
            AddBone(glow, front, At(0f, under + 0.55f, 0.58f), 2.6f, Bud);
            foreach (var x in new[] { -3.3f, -2.4f, 2.4f, 3.3f })
                glow.Disc(front, At(x, under + 0.55f, 0.57f), 0.16f, 6, Amber);
        }
        foreach (var x in new[] { -0.8f, -0.45f, 0.4f, 0.85f })
        {
            var from = At(x * (pillar + 0.5f), under + 1.3f, -0.72f);
            green.Bar(pose, from, from + Vector3.down * (1f + Mathf.Abs(x) * 0.35f), 0.14f, Moss);
        }
        s.Add(stone, "dog gate", s.LandmarkGroup, s.Solid);
        s.Add(green, "dog gate creepers", s.LandmarkGroup, s.Solid);
        s.Add(glow, "dog gate lights", s.LandmarkGroup, s.Glow);
    }

    /// A great carved Dog sitting up, its nose along `at`'s forward.
    static void AddStoneDog(SceneryMesh stone, SceneryMesh glow, Pose at)
    {
        Vector3 At(float x, float y, float z) => new(x, y, z);
        foreach (var x in new[] { -0.62f, 0.62f })
        {
            stone.Clump(at, At(x, 0.55f, -0.45f), 0.62f, x, StoneDark); // haunch
            stone.Box(at, At(x, 0.12f, 0.2f), At(0.42f, 0.24f, 0.75f), Stone); // hind paw
            stone.Prism(at, At(x * 0.55f, 0f, 0.65f), At(x * 0.5f, 1.55f, 0.3f), 0.2f, 0.27f, 6, 0f, Stone, StoneLight); // foreleg
            stone.Box(at, At(x * 0.57f, 0.13f, 0.82f), At(0.42f, 0.26f, 0.5f), StoneLight);
        }
        stone.Prism(at, At(0f, 0.25f, -0.45f), At(0f, 2.05f, 0.15f), 0.72f, 0.55f, 7, 0.2f, Stone, StoneDark); // body
        stone.Clump(at, At(0f, 1.6f, 0.32f), 0.55f, 0.4f, StoneLight); // chest
        stone.Prism(at, At(0f, 1.9f, 0.1f), At(0f, 2.5f, 0.28f), 0.42f, 0.38f, 7, 0f, Stone, StoneDark); // neck
        stone.Box(at, At(0f, 2.05f, 0.28f), At(0.95f, 0.17f, 0.85f), Moss); // a collar gone green
        stone.Box(at, At(0f, 2.85f, 0.32f), At(1.15f, 0.95f, 0.95f), Stone); // head
        stone.Box(at, At(0f, 2.66f, 0.98f), At(0.66f, 0.48f, 0.55f), StoneLight); // muzzle
        stone.Box(at, At(0f, 2.82f, 1.27f), At(0.3f, 0.22f, 0.12f), BasaltDark); // nose
        foreach (var x in new[] { -1f, 1f })
        {
            stone.Prism(at, At(x * 0.45f, 3.2f, 0.25f), At(x * 0.72f, 3.95f, 0.15f), 0.3f, 0.03f, 4, 0.78f, Stone, StoneDark); // ear
            glow.Box(at, At(x * 0.29f, 3.02f, 0.81f), At(0.22f, 0.16f, 0.04f), Amber); // eye
        }
        stone.Bar(at, At(0f, 0.3f, -0.95f), At(0.85f, 0.2f, -0.2f), 0.26f, StoneDark); // tail curled round
    }
}
