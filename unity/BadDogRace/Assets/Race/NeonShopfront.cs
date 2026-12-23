using UnityEngine;

/// One shop from the concept art: a striped awning, warm windows, and on most a neon sign that sticks out over the
/// pavement toward the rider. Only the faces a rider can see are built.
public static class NeonShopfront
{
    public const float Wide = 8f, Deep = 3f, Reach = 1f;

    static Color32 Hex(int rgb) => RouteScenery.Hex(rgb);
    static readonly Color32 Dark = Hex(0x1D1838), Trim = Hex(0x8A7FC0), Glass = Hex(0x2B2F63), Warm = Hex(0xFFC56E),
        Peach = Hex(0xFF9E5E), Pink = Hex(0xF477DC), Cyan = Hex(0x54DDF0), Leaf = Hex(0x1F6B66), Clay = Hex(0x9C4F6B);
    static readonly Color32[] Walls = { Hex(0x4A3372), Hex(0x33437A), Hex(0x5D3470), Hex(0x2F4A6E) };
    static readonly Color32[] Roofs = { Hex(0x8C3F9C), Hex(0x4B5BB0), Hex(0x6D4BA8) };
    /// Awning stripes, light and dark, and the neon along the front edge.
    static readonly (Color32 first, Color32 second, Color32 neon)[] Awnings =
    {
        (Hex(0xE45BC4), Hex(0xFFB6EA), Hex(0xFF5FD2)),
        (Hex(0x3D7BE0), Hex(0xA9DCFF), Hex(0x54DDF0)),
        (Hex(0xE4656B), Hex(0xFFD0B8), Hex(0xFF8A6B)),
    };

    /// `pose` is the block's centre at road height; `side` is -1 left of the road, 1 right. Returns the awning's neon.
    public static Color32 Build(SceneryMesh body, SceneryMesh lights, Pose pose, float side, float height, System.Random random)
    {
        var road = -side; // toward the road, along the block's x
        var front = road * Deep / 2f;
        Vector3 At(float x, float y, float z) => pose.position + pose.rotation * new Vector3(x, y, z);
        var out_ = pose.rotation * new Vector3(road, 0f, 0f);
        var back = pose.rotation * Vector3.back; // toward a rider coming up the road

        /// A flat panel on the front, `proud` of the wall.
        void Front(SceneryMesh mesh, float proud, float y, float z, float tall, float wide, Color32 color)
        {
            var x = front + road * proud;
            mesh.Facing(At(x, y - tall / 2f, z - wide / 2f), At(x, y + tall / 2f, z - wide / 2f),
                At(x, y + tall / 2f, z + wide / 2f), At(x, y - tall / 2f, z + wide / 2f), out_, color);
        }

        body.Box(pose, new Vector3(0f, (height - RouteScenery.Deep) / 2f, 0f), new Vector3(Deep, height + RouteScenery.Deep, Wide), Walls[random.Next(Walls.Length)]);
        body.Box(pose, new Vector3(0f, height + 0.15f, 0f), new Vector3(Deep + 0.4f, 0.3f, Wide + 0.4f), Roofs[random.Next(Roofs.Length)]);

        // The lit shop floor: a wide window with its frames, and a door.
        Front(lights, 0.03f, 1.15f, -0.9f, 1.7f, 4.6f, Warm);
        foreach (var z in new[] { -2.4f, -0.9f, 0.6f }) Front(body, 0.05f, 1.15f, z, 1.7f, 0.12f, Dark);
        Front(body, 0.05f, 1.5f, -0.9f, 0.1f, 4.6f, Dark);
        Front(lights, 0.03f, 1.1f, 2.5f, 2f, 1.2f, Peach);

        var awning = Awnings[random.Next(Awnings.Length)];
        const float span = 7f, high = 2.95f, low = 2.35f, depth = 0.9f;
        for (var i = 0; i < 8; i++)
        {
            float from = -span / 2f + i * span / 8f, to = from + span / 8f;
            body.Facing(At(front, high, from), At(front, high, to), At(front + road * depth, low, to), At(front + road * depth, low, from),
                Vector3.up, i % 2 == 0 ? awning.first : awning.second);
        }
        Front(lights, depth, low - 0.07f, 0f, 0.14f, span, awning.neon);

        for (var floor = 3.9f; floor < height - 0.7f; floor += 1.7f)
            foreach (var z in new[] { -2.4f, 0f, 2.4f })
            {
                Front(body, 0.03f, floor, z, 1.1f, 1.5f, Trim);
                var lit = random.Next(3) > 0;
                Front(lit ? lights : body, 0.05f, floor, z, 0.85f, 1.25f, lit ? (random.Next(4) == 0 ? Peach : Warm) : Glass);
            }

        // One window on the end wall the rider sees first.
        var end = -Wide / 2f - 0.03f;
        lights.Facing(At(-0.5f, height - 2f, end), At(-0.5f, height - 1.2f, end), At(0.5f, height - 1.2f, end), At(0.5f, height - 2f, end), back, Warm);

        if (random.Next(3) == 0) body.Box(pose, new Vector3(0f, height + 0.6f, random.Next(-2, 3)), new Vector3(1.1f, 0.6f, 1.3f), Trim);
        if (random.Next(2) == 0)
        {
            var z = random.Next(2) == 0 ? -3.5f : 3.5f;
            body.Box(pose, new Vector3(front + road * 0.3f, 0.2f, z), new Vector3(0.5f, 0.5f, 0.7f), Clay);
            body.Cone(pose, new Vector3(front + road * 0.3f, 0.45f, z), 0.42f, 0.9f, z, Leaf);
        }
        if (random.Next(3) == 0)
        {
            var z = random.Next(2) == 0 ? -3.7f : 3.7f;
            for (var i = 0; i < 5; i++) Front(body, 0.08f, height - 0.25f - i * 0.45f, z + (i % 2 == 0 ? 0f : 0.22f), 0.45f, 0.5f - i * 0.05f, Leaf);
        }

        if (random.Next(5) > 0)
        {
            const float tall = 3.55f;
            var z = -3.2f;
            body.Box(pose, new Vector3(front + road * 0.5f, tall + 0.55f, z), new Vector3(1f, 0.08f, 0.08f), Dark);
            var sign = new Pose(At(front + road * 0.52f, tall, z), pose.rotation * Quaternion.Euler(0f, 180f, 0f));
            body.Box(sign, new Vector3(0f, 0f, -0.05f), new Vector3(0.96f, 0.96f, 0.08f), Dark);
            AddSign(lights, sign, random.Next(4));
        }
        return awning.neon;
    }

    /// A fish, a cup, a paw or an ice cream, in neon on the face of `at` that looks along its forward.
    static void AddSign(SceneryMesh neon, Pose at, int which)
    {
        Vector3 P(Vector2 p) => at.position + at.rotation * new Vector3(p.x, p.y, 0.01f);
        var face = at.rotation * Vector3.forward;
        void Line(Color32 color, params Vector2[] points)
        {
            for (var i = 1; i < points.Length; i++)
            {
                Vector2 a = points[i - 1], b = points[i];
                var across = Vector2.Perpendicular((b - a).normalized) * 0.035f;
                neon.Facing(P(a + across), P(b + across), P(b - across), P(a - across), face, color);
            }
        }
        void Dot(Color32 color, Vector2 centre, float radius, int sides)
        {
            Vector2 Rim(int i) => centre + new Vector2(Mathf.Cos(i * 2f * Mathf.PI / sides), Mathf.Sin(i * 2f * Mathf.PI / sides)) * radius;
            for (var i = 0; i < sides; i++) neon.Facing(P(centre), P(Rim(i)), P(Rim(i + 1)), face, color);
        }
        Vector2 V(float x, float y) => new(x, y);

        switch (which)
        {
            case 0: // fish
                Line(Cyan, V(-0.36f, 0f), V(-0.18f, 0.18f), V(0.06f, 0.18f), V(0.22f, 0f), V(0.06f, -0.18f), V(-0.18f, -0.18f), V(-0.36f, 0f));
                Line(Cyan, V(0.22f, 0f), V(0.38f, 0.18f), V(0.38f, -0.18f), V(0.22f, 0f));
                Dot(Cyan, V(-0.19f, 0.04f), 0.045f, 6);
                break;
            case 1: // cup
                Line(Pink, V(-0.26f, 0.08f), V(-0.2f, -0.3f), V(0.14f, -0.3f), V(0.2f, 0.08f), V(-0.26f, 0.08f));
                Line(Pink, V(0.2f, 0f), V(0.34f, -0.04f), V(0.3f, -0.18f), V(0.17f, -0.18f));
                foreach (var x in new[] { -0.12f, 0.06f }) Line(Pink, V(x, 0.17f), V(x + 0.06f, 0.25f), V(x, 0.34f));
                break;
            case 2: // paw
                Dot(Cyan, V(0f, -0.14f), 0.19f, 8);
                foreach (var (x, y) in new[] { (-0.3f, 0.07f), (-0.12f, 0.24f), (0.12f, 0.24f), (0.3f, 0.07f) }) Dot(Cyan, V(x, y), 0.085f, 6);
                break;
            default: // ice cream
                Dot(Pink, V(0f, 0.14f), 0.2f, 10);
                Line(Warm, V(-0.18f, 0f), V(0f, -0.38f), V(0.18f, 0f), V(-0.18f, 0f));
                break;
        }
    }
}
