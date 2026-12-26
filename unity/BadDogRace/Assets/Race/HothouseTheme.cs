using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Hothouse: a volcano jungle at midnight, with ferns and glowing mushrooms beside the road, fireflies and rising embers,
/// and lava falls, a rope bridge, a tunnel of vines and a gate with two stone Dogs to look out for. No words anywhere.
public class HothouseTheme : SceneryTheme
{
    static readonly Color32 Leaf = Hex(0x2C9A62), LeafDark = Hex(0x1C7248), LeafLight = Hex(0x48BC78),
        Stalk = Hex(0x1D4A34), Bud = Hex(0x4FF0B4), Pink = Hex(0xE048C0), Cyan = Hex(0x22C4DC), Amber = Hex(0xF09A2C),
        Spot = Hex(0xFFF2D8), LavaHot = Hex(0xFFA62C), LavaWhite = Hex(0xFFE070), Timber = Hex(0x8A5636),
        TimberDark = Hex(0x5C3628), Plank = Hex(0xB0763E), Rope = Hex(0xD9B26A), RopeDark = Hex(0xA8844E),
        Vine = Hex(0x4A5A30), VineDark = Hex(0x35401F), Firefly = Hex(0xD6FF6A), Ember = Hex(0xFF7A2A);

    /// Where the jungle floor lies beside the road, about, below the road itself.
    const float Ground = -0.65f;

    /// Seconds since the last frame, which moves the lava, and the time that moves what drifts. Tests give their own.
    public Func<float> Delta = () => Time.deltaTime;
    public Func<float> Clock = () => Time.time;

    class Fall { public Transform blob; public Vector3[] path; public float along, length, speed; }

    /// Metres to a pixel of the sheets, for the guardians and their fire pillars.
    const float Carved = 0.0145f;

    Transform posts, plants, mushrooms;
    RoadsideRoom room;
    Material soft; // a gentler glow than the lights'
    // Cutout sheets. The foliage is Overgrowth's, tinted for the night.
    Material caps, guardians, molten, ferns, vines;
    readonly List<SceneryDrift> drifting = new();
    readonly List<Fall> flowing = new();

    public override bool Knows(string type) => type is "lava-falls" or "rope-bridge" or "vine-tunnel" or "dog-gate";

    public override bool ByStretch => true;

    public override void Dress(RouteScenery s, float spacing)
    {
        room = new RoadsideRoom(s.Track);
        soft = s.Paint(1.2f);
        Material Sheet(string path, Color tint)
        {
            var paint = RainforestMesh.Paint(s, path);
            paint.SetColor("_Tint", tint);
            paint.SetFloat("_Dapple", 0f);
            return paint;
        }
        var night = new Color(0.62f, 0.82f, 0.86f);
        caps = Sheet("Caldera/mushrooms", new Color(1.12f, 1.12f, 1.12f));
        guardians = Sheet("Caldera/guardians", new Color(0.88f, 0.96f, 0.96f));
        molten = Sheet("Caldera/lava", new Color(1.15f, 1.15f, 1.15f));
        ferns = Sheet("Rainforest/plants", night);
        vines = Sheet("Rainforest/vines", night);
        posts = s.Group("posts", hiddenByReducedMotion: true).transform;
        plants = s.Group("plants", hiddenByReducedMotion: true).transform;
        mushrooms = s.Group("mushrooms", hiddenByReducedMotion: true).transform;
        InStretches(s, spacing, AddRoadside);
        flowing.Clear();
        var fall = 0;
        foreach (var mark in s.Landmarks)
            switch (mark.type)
            {
                case "lava-falls": AddLavaFalls(s, mark.fromMeters, fall++ % 2 == 1); break;
                case "rope-bridge":
                    AddRopeBridge(s, mark.fromMeters);
                    AddFirePillars(s, mark.fromMeters - 9f);
                    break;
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
        SceneryMesh stalks = new(), buds = new(), fernStalks = new();
        RainforestMesh leaves = new(), clumps = new(), crags = new();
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
            var root = place.pose.position + Vector3.up * Ground;
            if (choice < 9)
            {
                // Six clumps: pink, cyan and amber, two shapes of each. Turned a little to the road.
                var wide = place.radius * Between(random, 1.6f, 2f);
                Stand(clumps, random.Next(6), root, Turned(place, 20f), wide, wide);
            }
            else if (choice < 17)
            {
                var right = place.pose.rotation * Quaternion.Euler(0f, Between(random, -40f, 40f), 0f) * Vector3.right;
                leaves.Plant(random.Next(6), root, right, place.radius, place.radius * Between(random, 1.2f, 2f));
                fernStalks.Prism(place.pose, new Vector3(0f, -RouteScenery.Deep, 0f), new Vector3(0f, Ground + 0.2f, 0f), 0.12f, 0.07f, 3, 0f, Stalk, Stalk);
            }
        }
        // Now and then a lava formation stands farther back. The single fall is kept for the landmarks.
        foreach (var place in room.Beside(joints, first, end, s.Landmarks, s.Traps, random, new Vector2(2.4f, 3.4f), new Vector2(2.5f, 8f)))
        {
            if (random.Next(6) != 0) continue;
            var wide = place.radius * 2f;
            Stand(crags, 1 + random.Next(5), place.pose.position + Vector3.up * Ground, Turned(place, 30f), wide, wide);
        }
        s.Add(stalks, "posts", posts, s.Solid);
        s.Add(buds, "buds", posts, s.Glow);
        s.Add(fernStalks, "fern stalks", plants, s.Solid);
        leaves.Build(s, "ferns", plants, ferns);
        crags.Build(s, "lava rocks", plants, molten);
        clumps.Build(s, "mushrooms", mushrooms, caps);
    }

    /// Facing whoever rides up to a place, turned `degrees` toward the road.
    static Quaternion Turned(RoadsideRoom.Place place, float degrees) => place.pose.rotation * Quaternion.Euler(0f, place.side * degrees, 0f);

    /// A cell standing on `foot`, `wide` by `tall` metres, less `margin` pixels off each side. Its lowest row runs on down into the ground, fading to dark.
    static void Stand(RainforestMesh mesh, int cell, Vector3 foot, Quaternion facing, float wide, float tall, bool mirrored = false, int margin = 0)
    {
        var half = facing * Vector3.right * (wide * (512 - 2 * margin) / 1024f);
        var (from, to) = mirrored ? (512 - margin, margin) : (margin, 512 - margin);
        const int sole = 468; // the row that meets the ground
        var above = tall * (480 - sole) / 480f;
        mesh.Card(cell, foot - half, foot + half, above, tall, from, to, 0, sole);
        // Dark within half a metre, where the ground drops away beneath it.
        mesh.Card(cell, foot - half, foot + half, above - 0.5f, above, from, to, sole - 2, sole, shadeBelow: 0.2f);
        mesh.Card(cell, foot - half, foot + half, -RouteScenery.Deep, above - 0.5f, from, to, sole - 2, sole, 0.2f, 0.2f);
    }

    /// A blade of a plant, seen from both sides.
    static void Blade(SceneryMesh mesh, Vector3 a, Vector3 b, Vector3 c, Color32 color)
    {
        mesh.Triangle(a, b, c, color);
        mesh.Triangle(c, b, a, color);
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

    /// Crags of basalt on the uphill side, with lava pouring down the middle one into its pool.
    void AddLavaFalls(RouteScenery s, float meters, bool split)
    {
        RainforestMesh lava = new(), green = new();
        var side = Uphill(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        var road = RouteScenery.Upright(s.Track, meters);
        var place = RaceTrack.Offset(road, side * (half + 5.8f)).position;
        // Half turned to the rider coming up, so the fall shows from well before.
        var back = -(road.rotation * Vector3.forward);
        var inward = road.rotation * (Vector3.right * -side);
        var face = new Pose(place, Quaternion.LookRotation((back + inward).normalized));
        Vector3 P(float x, float y, float z) => face.position + face.rotation * new Vector3(x, y, z);
        const float wide = 15f, tall = 15f, pixel = wide / 512f;
        var seen = face.rotation * Quaternion.Euler(0f, 180f, 0f); // a card's right is the right of whoever looks at it
        Stand(lava, split ? 5 : 0, P(0f, Ground, 0f), seen, wide, tall, margin: 40);
        // Two more shapes behind, up and down the road and farther from it.
        var behind = place - inward * 5f + Vector3.up * Ground;
        var along = road.rotation * Vector3.forward * 8f;
        Stand(lava, split ? 2 : 1, behind + along, seen, 11f, 11f, margin: 30);
        Stand(lava, split ? 4 : 2, behind - along, seen, 10f, 10f, margin: 20);
        var rough = new System.Random(3050 + (split ? 1 : 0));
        foreach (var x in new[] { -5.2f, 5f })
            green.Plant(rough.Next(6), P(x, Ground, 1f), face.rotation * Vector3.right, 1.1f, 1.8f);
        lava.Build(s, "lava", s.LandmarkGroup, molten);
        green.Build(s, "lava falls ferns", s.LandmarkGroup, ferns);

        // Bright clots that slide down the painted stream, from its lip to the pool. Each point is a pixel of the cell.
        var stream = split
            ? new[] { new Vector2(256, 250), new Vector2(256, 320), new Vector2(256, 385) }
            : new[] { new Vector2(285, 200), new Vector2(268, 260), new Vector2(264, 370), new Vector2(240, 420), new Vector2(190, 445) };
        var world = stream.Select(p => P((256f - p.x) * pixel, Ground + (480f - p.y) / 480f * tall, 0.3f)).ToArray();
        var length = 0f;
        for (var i = 1; i < world.Length; i++) length += Vector3.Distance(world[i - 1], world[i]);
        for (var i = 0; i < 6; i++)
        {
            var holder = s.Group("lava flow " + i, parent: s.LandmarkGroup).transform;
            var clot = new SceneryMesh();
            var tail = Between(rough, 0.5f, 0.9f);
            clot.Prism(Here, new Vector3(0f, -tail * 0.4f, 0f), Vector3.zero, 0.04f, 0.19f, 5, 0f, LavaWhite, LavaWhite);
            clot.Prism(Here, Vector3.zero, new Vector3(0f, tail, 0f), 0.19f, 0.02f, 5, 0f, LavaWhite, LavaHot);
            s.Add(clot, "lava flow", holder, soft);
            // Spread evenly, and to either side of the middle.
            var fall = new Fall
            {
                blob = holder, path = world.Select(p => p + face.rotation * Vector3.right * Between(rough, -0.3f, 0.3f)).ToArray(),
                along = i * length / 6f, length = length, speed = Between(rough, 2.2f, 2.8f),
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
        // Overgrowth's lianas, strung across high over the road.
        RainforestMesh lianas = new();
        for (var r = 0; r < ribs; r++)
        {
            var meters = from + (r + 0.5f) * step;
            lianas.Vine(r % 6, P(meters, -half - 0.6f, 7.8f), P(meters, half + 0.6f, 7.8f), 1.7f);
        }
        lianas.Build(s, "vine tunnel lianas", s.LandmarkGroup, vines);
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
    void AddDogGate(RouteScenery s, float meters)
    {
        RainforestMesh stone = new(), green = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        // The gate's picture, cut in strips: the pillars and the bone keep their shape and the bare lintel stretches to fit.
        const float scale = 0.03f, bone = 50f * scale;
        var opening = half + 0.55f;
        var x = new[] { -opening - 100f * scale, -opening, -bone, bone, opening, opening + 100f * scale };
        var pixel = new[] { 40, 140, 205, 305, 370, 470 };
        const int sole = 468, beam = 275; // rows: where a pillar meets the ground, and the tips of the lintel's moss
        float Height(int row) => (480 - row) * scale;
        Vector3 At(float across) => pose.position + pose.rotation * Vector3.right * across;
        for (var i = 0; i + 1 < x.Length; i++)
        {
            stone.Card(3, At(x[i]), At(x[i + 1]), Height(beam), Height(40), pixel[i], pixel[i + 1], 40, beam);
            if (i != 0 && i != x.Length - 2) continue; // nothing under the lintel but the pillars
            stone.Card(3, At(x[i]), At(x[i + 1]), Height(sole), Height(beam), pixel[i], pixel[i + 1], beam, sole);
            stone.Card(3, At(x[i]), At(x[i + 1]), -RouteScenery.Deep, Height(sole), pixel[i], pixel[i + 1], sole - 2, sole, shadeBelow: 0.15f);
        }
        var random = new System.Random((int)meters);
        foreach (var side in new[] { -1f, 1f })
        {
            // The Dogs sit a little before the gate, turned to the road. The right one is the left one in a mirror.
            var seat = pose.position + pose.rotation * new Vector3(side * (half + 3.8f), 0f, -3f);
            var facing = pose.rotation * Quaternion.Euler(0f, side * 15f, 0f);
            Stand(stone, 0, seat, facing, 512f * Carved, 480f * Carved, mirrored: side > 0f, margin: 112);
            foreach (var (across, along) in new[] { (2.6f, -0.3f), (1.2f, -1.6f) })
                green.Plant(random.Next(6), seat + facing * new Vector3(side * across, Ground, along), facing * Vector3.right, 1.1f, 1.7f);
        }
        stone.Build(s, "dog gate", s.LandmarkGroup, guardians);
        green.Build(s, "dog gate ferns", s.LandmarkGroup, ferns);
    }

    /// A pillar with a fire on it at each side of the road.
    void AddFirePillars(RouteScenery s, float meters)
    {
        RainforestMesh stone = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        foreach (var side in new[] { -1f, 1f })
        {
            var at = RaceTrack.Offset(pose, side * (s.Track.WidthMeters / 2f + 2.4f)).position;
            Stand(stone, 4, at, pose.rotation, 512f * Carved, 480f * Carved, mirrored: side > 0f, margin: 180);
        }
        stone.Build(s, "fire pillars", s.LandmarkGroup, guardians);
    }
}
