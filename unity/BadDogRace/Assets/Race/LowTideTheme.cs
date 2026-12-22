using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Low Tide: a seaside road in the morning, with white railings along the sea, beach huts and grass on the land side,
/// boats bobbing offshore, gulls wheeling overhead, and a lighthouse, a pier with a Ferris wheel, a tunnel through the
/// cliffs and a harbor crowd to look out for. The sea itself is part of the Route's model.
public class LowTideTheme : SceneryTheme
{
    static readonly Color32 White = Hex(0xF4F0E6), Shade = Hex(0xC9CCD6), Cream = Hex(0xEADFC8), Coral = Hex(0xE0605C),
        Red = Hex(0xC8413F), Teal = Hex(0x2E9AA2), Sun = Hex(0xF2BE4A), Rose = Hex(0xE88AA0), Navy = Hex(0x2C4474),
        Slate = Hex(0x4A5578), Wood = Hex(0x8A5E48), WoodDark = Hex(0x5E3C36), WoodLight = Hex(0xB48460),
        Rock = Hex(0x9A7E7A), RockLight = Hex(0xB39684), RockDark = Hex(0x83686E), RockDeep = Hex(0x6A5562),
        Turf = Hex(0x4F9060), TurfDark = Hex(0x3F7A54), Reed = Hex(0xA9BC68), ReedDark = Hex(0x6E9A52), Straw = Hex(0xCDC284),
        Glass = Hex(0x243A5E), Lamp = Hex(0xFFD08A), Beam = Hex(0xEDE6C0), Beak = Hex(0xE8943C), Tip = Hex(0x3A3E55);
    static readonly Color32[] Paints = { Coral, Teal, Sun, Rose, Navy };
    static Color32 Hex(int rgb) => RouteScenery.Hex(rgb);

    /// Sea level lies this far below the lowest road, as route-kit/sea_world.py builds it.
    const float SeaDrop = 3f;
    /// Seconds for the lighthouse beam and the Ferris wheel to go round.
    const float BeamTurn = 6f, WheelTurn = 40f;
    const float WheelRadius = 10f;
    const int Boats = 10;
    const float BoatSpacing = 70f;
    const int Gulls = 7;
    const float GullsBehind = 15f, GullsAhead = 90f;

    /// Seconds since the last frame. Tests set their own, to see things move.
    public Func<float> Delta = () => Time.deltaTime;

    class Wheel { public Transform turning; public Transform[] cars; }
    class Gull { public Transform body, left, right; public float home, across, height, circle, turning, phase; }

    RoadsideRoom room;
    Transform posts, huts, grass;
    float seaLevel, clock;
    readonly List<Wheel> wheels = new();
    readonly List<Transform> beams = new();
    /// Where the road runs, for telling land from water.
    (Vector2 at, Vector2 right)[] shore;
    readonly Stack<Transform> moored = new();
    readonly Dictionary<int, Transform> afloat = new();
    readonly Dictionary<int, Vector3?> moorings = new();
    /// The first boat slot the fleet is moored at.
    int nearest;
    Gull[] gulls = new Gull[0];
    readonly System.Random birds = new(23);
    bool placed;

    public override bool Knows(string type) => type is "lighthouse" or "pier-wheel" or "cliff-tunnel" or "crowd";

    public override bool ByStretch => true;

    public override bool NeedsSea => true;

    public override void Dress(RouteScenery s, float spacing)
    {
        room = new RoadsideRoom(s.Track);
        var samples = Mathf.CeilToInt(s.Track.Main.Length / 4f);
        shore = new (Vector2, Vector2)[samples + 1];
        seaLevel = float.MaxValue;
        for (var i = 0; i <= samples; i++)
        {
            var pose = s.Track.Main.PoseAt(Mathf.Min(i * 4f, s.Track.Main.Length));
            shore[i] = (SceneryStretches.Flat(pose.position), SceneryStretches.Flat(pose.rotation * Vector3.right).normalized);
            seaLevel = Mathf.Min(seaLevel, pose.position.y);
        }
        seaLevel -= SeaDrop;
        posts = s.Group("railings", hiddenByReducedMotion: true).transform;
        huts = s.Group("beach huts", hiddenByReducedMotion: true).transform;
        grass = s.Group("beach grass", hiddenByReducedMotion: true).transform;
        if (spacing > 0f)
        {
            var joints = RouteScenery.JointMeters(s.Track, spacing);
            // In stretches, so the camera skips the ones it can't see.
            var first = 0;
            for (var i = 1; i <= joints.Length; i++)
                if (i == joints.Length || (int)(joints[i] / RouteScenery.ChunkMeters) != (int)(joints[first] / RouteScenery.ChunkMeters))
                {
                    AddRoadside(s, joints, first, i, (int)(joints[first] / RouteScenery.ChunkMeters));
                    first = i;
                }
        }
        foreach (var mark in s.Landmarks)
            switch (mark.type)
            {
                case "lighthouse": AddLighthouse(s, mark.fromMeters); break;
                case "pier-wheel": AddPierWheel(s, mark.fromMeters); break;
                case "cliff-tunnel": AddTunnel(s, mark); break;
                case "crowd":
                    s.AddCrowd(mark, bothSides: true, simple: true, WoodLight, Teal, White, Coral);
                    AddBunting(s, mark);
                    break;
            }
        AddBoats(s);
        AddGulls(s);
    }

    public override void DressStretch(RouteScenery s, Stretch stretch) =>
        AddRoadside(s, s.Joints, stretch.FirstJoint, stretch.EndJoint, stretch.Index);

    public override void Step(RouteScenery s, float meters, bool reducedMotion)
    {
        var passed = reducedMotion ? 0f : Delta();
        clock += passed;
        var length = s.Track.Main.Length;
        var rider = s.Track.Closed ? Mathf.Repeat(meters, length) : Mathf.Clamp(meters, 0f, length);
        foreach (var beam in beams) beam.localRotation = Quaternion.Euler(0f, clock * 360f / BeamTurn % 360f, 0f);
        foreach (var wheel in wheels) Turn(wheel, clock * 360f / WheelTurn % 360f);
        Float(s, rider);
        if (!reducedMotion) Fly(s, rider); // hidden
    }

    static float Between(System.Random random, float low, float high) => Mathf.Lerp(low, high, (float)random.NextDouble());

    static readonly Pose Here = new(Vector3.zero, Quaternion.identity);

    // ------------------------------------------------------------ the roadside

    void AddRoadside(RouteScenery s, float[] joints, int first, int end, int stretch)
    {
        SceneryMesh post = new(), rail = new(), hut = new(), tuft = new();
        var track = s.Track;
        var half = track.WidthMeters / 2f;
        // White railings along the sea, left out where a tight turn would put them on the road.
        bool Edge(float meters, out Pose place)
        {
            place = RaceTrack.Offset(RouteScenery.Upright(track, meters), s.Sea * (half + 0.35f));
            return !RouteScenery.OnRoad(track, place.position, meters, half + 0.1f);
        }
        for (var i = first; i < end; i++)
        {
            if (!Edge(joints[i], out var here)) continue;
            post.Box(here, new Vector3(0f, -0.25f, 0f), new Vector3(0.14f, 2.5f, 0.14f), White);
            if (i + 1 >= joints.Length && !track.Closed) continue;
            if (!Edge(joints[(i + 1) % joints.Length], out var next)) continue;
            foreach (var height in new[] { 0.9f, 0.5f })
            {
                Vector3 a = here.position + Vector3.up * height, b = next.position + Vector3.up * height, up = Vector3.up * 0.1f;
                var inward = here.rotation * Vector3.right * -s.Sea;
                rail.Facing(a, a + up, b + up, b, inward, White);
                rail.Facing(a, a + up, b + up, b, -inward, Shade);
            }
        }
        var random = new System.Random(1825 + stretch); // the same beach every ride
        foreach (var place in room.Beside(joints, first, end, s.Landmarks, s.Traps, random, new Vector2(1.3f, 1.6f), new Vector2(0.5f, 2.4f)))
        {
            if (place.side == s.Sea) continue; // the view over the water stays open
            var choice = random.Next(10);
            if (choice < 3) AddHut(hut, place.pose, place.side, random);
            else if (choice < 9) AddGrass(tuft, place.pose, place.radius, random);
        }
        s.Add(post, "posts", posts, s.Solid);
        s.Add(rail, "rails", posts, s.Solid);
        s.Add(hut, "huts", huts, s.Solid);
        s.Add(tuft, "grass", grass, s.Solid);
    }

    /// A striped beach hut with its door to the road.
    static void AddHut(SceneryMesh mesh, Pose at, float side, System.Random random)
    {
        var paint = Paints[random.Next(Paints.Length)];
        var front = -side; // toward the road, along local x
        const float deep = 1.7f, wide = 2f, deck = -0.45f, eaves = deck + 1.9f, ridge = deck + 2.85f;
        Vector3 P(float x, float y, float z) => at.position + at.rotation * new Vector3(x * front, y, z);
        Vector3 toRoad = at.rotation * new Vector3(front, 0f, 0f), along = at.rotation * Vector3.forward;
        mesh.Box(at, new Vector3(0f, (deck - RouteScenery.Deep) / 2f, 0f), new Vector3(deep + 0.5f, deck + RouteScenery.Deep, wide + 0.3f), WoodDark);
        // Upright stripes on every wall.
        for (var i = 0; i < 5; i++)
        {
            var color = i % 2 == 0 ? paint : White;
            float a = -wide / 2f + i * wide / 5f, b = a + wide / 5f, c = -deep / 2f + i * deep / 5f, d = c + deep / 5f;
            mesh.Facing(P(deep / 2f, deck, a), P(deep / 2f, eaves, a), P(deep / 2f, eaves, b), P(deep / 2f, deck, b), toRoad, color);
            mesh.Facing(P(-deep / 2f, deck, a), P(-deep / 2f, eaves, a), P(-deep / 2f, eaves, b), P(-deep / 2f, deck, b), -toRoad, color);
            foreach (var end in new[] { -1f, 1f })
                mesh.Facing(P(c, deck, end * wide / 2f), P(c, eaves, end * wide / 2f), P(d, eaves, end * wide / 2f), P(d, deck, end * wide / 2f), along * end, color);
        }
        foreach (var x in new[] { -deep / 2f, deep / 2f })
        {
            var way = x > 0f ? toRoad : -toRoad;
            var a = P(x, eaves, -wide / 2f);
            var b = P(x, eaves, wide / 2f);
            var top = P(x, ridge, 0f);
            mesh.Facing(a, top, top, b, way, White);
        }
        foreach (var end in new[] { -1f, 1f })
            mesh.Facing(P(-deep / 2f - 0.15f, ridge + 0.06f, 0f), P(deep / 2f + 0.25f, ridge + 0.06f, 0f),
                P(deep / 2f + 0.25f, eaves - 0.08f, end * (wide / 2f + 0.22f)), P(-deep / 2f - 0.15f, eaves - 0.08f, end * (wide / 2f + 0.22f)),
                Vector3.up + along * end, paint);
        mesh.Box(at, new Vector3(front * (deep / 2f + 0.02f), deck + 0.75f, 0f), new Vector3(0.06f, 1.5f, 0.75f), Slate);
        mesh.Box(at, new Vector3(front * (deep / 2f + 0.06f), deck + 0.75f, 0.2f), new Vector3(0.05f, 0.1f, 0.1f), Sun);
    }

    static void AddGrass(SceneryMesh mesh, Pose at, float radius, System.Random random)
    {
        Vector3 P(Vector3 p) => at.position + at.rotation * p;
        for (var i = 0; i < 11; i++)
        {
            var root = new Vector3(Between(random, -radius, radius) * 0.6f, -1f, Between(random, -radius, radius) * 0.6f);
            var a = Between(random, 0f, 6.28f);
            var side = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)) * 0.09f;
            var tip = P(root + new Vector3(side.z * 2.5f, Between(random, 0.8f, 1.55f), -side.x * 2.5f));
            var color = i % 3 == 0 ? Straw : i % 3 == 1 ? Reed : ReedDark;
            Vector3 left = P(root - side), right = P(root + side);
            mesh.Triangle(left, tip, right, color);
            mesh.Triangle(right, tip, left, color);
        }
        if (random.Next(3) != 0) return;
        var bloom = random.Next(2) == 0 ? Rose : White;
        for (var i = 0; i < 3; i++)
        {
            var spot = new Vector3(Between(random, -radius, radius) * 0.6f, -0.3f, Between(random, -radius, radius) * 0.6f);
            mesh.Cone(at, spot, 0.14f, 0.14f, i, bloom);
            mesh.Prism(at, spot + Vector3.down * 0.7f, spot, 0.02f, 0.02f, 3, 0f, ReedDark, ReedDark);
        }
    }

    // ------------------------------------------------------------ landmarks

    /// A red and white lighthouse on a rock beside the road, its keeper's cottage and a beam that sweeps far overhead.
    void AddLighthouse(RouteScenery s, float meters)
    {
        SceneryMesh tower = new(), lantern = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        // Inland where there is room for it.
        float side = -s.Sea;
        Vector3 Spot(float out_, float along) => new Vector3(side * out_, 0f, along);
        bool Room(float out_, float along, float radius) =>
            room.For(SceneryStretches.Flat(pose.position + pose.rotation * Spot(out_, along)), radius);
        var away = half + 7f;
        if (!Room(away, 0f, 4.2f)) side = s.Sea;
        var at = new Pose(pose.position + pose.rotation * Spot(away, 0f), pose.rotation);

        tower.Prism(at, Vector3.down * RouteScenery.Deep * 3f, Vector3.up * 0.2f, 4.6f, 3.9f, 9, 0.3f, Rock, RockDark);
        tower.Prism(at, Vector3.up * 0.2f, Vector3.up * 1.1f, 3.9f, 2.9f, 9, 0.3f, RockLight, Rock);
        const float foot = 1.1f, band = 2.3f;
        const int bands = 5;
        for (var i = 0; i < bands; i++)
        {
            float low = Mathf.Lerp(2.2f, 1.35f, (float)i / bands), high = Mathf.Lerp(2.2f, 1.35f, (i + 1f) / bands);
            tower.Prism(at, Vector3.up * (foot + i * band), Vector3.up * (foot + (i + 1) * band), low, high, 10, 0f,
                i % 2 == 0 ? Red : White, i % 2 == 0 ? Red : Cream);
        }
        const float top = foot + bands * band;
        tower.Prism(at, Vector3.up * top, Vector3.up * (top + 0.35f), 2.1f, 2.1f, 10, 0f, Slate, Navy);
        for (var i = 0; i < 10; i++)
        {
            var a = i * 0.628f;
            tower.Box(at, new Vector3(Mathf.Cos(a) * 1.95f, top + 0.75f, Mathf.Sin(a) * 1.95f), new Vector3(0.12f, 0.8f, 0.12f), Navy);
        }
        lantern.Prism(at, Vector3.up * (top + 0.35f), Vector3.up * (top + 1.9f), 1.15f, 1.15f, 8, 0f, Lamp, Lamp);
        tower.Prism(at, Vector3.up * (top + 1.9f), Vector3.up * (top + 2.2f), 1.55f, 1.55f, 8, 0f, Navy, Slate);
        tower.Cone(at, Vector3.up * (top + 2.2f), 1.5f, 1.4f, 0f, Red);
        tower.Box(at, new Vector3(0f, top + 3.9f, 0f), new Vector3(0.12f, 0.8f, 0.12f), Navy);
        // A door and windows on the faces a rider sees.
        foreach (var (y, radius, size) in new[] { (foot + 0.8f, 2.14f, 1.5f), (foot + 4.4f, 1.87f, 0.7f), (foot + 8.8f, 1.52f, 0.7f) })
        {
            tower.Box(at, new Vector3(-side * radius, y, 0f), new Vector3(0.15f, size, 0.65f), Glass);
            tower.Box(at, new Vector3(0f, y, -radius), new Vector3(0.65f, size, 0.15f), Glass);
        }
        foreach (var along in new[] { 8f, -8f })
            if (Room(away + 1.5f, along, 3.4f))
            {
                AddCottage(tower, new Pose(pose.position + pose.rotation * Spot(away + 1.5f, along), pose.rotation), side);
                break;
            }

        var sweep = s.Group("beam", parent: s.LandmarkGroup);
        sweep.transform.SetPositionAndRotation(at.position + Vector3.up * (top + 1.1f), Quaternion.identity);
        var turning = s.Group("sweep", parent: sweep.transform).transform;
        beams.Add(turning);
        // Three thin rays spreading from the lantern, the sky showing between them: pale and steady, so nothing flashes.
        var beam = new SceneryMesh();
        const float reach = 15f;
        foreach (var spread in new[] { -1f, 0f, 1f })
        {
            Vector3 near = new(spread * 0.2f, 0f, 1.1f), far = new(spread * 1.9f, 0f, reach - Mathf.Abs(spread) * 2f);
            Vector3 across = Vector3.right * 0.34f, up = Vector3.up * 0.3f;
            beam.Facing(near + up * 0.3f, near + across * 0.2f, far + across, far + up, new Vector3(1f, 1f, 0f), Beam);
            beam.Facing(near - across * 0.2f, near + up * 0.3f, far + up, far - across, new Vector3(-1f, 1f, 0f), Beam);
            beam.Facing(near - across * 0.2f, near + across * 0.2f, far + across, far - across, Vector3.down, Beam);
        }
        s.Add(beam, "beam", turning, s.Paint(0.7f));

        s.Add(tower, "lighthouse", s.LandmarkGroup, s.Solid);
        s.Add(lantern, "lantern", s.LandmarkGroup, s.Glow);
    }

    /// A whitewashed cottage with a red roof.
    static void AddCottage(SceneryMesh mesh, Pose at, float side)
    {
        const float deep = 3.6f, wide = 4.6f, eaves = 2.6f, ridge = 4.2f;
        Vector3 P(float x, float y, float z) => at.position + at.rotation * new Vector3(x, y, z);
        Vector3 across = at.rotation * Vector3.right, along = at.rotation * Vector3.forward;
        mesh.Box(at, new Vector3(0f, (eaves - RouteScenery.Deep) / 2f, 0f), new Vector3(deep, eaves + RouteScenery.Deep, wide), White);
        foreach (var x in new[] { -1f, 1f })
            mesh.Facing(P(0f, ridge, -wide / 2f - 0.2f), P(0f, ridge, wide / 2f + 0.2f),
                P(x * (deep / 2f + 0.3f), eaves - 0.1f, wide / 2f + 0.2f), P(x * (deep / 2f + 0.3f), eaves - 0.1f, -wide / 2f - 0.2f),
                Vector3.up + across * x, Red);
        foreach (var z in new[] { -1f, 1f })
        {
            var top = P(0f, ridge, z * wide / 2f);
            mesh.Facing(P(-deep / 2f, eaves, z * wide / 2f), top, top, P(deep / 2f, eaves, z * wide / 2f), along * z, Cream);
        }
        foreach (var z in new[] { -1.3f, 1.3f })
        {
            mesh.Box(at, new Vector3(-side * (deep / 2f + 0.03f), 1.35f, z), new Vector3(0.08f, 0.8f, 0.8f), Glass);
            mesh.Box(at, new Vector3(z * 0.7f, 1.35f, -wide / 2f - 0.03f), new Vector3(0.8f, 0.8f, 0.08f), Glass);
        }
        mesh.Box(at, new Vector3(-side * (deep / 2f + 0.03f), 0.75f, 0f), new Vector3(0.08f, 1.5f, 0.8f), Teal);
        mesh.Box(at, new Vector3(0f, ridge + 0.1f, wide * 0.28f), new Vector3(0.55f, 1.1f, 0.55f), RockDark);
    }

    /// Poles behind the crowd with strings of little flags between them and across the road, high overhead.
    static void AddBunting(RouteScenery s, RouteScenery.Landmark mark)
    {
        var mesh = new SceneryMesh();
        var half = s.Track.WidthMeters / 2f;
        const float tall = 7.9f;
        var spans = Mathf.Max(1, Mathf.RoundToInt((mark.toMeters - mark.fromMeters) / 10f));
        Vector3 Top(int i, float side) => RaceTrack.Offset(RouteScenery.Upright(s.Track, mark.fromMeters + i * (mark.toMeters - mark.fromMeters) / spans),
            side * (half + 3f)).position + Vector3.up * tall;
        void String(Vector3 from, Vector3 to, int first)
        {
            const int flags = 12;
            Vector3 At(float t) => Vector3.Lerp(from, to, t) + Vector3.down * 2.4f * t * (1f - t); // sagging
            for (var i = 0; i < flags; i++)
            {
                Vector3 a = At((float)i / flags), b = At((i + 1f) / flags);
                mesh.Bar(Here, a, b, 0.05f, Slate);
                var tip = (a + b) / 2f + Vector3.down * 0.6f;
                var color = (first + i) % 3 == 0 ? White : Paints[(first + i) % (Paints.Length - 1)];
                Sail(mesh, Vector3.Lerp(a, b, 0.1f), Vector3.Lerp(a, b, 0.9f), tip, color);
            }
        }
        for (var i = 0; i <= spans; i++)
        {
            foreach (var side in new[] { -1f, 1f })
            {
                var top = Top(i, side);
                mesh.Box(new Pose(top, Quaternion.identity), new Vector3(0f, -(tall + 1f) / 2f, 0f), new Vector3(0.16f, tall + 1f, 0.16f), White);
                if (i < spans) String(top, Top(i + 1, side), i);
            }
            String(Top(i, -1f), Top(i, 1f), i + 1);
        }
        s.Add(mesh, "bunting", s.LandmarkGroup, s.Solid);
    }

    /// A boardwalk out over the water with a slowly turning Ferris wheel at the end of it.
    void AddPierWheel(RouteScenery s, float meters)
    {
        SceneryMesh pier = new(), lamps = new();
        var pose = RouteScenery.Upright(s.Track, meters);
        var half = s.Track.WidthMeters / 2f;
        float side = s.Sea;
        const float deck = -0.3f, start = 2.6f, centre = 19f, end = 31f;
        var down = seaLevel - 2.5f - pose.position.y; // the sea bed
        // Across is measured out from the road's edge.
        Vector3 P(float out_, float y, float along) => new Vector3(side * (half + out_), y, along);
        void Deck(float from, float to, float wide)
        {
            var planks = Mathf.RoundToInt((to - from) / 1.6f);
            var each = (to - from) / planks;
            for (var i = 0; i < planks; i++)
                pier.Box(pose, P(from + (i + 0.5f) * each, deck - 0.2f, 0f), new Vector3(each, 0.4f, wide), i % 2 == 0 ? WoodLight : Wood);
            for (var out_ = from + 0.5f; out_ <= to; out_ += (to - from - 0.6f) / Mathf.Ceil((to - from) / 6f))
                foreach (var z in new[] { -wide / 2f + 0.4f, wide / 2f - 0.4f })
                {
                    pier.Prism(pose, P(out_, down, z), P(out_, deck - 0.4f, z), 0.32f, 0.28f, 5, 0f, WoodDark, Wood);
                    pier.Box(pose, P(out_, deck + 0.55f, z), new Vector3(0.14f, 1.1f, 0.14f), White);
                }
            foreach (var z in new[] { -wide / 2f + 0.4f, wide / 2f - 0.4f })
            {
                pier.Bar(pose, P(from, deck + 1.05f, z), P(to, deck + 1.05f, z), 0.1f, White);
                pier.Bar(pose, P(from, deck - 1.4f, z), P(to, deck - 1.4f, z), 0.22f, WoodDark);
            }
        }
        Deck(start, centre - 8f, 4.4f);
        Deck(centre - 8f, end, 10f);

        // The wheel faces a rider on the way in.
        var hub = P(centre, deck + WheelRadius + 2.2f, 0f);
        var hubAt = pose.position + pose.rotation * hub;
        var rider = RouteScenery.Upright(s.Track, meters - 55f).position;
        var face = Quaternion.LookRotation(Vector3.ProjectOnPlane(rider - hubAt, Vector3.up).normalized, Vector3.up);
        var frame = new Pose(hubAt, face);
        var foot = hubAt.y - (pose.position.y + deck);
        foreach (var z in new[] { -1.3f, 1.3f })
        {
            foreach (var x in new[] { -1f, 1f }) pier.Bar(frame, new Vector3(x * 4.6f, -foot, z * 1.6f), new Vector3(0f, 0f, z), 0.6f, White);
            pier.Bar(frame, new Vector3(-2.3f, -foot / 2f, z * 1.3f), new Vector3(2.3f, -foot / 2f, z * 1.3f), 0.35f, Shade);
        }
        pier.Bar(frame, new Vector3(0f, 0f, -1.5f), new Vector3(0f, 0f, 1.5f), 0.7f, Coral);

        // A striped ticket kiosk beside the wheel.
        for (var i = 0; i < 6; i++)
            pier.Box(pose, P(end - 2f, deck + 1.1f, -3.5f + i * 0.36f), new Vector3(2f, 2.2f, 0.36f), i % 2 == 0 ? Coral : White);
        pier.Cone(pose, P(end - 2f, deck + 2.2f, -2.6f), 1.8f, 1.5f, 0f, Sun);
        foreach (var out_ in new[] { start + 1f, centre - 9f })
            foreach (var z in new[] { -1.8f, 1.8f })
            {
                pier.Box(pose, P(out_, deck + 1.5f, z), new Vector3(0.12f, 3f, 0.12f), Navy);
                lamps.Box(pose, P(out_, deck + 3.15f, z), new Vector3(0.34f, 0.34f, 0.34f), Lamp);
            }

        var holder = s.Group("ferris wheel", parent: s.LandmarkGroup).transform;
        holder.SetPositionAndRotation(hubAt, face);
        var turning = s.Group("rim", parent: holder).transform;
        SceneryMesh rim = new(), bulbs = new();
        const int spokes = 8, segments = 24;
        for (var i = 0; i < segments; i++)
        {
            Vector3 On(int k, float radius, float z) => new Vector3(Mathf.Cos(k * 2f * Mathf.PI / segments), Mathf.Sin(k * 2f * Mathf.PI / segments)) * radius + Vector3.forward * z;
            foreach (var z in new[] { -0.7f, 0.7f })
            {
                rim.Bar(Here, On(i, WheelRadius, z), On(i + 1, WheelRadius, z), 0.38f, Navy);
                rim.Bar(Here, On(i, WheelRadius * 0.72f, z), On(i + 1, WheelRadius * 0.72f, z), 0.18f, Slate);
                if (i % (segments / spokes) == 0) rim.Bar(Here, Vector3.forward * z, On(i, WheelRadius, z), 0.24f, Navy);
            }
            bulbs.Disc(Here, On(i, WheelRadius, 0.92f), 0.2f, 6, Lamp);
        }
        rim.Disc(Here, Vector3.forward * 1.55f, 1.3f, 12, Sun);
        s.Add(rim, "wheel", turning, s.Solid);
        s.Add(bulbs, "wheel lamps", turning, s.Glow);
        var cars = new Transform[spokes];
        for (var i = 0; i < spokes; i++)
        {
            cars[i] = s.Group("car " + i, parent: holder).transform;
            var car = new SceneryMesh();
            var paint = Paints[i % (Paints.Length - 1)];
            car.Box(Here, new Vector3(0f, -0.5f, 0f), new Vector3(0.12f, 1f, 0.12f), Navy);
            car.Cone(Here, new Vector3(0f, -1.2f, 0f), 1.25f, 0.65f, 0.52f, White);
            car.Box(Here, new Vector3(0f, -2f, 0f), new Vector3(1.7f, 1.1f, 1.5f), paint);
            car.Box(Here, new Vector3(0f, -1.4f, 0f), new Vector3(1.4f, 0.35f, 1.2f), Glass);
            s.Add(car, "gondola", cars[i], s.Solid);
        }
        var wheel = new Wheel { turning = turning, cars = cars };
        wheels.Add(wheel);
        Turn(wheel, 0f);

        s.Add(pier, "pier", s.LandmarkGroup, s.Solid);
        s.Add(lamps, "pier lamps", s.LandmarkGroup, s.Glow);
    }

    static void Turn(Wheel wheel, float degrees)
    {
        wheel.turning.localRotation = Quaternion.Euler(0f, 0f, degrees);
        for (var i = 0; i < wheel.cars.Length; i++)
            wheel.cars[i].localPosition = Quaternion.Euler(0f, 0f, degrees + i * 360f / wheel.cars.Length) * Vector3.right * WheelRadius;
    }

    /// A tunnel through a shoulder of the cliff, following the road, with openings that look out to sea.
    static void AddTunnel(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh rock = new(), lamps = new();
        var track = s.Track;
        float sea = s.Sea, wall = track.WidthMeters / 2f + 1.1f;
        var sections = Mathf.Max(2, Mathf.RoundToInt((mark.toMeters - mark.fromMeters) / 2f));
        var step = (mark.toMeters - mark.fromMeters) / sections;
        const float sill = 1.1f, lintel = 4.7f, deep = -9f;
        // Cross-sections as though the sea were on the right; (across, up). The same count inside and out.
        Vector2[] inner =
        {
            new(-wall, -1f), new(-wall, sill), new(-wall, lintel), new(-wall * 0.76f, 6.8f), new(0f, 7.5f),
            new(wall * 0.76f, 6.8f), new(wall, lintel), new(wall, sill), new(wall, -1f),
        };
        Vector2[] outer =
        {
            new(-wall - 7f, deep), new(-wall - 5.6f, 3.4f), new(-wall - 4f, 7.6f), new(-wall - 1f, 10.6f), new(-0.5f, 11.8f),
            new(wall + 0.4f, 9.4f), new(wall + 1.3f, lintel), new(wall + 1.3f, sill), new(wall + 2.6f, deep),
        };
        var spans = inner.Length - 1;
        const int opening = 6; // the span of the sea-side wall between sill and lintel
        var rough = new System.Random(Mathf.RoundToInt(mark.fromMeters));
        var inside = new Vector3[sections + 1, inner.Length];
        var outside = new Vector3[sections + 1, inner.Length];
        var poses = new Pose[sections + 1];
        for (var i = 0; i <= sections; i++)
        {
            poses[i] = RouteScenery.Upright(track, mark.fromMeters + i * step);
            for (var k = 0; k < inner.Length; k++)
            {
                Vector3 Place(Vector2 p) => poses[i].position + poses[i].rotation * new Vector3(p.x * sea, p.y, 0f);
                inside[i, k] = Place(inner[k]);
                // Knocked about, except round the openings and the feet.
                var jolt = k is 0 or 6 or 7 or 8 ? Vector2.zero : new Vector2(Between(rough, -1.3f, 1.3f), Between(rough, -1f, 2.2f));
                outside[i, k] = Place(outer[k] + jolt);
            }
        }
        // Six meters of window, four of pillar, and solid at both ends.
        bool Open(int i) => i > 1 && i < sections - 2 && Mathf.Repeat((i + 0.5f) * step, 10f) >= 4f;
        var stone = new[] { Rock, Rock, RockLight, RockDark, RockDark, RockLight, Rock, RockDeep };
        for (var i = 0; i < sections; i++)
        {
            var across = poses[i].rotation * Vector3.right * sea;
            var forward = poses[i].rotation * Vector3.forward;
            var axis = (poses[i].position + poses[i + 1].position) / 2f + Vector3.up * 2.5f;
            // The rock changes tone every 5 m, so even a fast rider passes fewer than three bands a second.
            var dark = (int)(i * step / 5f) % 2 == 1;
            for (var k = 0; k < spans; k++)
            {
                if (k == opening && Open(i)) continue;
                Vector3 a = inside[i, k], b = inside[i, k + 1], c = inside[i + 1, k + 1], d = inside[i + 1, k];
                rock.Facing(a, b, c, d, axis - (a + c) / 2f, k is 0 or 1 or 6 or 7 ? (dark ? Rock : RockLight) : (dark ? RockDark : Rock));
                Vector3 e = outside[i, k], f = outside[i, k + 1], g = outside[i + 1, k + 1], h = outside[i + 1, k];
                var color = k is 3 or 4 ? (i % 3 == 0 ? TurfDark : Turf) : stone[(k + (i / 2) % 3) % stone.Length];
                rock.Facing(e, f, g, h, (e + g) / 2f - axis, color);
            }
            if (!Open(i)) continue;
            // The sill, the lintel and, where a pillar begins or ends, its side.
            rock.Facing(inside[i, 7], outside[i, 7], outside[i + 1, 7], inside[i + 1, 7], Vector3.up, RockLight);
            rock.Facing(inside[i, 6], outside[i, 6], outside[i + 1, 6], inside[i + 1, 6], Vector3.down, RockDark);
            if (!Open(i - 1)) rock.Facing(inside[i, 6], outside[i, 6], outside[i, 7], inside[i, 7], forward, RockDeep);
            if (!Open(i + 1)) rock.Facing(inside[i + 1, 6], outside[i + 1, 6], outside[i + 1, 7], inside[i + 1, 7], -forward, RockDeep);
        }
        // Boulders and turf break up its outline, inland and on top, clear of both mouths.
        for (var i = 2; i <= sections - 2; i += 2)
        {
            var x = Between(rough, -wall - 6f, wall * 0.4f);
            var top = x < -wall ? Between(rough, 3f, 8f) : Between(rough, 9.5f, 11f);
            if (x < -wall) x -= 1f;
            var size = Between(rough, 1.2f, 2.4f);
            rock.Prism(poses[i], new Vector3(x * sea, top - 1.5f, 0f), new Vector3(x * sea, top + size, 0f), size, size * 0.45f, 6, i,
                stone[i % stone.Length], stone[(i + 3) % stone.Length]);
            rock.Clump(poses[i], new Vector3(x * sea, top + size, 0f), size * 0.6f, i, i % 4 == 0 ? Turf : TurfDark);
        }
        // The rock face round each mouth, broken into ledges, with a ring of pale stones and turf along its brow.
        foreach (var (i, way) in new[] { (0, -1f), (sections, 1f) })
        {
            var forward = poses[i].rotation * Vector3.forward * way;
            var middle = new Vector3[inner.Length];
            for (var k = 0; k < inner.Length; k++)
                middle[k] = Vector3.Lerp(inside[i, k], outside[i, k], Between(rough, 0.4f, 0.65f))
                    + forward * (k is 0 or 8 ? 0f : Between(rough, -0.2f, 1.1f));
            for (var k = 0; k < spans; k++)
            {
                rock.Facing(inside[i, k], middle[k], middle[k + 1], inside[i, k + 1], forward, k % 2 == 0 ? Rock : RockDark);
                rock.Facing(middle[k], outside[i, k], outside[i, k + 1], middle[k + 1], forward, stone[(k + 2) % stone.Length]);
            }
            for (var k = 1; k < spans - 1; k++)
                rock.Bar(Here, inside[i, k] + forward * 0.15f, inside[i, k + 1] + forward * 0.15f, 0.55f, k % 2 == 0 ? Cream : White);
            for (var k = 2; k <= 5; k++)
                rock.Clump(Here, outside[i, k] - forward * 0.3f, Between(rough, 0.9f, 1.6f), k, k % 2 == 0 ? Turf : TurfDark);
        }
        // Lamps on the inland wall, one every 10 m.
        for (var m = mark.fromMeters + 5f; m < mark.toMeters; m += 10f)
        {
            var pose = RouteScenery.Upright(track, m);
            lamps.Box(pose, new Vector3(-sea * (wall - 0.1f), 3.8f, 0f), new Vector3(0.18f, 0.35f, 0.6f), Lamp);
        }
        s.Add(rock, "cliff tunnel", s.LandmarkGroup, s.Solid);
        s.Add(lamps, "tunnel lamps", s.LandmarkGroup, s.Glow);
    }

    // ------------------------------------------------------------ boats

    void AddBoats(RouteScenery s)
    {
        var fleet = s.Group("boats").transform;
        moored.Clear();
        afloat.Clear();
        moorings.Clear();
        nearest = int.MinValue;
        var shapes = new System.Random(7);
        for (var i = 0; i < Boats; i++)
        {
            var holder = s.Group("boat " + i, parent: fleet).transform;
            var boat = new SceneryMesh();
            var paint = Paints[i % Paints.Length];
            Hull(boat, paint);
            boat.Box(Here, new Vector3(0f, 4.6f, 0.3f), new Vector3(0.22f, 8f, 0.22f), WoodDark);
            var sail = shapes.Next(3) == 0 ? Coral : White;
            Sail(boat, new Vector3(0f, 8.5f, 0.15f), new Vector3(0f, 1.8f, 0.15f), new Vector3(0f, 1.8f, -3.2f), sail);
            Sail(boat, new Vector3(0f, 7.4f, 0.55f), new Vector3(0f, 1.9f, 3.8f), new Vector3(0f, 1.9f, 0.55f), shapes.Next(2) == 0 ? Cream : White);
            s.Add(boat, "boat", holder, s.Solid);
            Stow(holder);
        }
    }

    /// Puts a boat away, far under the ground, until there is a mooring for it.
    void Stow(Transform boat)
    {
        boat.position = Vector3.down * 200f;
        boat.gameObject.SetActive(false);
        moored.Push(boat);
    }

    static void Hull(SceneryMesh mesh, Color32 paint)
    {
        // Deck outline from the stern round to the bow, and the keel under it.
        Vector3[] deck = { new(-1f, 1.1f, -3f), new(-1.5f, 1.1f, -0.5f), new(-1f, 1.2f, 2.4f), new(0f, 1.4f, 4.2f), new(1f, 1.2f, 2.4f), new(1.5f, 1.1f, -0.5f), new(1f, 1.1f, -3f) };
        for (var i = 0; i < deck.Length; i++)
        {
            Vector3 a = deck[i], b = deck[(i + 1) % deck.Length];
            var low = new Vector3(0.55f, -0.3f, 0.85f);
            mesh.Facing(a, b, Vector3.Scale(b, low), Vector3.Scale(a, low), (a + b) / 2f, paint);
            var rail = Vector3.up * 0.25f;
            mesh.Facing(a, a + rail, b + rail, b, (a + b) / 2f, White);
            mesh.Facing(a, b, new Vector3(0f, 1.1f, 0f), new Vector3(0f, 1.1f, 0f), Vector3.up, WoodLight);
        }
    }

    static void Sail(SceneryMesh mesh, Vector3 a, Vector3 b, Vector3 c, Color32 color)
    {
        mesh.Triangle(a, b, c, color);
        mesh.Triangle(c, b, a, color);
    }

    /// Where the boat of a slot lies: out on the water, well away from every part of the road. Null where there is no water.
    Vector3? Mooring(RouteScenery s, int slot)
    {
        if (moorings.TryGetValue(slot, out var found)) return found;
        var random = new System.Random(4100 + slot);
        for (var tries = 0; tries < 6 && found == null; tries++)
        {
            var meters = slot * BoatSpacing + Between(random, -25f, 25f);
            meters = s.Track.Closed ? Mathf.Repeat(meters, s.Track.Main.Length) : Mathf.Clamp(meters, 0f, s.Track.Main.Length);
            var spot = RaceTrack.Offset(RouteScenery.Upright(s.Track, meters), s.Sea * Between(random, 45f, 120f)).position;
            var flat = SceneryStretches.Flat(spot);
            var road = shore[0];
            foreach (var sample in shore)
                if ((sample.at - flat).sqrMagnitude < (road.at - flat).sqrMagnitude) road = sample;
            if ((road.at - flat).magnitude > 40f && Vector2.Dot(flat - road.at, road.right) * s.Sea > 0f)
                found = new Vector3(spot.x, seaLevel, spot.z);
        }
        return moorings[slot] = found;
    }

    /// Keeps a boat at each mooring round the rider, bobbing.
    void Float(RouteScenery s, float rider)
    {
        var first = Mathf.FloorToInt(rider / BoatSpacing) - 2;
        if (first != nearest) Moor(s, nearest = first);
        foreach (var (slot, boat) in afloat)
        {
            var swell = clock * 1.5f + slot * 1.7f;
            boat.SetPositionAndRotation(moorings[slot].Value + Vector3.up * 0.22f * Mathf.Sin(swell),
                Quaternion.Euler(2.5f * Mathf.Sin(swell * 0.7f), slot * 67f % 360f, 4f * Mathf.Cos(swell)));
        }
    }

    /// Hands the boats round to the moorings from slot `first` on. Only needed when the rider reaches the next slot.
    void Moor(RouteScenery s, int first)
    {
        var slots = Mathf.Max(1, Mathf.FloorToInt(s.Track.Main.Length / BoatSpacing));
        var wanted = new HashSet<int>();
        for (var i = first; i < first + Boats; i++)
            if (s.Track.Closed) wanted.Add((i % slots + slots) % slots);
            else if (i >= 0 && i <= slots) wanted.Add(i);
        foreach (var slot in afloat.Keys.Where(slot => !wanted.Contains(slot)).ToArray())
        {
            Stow(afloat[slot]);
            afloat.Remove(slot);
        }
        foreach (var slot in wanted)
        {
            if (afloat.ContainsKey(slot) || Mooring(s, slot) == null || moored.Count == 0) continue;
            var boat = afloat[slot] = moored.Pop();
            boat.gameObject.SetActive(true);
        }
    }

    // ------------------------------------------------------------ gulls

    void AddGulls(RouteScenery s)
    {
        placed = false;
        var flock = s.Group("gulls", hiddenByReducedMotion: true).transform;
        // A Route without a roadside has no gulls over it either.
        gulls = new Gull[s.Joints.Length > 0 ? Gulls : 0];
        for (var i = 0; i < gulls.Length; i++)
        {
            var gull = new Gull { body = s.Group("gull " + i, parent: flock).transform, phase = Between(birds, 0f, 6.28f) };
            var body = new SceneryMesh();
            body.Box(Here, Vector3.zero, new Vector3(0.28f, 0.24f, 0.8f), White);
            body.Box(Here, new Vector3(0f, 0.08f, 0.45f), new Vector3(0.22f, 0.22f, 0.24f), White);
            body.Box(Here, new Vector3(0f, 0.04f, 0.65f), new Vector3(0.08f, 0.07f, 0.2f), Beak);
            Sail(body, new Vector3(-0.28f, 0f, -0.62f), new Vector3(0f, 0.02f, -0.25f), new Vector3(0.28f, 0f, -0.62f), Shade);
            s.Add(body, "gull", gull.body, s.Solid);
            foreach (var side in new[] { -1f, 1f })
            {
                var pivot = s.Group("wing", parent: gull.body).transform;
                var wing = new SceneryMesh();
                Sail(wing, new Vector3(0f, 0f, 0.28f), new Vector3(side * 0.75f, 0.04f, 0.18f), new Vector3(0f, 0f, -0.2f), White);
                Sail(wing, new Vector3(side * 0.75f, 0.04f, 0.18f), new Vector3(side * 0.75f, 0.04f, -0.12f), new Vector3(0f, 0f, -0.2f), Shade);
                Sail(wing, new Vector3(side * 0.75f, 0.04f, 0.18f), new Vector3(side * 1.35f, 0f, -0.2f), new Vector3(side * 0.75f, 0.04f, -0.12f), Tip);
                s.Add(wing, "gull", pivot, s.Solid);
                if (side < 0f) gull.left = pivot; else gull.right = pivot;
            }
            gulls[i] = gull;
        }
    }

    /// Wheels each gull round a point high over the sea side near the rider, and moves it up the road once left behind.
    void Fly(RouteScenery s, float rider)
    {
        var track = s.Track;
        var length = track.Main.Length;
        foreach (var gull in gulls)
        {
            var lead = track.Closed ? Mathf.Repeat(gull.home - rider + length / 2f, length) - length / 2f : gull.home - rider;
            if (!placed || lead < -GullsBehind || lead > GullsAhead)
            {
                // At first, and after a jump, spread over the whole view; otherwise at the far end, where it starts from nothing.
                var fresh = placed && lead > -GullsBehind - 20f && lead < GullsAhead + 20f;
                lead = fresh ? Between(birds, GullsAhead - 3f, GullsAhead) : Between(birds, 10f, GullsAhead);
                gull.home = rider + lead;
                gull.across = Between(birds, 8f, 20f);
                gull.height = Between(birds, 9f, 13f);
                gull.circle = Between(birds, 3f, 6f);
                gull.turning = Between(birds, 0.5f, 0.9f) * (birds.Next(2) == 0 ? -1f : 1f);
            }
            var meters = track.Closed ? Mathf.Repeat(gull.home, length) : Mathf.Clamp(gull.home, 0f, length);
            var road = RouteScenery.Upright(track, meters);
            // Not where a tunnel or the lighthouse would be in the way.
            var clear = 1f;
            foreach (var mark in s.Landmarks)
                if (mark.type is "cliff-tunnel" or "lighthouse")
                    clear = Mathf.Min(clear, Mathf.Clamp01((Mathf.Max(mark.fromMeters - meters, meters - mark.toMeters) - 20f) / 10f));
            var size = clear * Mathf.Clamp01((GullsAhead - lead) / 25f);
            gull.body.gameObject.SetActive(size > 0f);
            if (size <= 0f) continue;
            var round = gull.phase + clock * gull.turning;
            var centre = RaceTrack.Offset(road, s.Sea * gull.across).position;
            var ring = new Vector3(Mathf.Cos(round), 0f, Mathf.Sin(round));
            var heading = new Vector3(-ring.z, 0f, ring.x) * Mathf.Sign(gull.turning);
            gull.body.SetPositionAndRotation(centre + ring * gull.circle + Vector3.up * (gull.height + 0.6f * Mathf.Sin(round * 2f)),
                Quaternion.LookRotation(heading) * Quaternion.Euler(0f, 0f, -18f * Mathf.Sign(gull.turning)));
            gull.body.localScale = Vector3.one * size * 1.3f;
            var flap = 28f * Mathf.Sin(clock * 7f + gull.phase * 3f);
            gull.left.localRotation = Quaternion.Euler(0f, 0f, -flap);
            gull.right.localRotation = Quaternion.Euler(0f, 0f, flap);
        }
        placed = true;
    }
}
