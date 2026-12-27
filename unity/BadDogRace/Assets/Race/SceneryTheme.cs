using System;
using UnityEngine;

/// The look of a Route's roadside: what stands along the whole lap, and how to build each landmark its settings can name.
public abstract class SceneryTheme
{
    /// The theme a settings file names, or null if there is none by that name.
    public static SceneryTheme Named(string name) => name switch
    {
        "woods" => new WoodsTheme(),
        "rainforest" => new RainforestTheme(),
        "race-night" => new RaceNightTheme(),
        "drive-in" => new DriveInTheme(),
        "low-tide" => new LowTideTheme(),
        "hothouse" => new HothouseTheme(),
        _ => null,
    };

    /// The place a shape's points are in when they are given as they are.
    protected static readonly Pose Here = new(Vector3.zero, Quaternion.identity);

    protected static Color32 Hex(int rgb) => RouteScenery.Hex(rgb);

    protected static float Between(System.Random random, float low, float high) => Mathf.Lerp(low, high, (float)random.NextDouble());

    /// A picture of a bone, facing `at`'s forward.
    protected static void AddBone(SceneryMesh mesh, Pose at, Vector3 centre, float length, Color32 color)
    {
        var knob = length * 0.15f;
        mesh.Box(at, centre, new Vector3(length * 0.66f, knob * 1.15f, 0.04f), color);
        foreach (var x in new[] { -1f, 1f })
            foreach (var y in new[] { -1f, 1f })
                mesh.Disc(at, centre + new Vector3(x * length * 0.36f, y * knob * 0.75f, 0.03f + 0.002f * y), knob, 10, color);
    }

    /// Builds a whole roadside, unless `spacing` is 0, a stretch of joints at a time, so the camera skips the ones it
    /// can't see. `build` is given the joints, the first and end of the stretch's and the stretch's number.
    protected static void InStretches(RouteScenery scenery, float spacing, Action<RouteScenery, float[], int, int, int> build)
    {
        if (spacing <= 0f) return;
        var joints = RouteScenery.JointMeters(scenery.Track, spacing);
        var first = 0;
        for (var i = 1; i <= joints.Length; i++)
            if (i == joints.Length || (int)(joints[i] / RouteScenery.ChunkMeters) != (int)(joints[first] / RouteScenery.ChunkMeters))
            {
                build(scenery, joints, first, i, (int)(joints[first] / RouteScenery.ChunkMeters));
                first = i;
            }
    }

    /// A tuft of broad pointed blades fanning out from `root`, each seen from both sides.
    protected static void Tuft(SceneryMesh mesh, Vector3 root, float height, float wide, int blades, System.Random random, Color32 color, Color32 other)
    {
        for (var i = 0; i < blades; i++)
        {
            var angle = i * 2f * Mathf.PI / blades + Between(random, 0f, 0.7f);
            var way = new Vector3(Mathf.Cos(angle), 0f, Mathf.Sin(angle));
            var side = new Vector3(-way.z, 0f, way.x) * wide / 2f;
            var up = Vector3.up * height * Between(random, 0.65f, 1f);
            var mid = root + way * height * 0.14f + up * 0.6f;
            var tip = root + way * height * 0.45f + up;
            var paint = i % 2 == 0 ? color : other;
            mesh.Quad(root - side, mid - side, mid + side, root + side, paint);
            mesh.Quad(root + side, mid + side, mid - side, root - side, paint);
            mesh.Triangle(mid - side, tip, mid + side, paint);
            mesh.Triangle(mid + side, tip, mid - side, paint);
        }
    }

    /// A convex outline in `at`'s x and y, made solid from `from` to `to` along its z.
    protected static void Extrude(SceneryMesh mesh, Pose at, Vector2[] outline, float from, float to, Color32 color)
    {
        Vector3 P(Vector2 p, float z) => at.position + at.rotation * new Vector3(p.x, p.y, z);
        var middle = Vector2.zero;
        foreach (var p in outline) middle += p / outline.Length;
        var forward = at.rotation * Vector3.forward;
        for (var i = 0; i < outline.Length; i++)
        {
            Vector2 a = outline[i], b = outline[(i + 1) % outline.Length];
            mesh.Facing(P(a, from), P(b, from), P(b, to), P(a, to), at.rotation * (Vector3)((a + b) / 2f - middle), color);
            mesh.Facing(P(middle, to), P(a, to), P(b, to), forward, color);
            mesh.Facing(P(middle, from), P(a, from), P(b, from), -forward, color);
        }
    }

    public abstract bool Knows(string type);

    /// Builds everything into `scenery`. `spacing` is the distance between roadside posts; 0 leaves out the whole roadside.
    public abstract void Dress(RouteScenery scenery, float spacing);

    /// Whether the roadside can be built a stretch at a time, which a long Route needs. Those that can't are built whole at any length.
    public virtual bool ByStretch => false;

    /// Whether settings have to say which side of the road the `sea` is on.
    public virtual bool NeedsSea => false;

    /// Builds the roadside of one stretch, the same way every time. `Dress` has already run with no roadside.
    public virtual void DressStretch(RouteScenery scenery, Stretch stretch) { }

    /// Moves whatever moves, every frame. `meters` is where the rider is: finite, though it may be far off the ends of the road.
    public virtual void Step(RouteScenery scenery, float meters, bool reducedMotion) { }
}
