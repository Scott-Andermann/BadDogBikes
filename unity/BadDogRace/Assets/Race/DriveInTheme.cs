using System.Collections.Generic;
using UnityEngine;

/// Drive-In Dusk: a desert road at sunset, with saguaros, red rocks and low reflector posts, tumbleweeds and blowing dust,
/// and a natural arch, a rail trestle, a drive-in movie screen and a neon fuel stop to look out for. No words anywhere.
public class DriveInTheme : SceneryTheme
{
    static readonly Color32 Cactus = Hex(0x69B02C), CactusDark = Hex(0x2F7438), CactusLight = Hex(0xB6D43A), Bloom = Hex(0xF477DC),
        Rock = Hex(0xBE4A36), RockLight = Hex(0xEC7A38), RockDark = Hex(0x7E2C46), RockTop = Hex(0xFF9C48),
        Brush = Hex(0xDC8A2C), BrushDark = Hex(0xA65420), Straw = Hex(0xF8B844), Dust = Hex(0xE9A57E),
        Post = Hex(0x4A2438), Amber = Hex(0xD08A3C),
        Timber = Hex(0xC25A2C), TimberDark = Hex(0x8C3830), TimberLight = Hex(0xEE8C3C), Rail = Hex(0x6E2C30),
        Steel = Hex(0x6A5578), Frame = Hex(0x3A2048), Bone = Hex(0xC9C0AE),
        Screen = Hex(0xC9A29E), ScreenLit = Hex(0xE0BCA8),
        Cream = Hex(0xE6D2C4), Coral = Hex(0xD23A48), Teal = Hex(0x1F8C98), Glass = Hex(0x26305C), Tyre = Hex(0x1C1024),
        Gravel = Hex(0x5A3A48), GravelDark = Hex(0x43293C), Lamp = Hex(0xF2C68A), Gold = Hex(0xF2BC40),
        Cyan = Hex(0x48D0D8), TealLight = Hex(0x2FA8B0), Pink = Hex(0xE060C4), CarPink = Hex(0xD8427A), Red = Hex(0xE04A50);

    /// Where the desert floor lies beside the road, about, below the road itself.
    const float Ground = -0.65f;

    Transform posts, cacti, rocks;
    RoadsideRoom room;
    readonly List<SceneryDrift> drifting = new();

    public override bool Knows(string type) => type is "rock-arch" or "movie-screen" or "fuel-stop" or "trestle";

    public override bool ByStretch => true;

    public override void Dress(RouteScenery s, float spacing)
    {
        room = new RoadsideRoom(s.Track);
        posts = s.Group("posts", hiddenByReducedMotion: true).transform;
        cacti = s.Group("cacti", hiddenByReducedMotion: true).transform;
        rocks = s.Group("rocks", hiddenByReducedMotion: true).transform;
        InStretches(s, spacing, AddRoadside);
        foreach (var mark in s.Landmarks)
            switch (mark.type)
            {
                case "rock-arch": AddRockArch(s, mark.fromMeters); break;
                case "trestle": AddTrestle(s, mark.fromMeters); break;
                case "movie-screen": AddMovieScreen(s, mark); break;
                case "fuel-stop": AddFuelStop(s, mark); break;
            }
        AddDrifting(s);
    }

    public override void DressStretch(RouteScenery s, Stretch stretch) =>
        AddRoadside(s, s.Joints, stretch.FirstJoint, stretch.EndJoint, stretch.Index);

    public override void Step(RouteScenery scenery, float meters, bool reducedMotion)
    {
        if (reducedMotion) return; // hidden
        foreach (var drift in drifting) drift.Step(meters);
    }

    // ------------------------------------------------------------ the roadside

    void AddRoadside(RouteScenery s, float[] joints, int first, int end, int stretch)
    {
        SceneryMesh body = new(), tip = new(), plants = new(), stones = new();
        foreach (var (pose, _, _) in RoadsideRoom.Edges(s.Track, joints[first..end], 0.17f))
        {
            // Three faces to a post, its top under the reflector, and two faces to that: there are thousands.
            Vector3 Corner(int i, float y) => pose.position + pose.rotation *
                new Vector3(Mathf.Cos(i * 2.094f + 0.52f) * 0.09f, y, Mathf.Sin(i * 2.094f + 0.52f) * 0.09f);
            for (var i = 0; i < 3; i++) body.Quad(Corner(i, -1.5f), Corner(i, 0.45f), Corner(i + 1, 0.45f), Corner(i + 1, -1.5f), Post);
            var a = pose.position + pose.rotation * new Vector3(-0.07f, 0.45f, 0f);
            var b = pose.position + pose.rotation * new Vector3(0.07f, 0.45f, 0f);
            var up = Vector3.up * 0.13f;
            tip.Quad(a, a + up, b + up, b, Amber);
            tip.Quad(b, b + up, a + up, a, Amber);
        }
        var random = new System.Random(1958 + stretch); // the same desert every ride
        var cactusNext = 0;
        foreach (var place in room.Beside(joints, first, end, s.Landmarks, s.Traps, random, new Vector2(0.7f, 1.2f), new Vector2(0.5f, 2.6f)))
        {
            var choice = random.Next(10);
            if (choice < 3 || (choice < 6 && ++cactusNext % 2 == 0)) AddSaguaro(plants, place.pose, place.radius, random);
            else if (choice < 7) AddRocks(stones, place.pose, place.radius, random);
            else if (choice < 9) AddBrush(stones, place.pose, place.radius, random);
        }
        s.Add(body, "posts", posts, s.Solid);
        s.Add(tip, "reflectors", posts, s.Glow);
        s.Add(plants, "cacti", cacti, s.Solid);
        s.Add(stones, "rocks", rocks, s.Solid);
    }

    static void AddSaguaro(SceneryMesh mesh, Pose at, float radius, System.Random random)
    {
        var height = Between(random, 2.2f, 4.6f);
        var turn = Between(random, 0f, 6f);
        var thick = 0.2f + height * 0.04f;
        void Limb(Vector3 from, Vector3 to, float r)
        {
            mesh.Prism(at, from, to, r, r, 5, turn, Cactus, CactusDark);
            mesh.Prism(at, to, to + Vector3.up * r * 0.8f, r, r * 0.35f, 5, turn, CactusLight, Cactus); // the rounded tip
        }
        Limb(new Vector3(0f, -RouteScenery.Deep, 0f), new Vector3(0f, height, 0f), thick);
        var arms = random.Next(4) == 0 ? 0 : random.Next(1, 3);
        var reach = Mathf.Max(0.55f, radius * 0.75f);
        for (var i = 0; i < arms; i++)
        {
            var side = i == 0 ? 1f : -1f;
            var low = height * Between(random, 0.3f, 0.55f);
            var elbow = new Vector3(side * reach, low, 0f);
            mesh.Bar(at, new Vector3(0f, low, 0f), elbow + Vector3.right * side * thick * 0.6f, thick * 1.3f, CactusDark);
            Limb(elbow, elbow + Vector3.up * height * Between(random, 0.22f, 0.4f), thick * 0.72f);
        }
        if (random.Next(4) == 0) mesh.Clump(at, new Vector3(0f, height + thick * 0.9f, 0f), thick * 0.55f, turn, Bloom);
        if (random.Next(3) != 0) return;
        // Now and then, orange rocks and a tuft of grass round its foot.
        var foot = new Vector3(radius * 0.45f, Ground - 0.3f, -radius * 0.2f);
        mesh.Prism(at, foot, foot + Vector3.up * (0.3f + radius * radius * 0.5f), radius * 0.34f, radius * 0.17f, 5, turn, RockLight, Rock);
        Tuft(mesh, at.position + at.rotation * new Vector3(-0.45f * radius, Ground, 0.1f), 0.8f, 0.16f, 4, random, Cactus, CactusLight);
    }

    static void AddRocks(SceneryMesh mesh, Pose at, float radius, System.Random random)
    {
        var turn = Between(random, 0f, 6f);
        void Block(Vector3 centre, float r, float top, Color32 color, Color32 other)
        {
            mesh.Prism(at, centre + Vector3.down * RouteScenery.Deep, centre + Vector3.up * top * 0.55f, r, r * 0.86f, 5, turn, color, other);
            mesh.Prism(at, centre + Vector3.up * top * 0.55f, centre + new Vector3(r * 0.12f, top, 0f), r * 0.86f, r * 0.45f, 5, turn, RockLight, color);
        }
        Block(new Vector3(0f, Ground, 0f), radius * 0.75f, Between(random, 0.8f, 1.7f), Rock, RockDark);
        Block(new Vector3(radius * 0.55f, Ground, radius * 0.45f), radius * 0.45f, Between(random, 0.4f, 0.9f), RockDark, Rock);
        if (random.Next(6) == 0) Tuft(mesh, at.position + at.rotation * new Vector3(-radius * 0.6f, Ground, 0f), 0.6f, 0.14f, 4, random, Cactus, CactusLight);
    }

    static void AddBrush(SceneryMesh mesh, Pose at, float radius, System.Random random)
    {
        Vector3 P(Vector3 p) => at.position + at.rotation * p;
        mesh.Prism(at, new Vector3(0f, -RouteScenery.Deep, 0f), new Vector3(0f, Ground + 0.1f, 0f), 0.08f, 0.08f, 3, 0f, BrushDark, BrushDark);
        // Dry blades, each seen from both sides.
        for (var i = 0; i < 8; i++)
        {
            var a = i * 0.79f + Between(random, 0f, 0.4f);
            var way = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a));
            var side = new Vector3(-way.z, 0f, way.x) * 0.13f;
            var tip = P(way * radius * 0.7f + Vector3.up * (Ground + Between(random, 0.5f, 1.1f)));
            Vector3 left = P(Vector3.up * Ground - side), right = P(Vector3.up * Ground + side);
            var color = i % 2 == 0 ? Brush : BrushDark;
            mesh.Triangle(left, tip, right, color);
            mesh.Triangle(right, tip, left, color);
        }
    }

    // ------------------------------------------------------------ drifting things

    void AddDrifting(RouteScenery s)
    {
        drifting.Clear();
        var weeds = s.Group("tumbleweeds", hiddenByReducedMotion: true).transform;
        var dust = s.Group("dust", hiddenByReducedMotion: true).transform;
        drifting.Add(new SceneryDrift(s, room, new SceneryDrift.Kind
        {
            name = "tumbleweed", count = 7, radius = 0.75f, beyond = new Vector2(0.3f, 2.5f), height = new Vector2(-0.05f, 0.2f),
            speed = -2.2f, hop = 0.5f, spin = 200f,
            shape = (mesh, random) =>
            {
                var here = new Pose(Vector3.zero, Quaternion.identity);
                // Rings of twigs wound round a darker heart, so it reads as a ball from across the road.
                mesh.Clump(here, Vector3.zero, 0.3f, 0f, BrushDark);
                for (var ring = 0; ring < 6; ring++)
                {
                    var tilt = Quaternion.Euler(Between(random, -90f, 90f), Between(random, -90f, 90f), Between(random, 0f, 360f));
                    var size = Between(random, 0.5f, 0.72f);
                    Vector3 At(int i) => tilt * new Vector3(Mathf.Cos(i * 0.698f), Mathf.Sin(i * 0.698f), (i % 2) * 0.12f) * size;
                    var color = ring % 3 == 1 ? Brush : Straw;
                    for (var i = 0; i < 9; i++) mesh.Bar(here, At(i), At(i + 1), 0.06f, color);
                }
            },
        }, weeds, s.Solid));
        drifting.Add(new SceneryDrift(s, room, new SceneryDrift.Kind
        {
            name = "dust", count = 9, radius = 1.2f, beyond = new Vector2(0.3f, 3.5f), height = new Vector2(-0.35f, 0.4f),
            speed = -5f, hop = 0.15f,
            shape = (mesh, random) =>
            {
                var here = new Pose(Vector3.zero, Quaternion.identity);
                for (var i = 0; i < 18; i++)
                {
                    var p = new Vector3(Between(random, -0.6f, 0.6f), Between(random, -0.25f, 0.45f), Between(random, -0.9f, 0.9f));
                    mesh.Bar(here, p, p + new Vector3(0f, 0f, Between(random, 0.08f, 0.45f)), Between(random, 0.03f, 0.07f), Dust);
                }
            },
        }, dust, s.Solid));
    }

    // ------------------------------------------------------------ landmarks

    /// A natural arch of red rock that the road runs through.
    static void AddRockArch(RouteScenery s, float meters)
    {
        var mesh = new SceneryMesh();
        var pose = RouteScenery.Upright(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        var leg = half + 1.3f;
        const float deep = -RouteScenery.Deep;
        // The inside and the outside of the arch, from the foot of the left leg over to the right one.
        Vector2[] inner = { new(-leg, deep), new(-leg, 2.4f), new(-leg, 4.8f), new(-half - 0.2f, 6.5f), new(-half * 0.5f, 7.1f), new(0f, 7.4f),
            new(half * 0.55f, 7f), new(half + 0.2f, 6.5f), new(leg, 4.7f), new(leg, 2.2f), new(leg, deep) };
        Vector2[] outer = { new(-leg - 4.2f, deep), new(-leg - 3f, 2.6f), new(-leg - 2f, 6.4f), new(-leg - 2.4f, 9f), new(-half * 0.75f, 10.6f), new(-half * 0.1f, 9.7f),
            new(half * 0.5f, 11f), new(leg + 1.2f, 9.8f), new(leg + 1.9f, 6.3f), new(leg + 3.3f, 2.9f), new(leg + 4f, deep) };
        var rough = new System.Random(620);
        // Front, middle and back slices; the middle one bulges, and every corner is knocked about a little.
        var depths = new[] { -1.7f, 0f, 1.7f };
        var ins = new Vector3[3, inner.Length];
        var outs = new Vector3[3, inner.Length];
        var mids = new Vector3[3, inner.Length];
        for (var k = 0; k < 3; k++)
            for (var i = 0; i < inner.Length; i++)
            {
                var foot = i == 0 || i == inner.Length - 1;
                var jolt = foot ? Vector3.zero : new Vector3(Between(rough, -0.35f, 0.35f), Between(rough, -0.3f, 0.45f), Between(rough, -0.3f, 0.3f));
                var bulge = k == 1 && !foot ? new Vector2(0f, 0.6f) : Vector2.zero;
                var a = inner[i];
                var b = outer[i] + bulge;
                Vector3 Place(Vector2 p, Vector3 move) => pose.position + pose.rotation * (new Vector3(p.x, p.y, depths[k]) + move);
                ins[k, i] = Place(a, new Vector3(0f, 0f, jolt.z * 0.5f));
                outs[k, i] = Place(b, jolt);
                var mid = Vector2.Lerp(a, b, Between(rough, 0.35f, 0.6f));
                mids[k, i] = Place(mid, new Vector3(0f, 0f, depths[k] * Between(rough, 0.05f, 0.3f)));
            }
        for (var i = 0; i + 1 < inner.Length; i++)
        {
            var band = i % 2 == 0;
            // The face the rider sees, in two bands of rock.
            mesh.Quad(ins[0, i], mids[0, i], mids[0, i + 1], ins[0, i + 1], band ? RockDark : Rock);
            mesh.Quad(mids[0, i], outs[0, i], outs[0, i + 1], mids[0, i + 1], band ? Rock : RockLight);
            mesh.Quad(ins[2, i + 1], mids[2, i + 1], mids[2, i], ins[2, i], band ? RockDark : Rock);
            mesh.Quad(mids[2, i + 1], outs[2, i + 1], outs[2, i], mids[2, i], band ? Rock : RockLight);
            for (var k = 0; k < 2; k++)
            {
                mesh.Quad(outs[k, i], outs[k + 1, i], outs[k + 1, i + 1], outs[k, i + 1], band ? RockTop : RockLight);
                mesh.Quad(ins[k, i + 1], ins[k + 1, i + 1], ins[k + 1, i], ins[k, i], RockDark);
            }
        }
        // Fallen blocks round the feet.
        foreach (var side in new[] { -1f, 1f })
            foreach (var (x, z, r, top) in new[] { (3.4f, -2.2f, 1.1f, 1.8f), (4.9f, 0.8f, 1.5f, 2.9f), (2.6f, 2.4f, 0.8f, 1.1f) })
                mesh.Prism(pose, new Vector3(side * (leg + x), deep, z), new Vector3(side * (leg + x), top, z), r * 1.15f, r * 0.55f, 6, x, Rock, RockLight);
        var grass = new System.Random(21);
        foreach (var side in new[] { -1f, 1f })
            foreach (var (x, z) in new[] { (1.6f, -2.3f), (4.2f, -2.4f), (6.2f, 0f) })
                Tuft(mesh, pose.position + pose.rotation * new Vector3(side * (leg + x), -0.7f, z), 1.3f, 0.26f, 8, grass, Cactus, CactusLight);
        s.Add(mesh, "rock arch", s.LandmarkGroup, s.Solid);
    }

    /// A timber rail bridge over the road, on trestle bents out into the desert.
    void AddTrestle(RouteScenery s, float meters)
    {
        SceneryMesh wood = new(), trim = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        const float under = 6.6f, deck = 7.3f, wide = 1.3f;
        Vector3 At(float x, float y, float z) => new Vector3(x, y, z);
        foreach (var side in new[] { -1f, 1f })
        {
            var end = 0f;
            var previous = side * (half + 1.3f);
            for (var bent = 0; bent < 4; bent++)
            {
                var x = side * (half + 1.3f + bent * 5.2f);
                // Stops short of any other part of the Route.
                if (bent > 0 && !room.For(SceneryStretches.Flat(pose.position + pose.rotation * At(x, 0f, 0f)), wide)) break;
                foreach (var z in new[] { -wide, wide })
                {
                    wood.Prism(pose, At(x + side * 0.35f, -RouteScenery.Deep, z * 1.2f), At(x, under, z), 0.26f, 0.22f, 4, 0.78f, Timber, TimberDark);
                    if (bent > 0)
                    {
                        // A K to each bay: two braces from halfway up the post nearer the road.
                        wood.Bar(pose, At(previous, 3.2f, z), At(x, under - 0.5f, z), 0.22f, TimberLight);
                        wood.Bar(pose, At(previous, 3.2f, z), At(x, 0.3f, z), 0.22f, Timber);
                    }
                }
                wood.Bar(pose, At(x, 0.6f, -wide), At(x, under - 0.6f, wide), 0.14f, TimberDark);
                wood.Box(pose, At(x, under - 0.15f, 0f), At(0.45f, 0.3f, wide * 2f + 0.5f), TimberLight);
                previous = x;
                end = x + side * 1.6f;
            }
            // Girders, the deck and the rails over this half, solid so that nothing flickers past underneath.
            wood.Box(pose, At(end / 2f, under + 0.15f, 0f), At(Mathf.Abs(end), 0.3f, wide * 2f), TimberDark);
            foreach (var z in new[] { -wide, wide })
                wood.Box(pose, At(end / 2f, under + 0.35f, z), At(Mathf.Abs(end), 0.7f, 0.22f), Timber);
            trim.Box(pose, At(end / 2f, deck - 0.02f, 0f), At(Mathf.Abs(end), 0.12f, wide * 2f + 0.7f), TimberLight);
            foreach (var z in new[] { -0.75f, 0.75f })
                trim.Box(pose, At(end / 2f, deck + 0.16f, z), At(Mathf.Abs(end), 0.14f, 0.12f), Steel);
            for (var x = 0.5f; x < Mathf.Abs(end); x += 1.1f)
            {
                trim.Box(pose, At(side * x, deck + 0.07f, 0f), At(0.3f, 0.1f, 2.4f), Rail);
                trim.Box(pose, At(side * x, deck + 0.5f, -wide - 0.3f), At(0.1f, 0.9f, 0.1f), Rail); // handrail posts
            }
            trim.Box(pose, At(end / 2f, deck + 0.95f, -wide - 0.3f), At(Mathf.Abs(end), 0.1f, 0.1f), Rail);
            // A mound of rock where the bridge meets its bank.
            if (room.For(SceneryStretches.Flat(pose.position + pose.rotation * At(end + side * 1.5f, 0f, 0f)), 3f))
            {
                wood.Prism(pose, At(end + side * 1.2f, -RouteScenery.Deep, 0f), At(end + side * 0.6f, 4f, 0f), 3.2f, 2.3f, 7, 1f, Rock, RockDark);
                wood.Prism(pose, At(end + side * 0.6f, 4f, 0f), At(end + side * 0.3f, deck - 0.1f, 0f), 2.3f, 1.5f, 7, 1f, RockLight, Rock);
            }
        }
        // A pair of lamps where the road passes under.
        foreach (var x in new[] { -half - 0.8f, half + 0.8f })
            trim.Box(pose, At(x, under - 0.45f, -wide - 0.15f), At(0.22f, 0.3f, 0.22f), Red);
        s.Add(wood, "trestle", s.LandmarkGroup, s.Solid);
        s.Add(trim, "trestle deck", s.LandmarkGroup, s.Solid);
    }

    /// Which side of the road a stretch's sight goes on: one with room `beyond` meters out from the edge along the whole of it,
    /// and, of those, where `sight` meters along and `aside` meters out is nearest to straight ahead for a rider coming up.
    float SideFor(RouteScenery s, float from, float to, float beyond, float sight, float aside)
    {
        var half = s.Track.WidthMeters / 2f;
        Vector3 Spot(float side, float m, float x) => RaceTrack.Offset(RouteScenery.Upright(s.Track, m), side * (half + x)).position;
        int Free(float side)
        {
            var free = 0;
            for (var m = from; m <= to; m += 4f)
                for (var x = 3f; x <= beyond; x += 3f)
                    if (room.For(SceneryStretches.Flat(Spot(side, m, x)), 1f)) free++;
            return free;
        }
        var rider = RouteScenery.Upright(s.Track, from - 30f);
        float Turn(float side) => Vector3.Angle(rider.rotation * Vector3.forward,
            Vector3.ProjectOnPlane(Spot(side, sight, aside) - rider.position, Vector3.up));
        int right = Free(1f), left = Free(-1f);
        if (right != left) return right > left ? 1f : -1f;
        return Turn(1f) <= Turn(-1f) ? 1f : -1f;
    }

    /// A flat gravel lot beside the road, following it, from `near` to `far` meters beyond its edge.
    static void AddLot(RouteScenery s, SceneryMesh mesh, float side, float from, float to, float near, float far)
    {
        var half = s.Track.WidthMeters / 2f;
        const float top = -0.3f;
        var slices = Mathf.Max(1, Mathf.CeilToInt((to - from) / 4f));
        Vector3 P(int i, float x, float y)
        {
            var pose = RouteScenery.Upright(s.Track, Mathf.Lerp(from, to, (float)i / slices));
            return pose.position + pose.rotation * new Vector3(side * (half + x), y, 0f);
        }
        // Wound for the right-hand side; mirrored on the left.
        void Face(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color32 color)
        {
            if (side > 0f) mesh.Quad(a, b, c, d, color); else mesh.Quad(d, c, b, a, color);
        }
        for (var i = 0; i < slices; i++)
        {
            Face(P(i, near, top), P(i + 1, near, top), P(i + 1, far, top), P(i, far, top), i % 2 == 0 ? Gravel : GravelDark);
            Face(P(i, far, top), P(i + 1, far, top), P(i + 1, far, -RouteScenery.Deep), P(i, far, -RouteScenery.Deep), GravelDark);
            Face(P(i, near, -RouteScenery.Deep), P(i + 1, near, -RouteScenery.Deep), P(i + 1, near, top), P(i, near, top), GravelDark);
        }
        Face(P(0, near, -RouteScenery.Deep), P(0, near, top), P(0, far, top), P(0, far, -RouteScenery.Deep), GravelDark);
        Face(P(slices, far, -RouteScenery.Deep), P(slices, far, top), P(slices, near, top), P(slices, near, -RouteScenery.Deep), GravelDark);
    }

    /// A drive-in: the screen angled toward the oncoming rider, showing a bone, with cars parked to watch it.
    void AddMovieScreen(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh solid = new(), glow = new();
        var half = s.Track.WidthMeters / 2f;
        float from = mark.fromMeters, to = Mathf.Max(mark.toMeters, from + 20f);
        var side = SideFor(s, from, to, 18f, to - 4f, 8.5f);
        AddLot(s, solid, side, from, to, 1.2f, 16f);

        var road = RouteScenery.Upright(s.Track, to - 4f);
        var place = RaceTrack.Offset(road, side * (half + 8.5f)).position;
        var look = RouteScenery.Upright(s.Track, from - 24f).position - place;
        look.y = 0f;
        var screen = new Pose(place, Quaternion.LookRotation(look));
        const float wide = 11f, tall = 6.2f, low = 2.2f;
        foreach (var x in new[] { -wide * 0.4f, wide * 0.4f })
        {
            solid.Box(screen, new Vector3(x, (low - RouteScenery.Deep) / 2f, -0.3f), new Vector3(0.4f, low + RouteScenery.Deep, 0.4f), Frame);
            foreach (var spread in new[] { -1.3f, 1.3f })
                solid.Bar(screen, new Vector3(x + spread, -0.9f, -0.5f), new Vector3(x, low + 0.4f, -0.45f), 0.28f, Frame);
            solid.Bar(screen, new Vector3(x, -0.4f, -2.4f), new Vector3(x, low + tall * 0.6f, -0.4f), 0.25f, Frame);
        }
        solid.Box(screen, new Vector3(0f, low + tall / 2f, -0.2f), new Vector3(wide + 0.7f, tall + 0.7f, 0.35f), Frame);
        glow.Box(screen, new Vector3(0f, low + tall / 2f, 0f), new Vector3(wide, tall, 0.04f), Screen);
        // Three lamps hung out over the top, each with its pool of light on the blank screen.
        var ahead = screen.rotation * Vector3.forward;
        Vector3 On(float x, float y) => screen.position + screen.rotation * new Vector3(x, y, 0.035f);
        foreach (var x in new[] { -wide * 0.3f, 0f, wide * 0.3f })
        {
            var head = new Vector3(x, low + tall + 0.65f, 0.9f);
            solid.Bar(screen, new Vector3(x, low + tall + 0.3f, -0.2f), head + Vector3.up * 0.4f, 0.14f, Frame);
            solid.Prism(screen, head + Vector3.up * 0.4f, head, 0.18f, 0.5f, 8, 0f, Frame, Frame);
            glow.Disc(new Pose(screen.position, screen.rotation), head + Vector3.down * 0.05f, 0.3f, 10, Gold);
            glow.Facing(On(x - 0.25f, low + tall), On(x + 0.25f, low + tall), On(x + 1.4f, low + tall * 0.45f), On(x - 1.4f, low + tall * 0.45f), ahead, ScreenLit);
        }

        // Two rows of cars nosed toward the screen, with speaker posts between them.
        var paint = new[] { Teal, CarPink };
        var n = 0;
        for (var row = 0; row < 2; row++)
            for (var m = from + 3f + row * 3f; m < to - 9f; m += 6.5f, n++)
            {
                var at = RaceTrack.Offset(RouteScenery.Upright(s.Track, m), side * (half + 3.2f + row * 4.2f));
                var nose = screen.position - at.position;
                nose.y = 0f;
                // Only half turned to the screen: they keep to their rows.
                var car = new Pose(at.position, Quaternion.Slerp(at.rotation, Quaternion.LookRotation(nose), 0.6f));
                AddCar(solid, glow, car, paint[n % paint.Length]);
                var post = new Pose(car.position + car.rotation * new Vector3(1.4f, 0f, 0.5f), car.rotation);
                solid.Box(post, new Vector3(0f, 0.2f, 0f), new Vector3(0.08f, 1.1f, 0.08f), Steel);
                glow.Box(post, new Vector3(0f, 0.82f, 0f), new Vector3(0.2f, 0.16f, 0.2f), Lamp);
            }
        s.Add(solid, "movie screen", s.LandmarkGroup, s.Solid);
        s.Add(glow, "movie screen lights", s.LandmarkGroup, s.Glow);
    }

    /// A round-backed old car on the lot, its nose along `at`'s forward.
    static void AddCar(SceneryMesh solid, SceneryMesh glow, Pose at, Color32 paint)
    {
        // Outlines of the body and cabin seen from the side: along the car, and up.
        var profile = new Pose(at.position, at.rotation * Quaternion.Euler(0f, -90f, 0f));
        Extrude(solid, profile, new Vector2[] { new(-1.85f, 0.15f), new(1.8f, 0.15f), new(1.9f, 0.45f), new(1.55f, 0.72f), new(-1.5f, 0.78f), new(-1.9f, 0.5f) }, -0.88f, 0.88f, paint);
        Extrude(solid, profile, new Vector2[] { new(-1.3f, 0.7f), new(0.85f, 0.7f), new(0.45f, 1.2f), new(-0.85f, 1.2f) }, -0.72f, 0.72f, Glass);
        Extrude(solid, profile, new Vector2[] { new(-0.95f, 1.15f), new(0.55f, 1.15f), new(0.35f, 1.34f), new(-0.75f, 1.34f) }, -0.76f, 0.76f, paint);
        foreach (var x in new[] { -1f, 1f })
        {
            foreach (var z in new[] { -1.2f, 1.2f })
            {
                solid.Prism(at, new Vector3(x * 0.68f, 0.08f, z), new Vector3(x * 0.96f, 0.08f, z), 0.38f, 0.38f, 6, 0f, Tyre, Tyre);
            }
            glow.Box(at, new Vector3(x * 0.6f, 0.5f, -1.89f), new Vector3(0.3f, 0.2f, 0.05f), Red);
        }
        solid.Box(at, new Vector3(0f, 0.25f, -1.9f), new Vector3(1.7f, 0.14f, 0.1f), Cream);
    }

    /// A roadside fuel stop edged in neon: a flat canopy over two pumps, a lit kiosk and a tall sign with a bone on it.
    void AddFuelStop(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh solid = new(), glow = new();
        var half = s.Track.WidthMeters / 2f;
        float from = mark.fromMeters, to = Mathf.Max(mark.toMeters, from + 24f);
        var side = SideFor(s, from, to, 17f, from + 15f, 6.5f);
        AddLot(s, solid, side, from, to, 1f, 16f);
        Pose At(float m, float beyond) => RaceTrack.Offset(RouteScenery.Upright(s.Track, m), side * (half + beyond));

        // The canopy, beside the road and never over it, turned a little so its long side shows to a rider coming up.
        var roof = At((from + to) / 2f, 6.6f);
        roof.rotation *= Quaternion.Euler(0f, -side * 18f, 0f);
        foreach (var z in new[] { -3.4f, 3.4f })
        {
            solid.Box(roof, new Vector3(0f, (4.4f - RouteScenery.Deep) / 2f, z), new Vector3(0.45f, 4.4f + RouteScenery.Deep, 0.45f), Frame);
            glow.Box(roof, new Vector3(-side * 0.25f, 2.4f, z), new Vector3(0.08f, 3.8f, 0.12f), Cyan);
        }
        solid.Box(roof, new Vector3(0f, 4.95f, 0f), new Vector3(6.8f, 1.1f, 10f), Cream);
        solid.Box(roof, new Vector3(0f, 5.65f, 0f), new Vector3(5.6f, 0.3f, 8.6f), Pink);
        // A deep lit edge all round: cream like a light box, with a tube of neon above and below it.
        foreach (var (y, tall, proud, color) in new[] { (4.95f, 0.66f, 0.02f, TealLight), (5.42f, 0.26f, 0.05f, Pink), (4.5f, 0.2f, 0.05f, Cyan), (4.95f, 0.1f, 0.08f, Cream) })
        {
            foreach (var x in new[] { -3.4f - proud, 3.4f + proud }) glow.Box(roof, new Vector3(x, y, 0f), new Vector3(0.05f, tall, 10f + proud * 2f), color);
            foreach (var z in new[] { -5f - proud, 5f + proud }) glow.Box(roof, new Vector3(0f, y, z), new Vector3(6.8f + proud * 2f, tall, 0.05f), color);
        }
        foreach (var x in new[] { -1.8f, 1.8f })
            glow.Box(roof, new Vector3(x, 4.37f, 0f), new Vector3(0.6f, 0.05f, 8f), Lamp);

        // Two pumps on a kerbed island at the road side of the canopy, each with a lit face and a globe on top.
        var road = -side * 2.2f;
        solid.Box(roof, new Vector3(road, -0.15f, 0f), new Vector3(1.4f, 0.35f, 7f), Cream);
        foreach (var z in new[] { -2f, 2f })
        {
            solid.Box(roof, new Vector3(road, 1.1f, z), new Vector3(0.8f, 2.2f, 1f), Coral);
            solid.Box(roof, new Vector3(road, 0.1f, z), new Vector3(0.96f, 0.22f, 1.16f), Frame);
            glow.Box(roof, new Vector3(road, 1.55f, z - 0.53f), new Vector3(0.6f, 0.8f, 0.04f), Cream);
            glow.Box(roof, new Vector3(road - side * 0.43f, 1.55f, z), new Vector3(0.04f, 0.8f, 0.75f), Cream);
            solid.Box(roof, new Vector3(road, 2.3f, z), new Vector3(0.9f, 0.18f, 1.1f), Cream);
            glow.Prism(roof, new Vector3(road, 2.39f, z), new Vector3(road, 2.75f, z), 0.42f, 0.38f, 8, 0f, Gold, Lamp);
            glow.Prism(roof, new Vector3(road, 2.75f, z), new Vector3(road, 2.98f, z), 0.38f, 0.14f, 8, 0f, Gold, Lamp);
            // The hose, looped down the side that faces a rider coming up.
            Vector3[] hose = { new(road, 1.9f, z - 0.52f), new(road - 0.3f, 1.5f, z - 0.7f), new(road - 0.34f, 0.6f, z - 0.7f), new(road, 0.35f, z - 0.62f), new(road + 0.18f, 1f, z - 0.55f) };
            for (var i = 0; i + 1 < hose.Length; i++) solid.Bar(roof, hose[i], hose[i + 1], 0.11f, Tyre);
        }

        var kiosk = At(to - 3f, 13.2f);
        solid.Box(kiosk, new Vector3(0f, (3.2f - RouteScenery.Deep) / 2f, 0f), new Vector3(3.4f, 3.2f + RouteScenery.Deep, 6f), Teal);
        solid.Box(kiosk, new Vector3(0f, 3.45f, 0f), new Vector3(4f, 0.5f, 6.6f), Coral);
        var front = -side * 1.73f; // the face toward the road
        glow.Box(kiosk, new Vector3(front, 1.95f, 0.5f), new Vector3(0.05f, 1.6f, 4.2f), Gold);
        foreach (var z in new[] { -0.9f, 0.5f, 1.9f })
            solid.Box(kiosk, new Vector3(front, 1.95f, z), new Vector3(0.12f, 1.6f, 0.14f), Frame);
        glow.Box(kiosk, new Vector3(front, 1.1f, -2.3f), new Vector3(0.05f, 2.2f, 0.9f), Gold);
        glow.Box(kiosk, new Vector3(front - side * 0.3f, 3.45f, 0f), new Vector3(0.06f, 0.16f, 6.4f), Pink);

        // The sign stands first, facing the rider, so it is read from far off.
        var foot = At(from + 1f, 2.6f);
        var back = RouteScenery.Upright(s.Track, from - 30f).position - foot.position;
        back.y = 0f;
        var sign = new Pose(foot.position, Quaternion.LookRotation(back));
        // A rounded board on two posts, a bone in pink neon inside a cyan rim, with rocks and grass below.
        var grass = new System.Random(33);
        foreach (var x in new[] { -1.15f, 1.15f })
        {
            solid.Box(sign, new Vector3(x, (6f - RouteScenery.Deep) / 2f, -0.15f), new Vector3(0.3f, 6f + RouteScenery.Deep, 0.3f), Frame);
            solid.Prism(sign, new Vector3(x, -1f, 0.2f), new Vector3(x, 0.15f, 0.2f), 0.75f, 0.35f, 6, x, RockLight, Rock);
            Tuft(solid, sign.position + sign.rotation * new Vector3(x * 1.55f, -0.7f, 0.2f), 1.1f, 0.2f, 8, grass, Cactus, CactusLight);
        }
        Vector2[] board = { new(-1.45f, 5.7f), new(1.45f, 5.7f), new(1.95f, 6.2f), new(1.95f, 7.9f), new(1.45f, 8.4f), new(-1.45f, 8.4f), new(-1.95f, 7.9f), new(-1.95f, 6.2f) };
        Extrude(solid, sign, board, -0.3f, 0.04f, Frame);
        var middle = new Vector2(0f, 7.05f);
        for (var i = 0; i < board.Length; i++)
        {
            Vector2 a = Vector2.Lerp(board[i], middle, 0.08f), b = Vector2.Lerp(board[(i + 1) % board.Length], middle, 0.08f);
            glow.Bar(sign, new Vector3(a.x, a.y, 0.09f), new Vector3(b.x, b.y, 0.09f), 0.15f, Cyan);
        }
        AddBone(glow, sign, new Vector3(0f, 7.05f, 0.09f), 2.7f, Pink);

        s.Add(solid, "fuel stop", s.LandmarkGroup, s.Solid);
        s.Add(glow, "fuel stop lights", s.LandmarkGroup, s.Glow);
    }
}
