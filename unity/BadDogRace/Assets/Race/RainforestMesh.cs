using System.Collections.Generic;
using UnityEngine;

/// One mesh per sheet and stretch. Texture coordinates below are pixels within a 512px cell, from its top left.
sealed class RainforestMesh
{
    readonly List<Vector3> vertices = new();
    readonly List<Vector2> uv = new();
    readonly List<Color32> shades = new();
    readonly List<int> triangles = new();

    /// `sheet` is a path under Resources, such as Rainforest/plants.
    public static Material Paint(RouteScenery scenery, string sheet, Color core = default)
    {
        var paint = new Material(Resources.Load<Shader>("Race/Rainforest"));
        paint.SetTexture("_BaseMap", Resources.Load<Texture2D>(sheet));
        paint.SetColor("_Core", core);
        return scenery.Keep(paint);
    }

    void Vertex(int cell, Vector3 point, float x, float y, float shade)
    {
        vertices.Add(point);
        uv.Add(new Vector2((cell % 3 + x / 512f) / 3f, 1f - (cell / 3 + y / 512f) / 2f));
        shades.Add(new Color(shade, shade, shade));
    }

    void Join(int first, int count)
    {
        for (var i = first; i < first + count - 1; i++)
        {
            triangles.Add(i);
            triangles.Add(i + count);
            triangles.Add(i + 1);
            triangles.Add(i + 1);
            triangles.Add(i + count);
            triangles.Add(i + count + 1);
        }
    }

    // Each half of a ring reads the same strip in opposite directions, keeping the bark continuous at the seam.
    void Ring(int cell, Vector3 centre, Vector3 right, float radius, float depth, int sides,
        (int left, int right, int y) strip, float fluting, float shade)
    {
        var front = Vector3.Cross(Vector3.up, right);
        for (var i = 0; i <= sides; i++)
        {
            float angle = i * (2f * Mathf.PI / sides);
            var relief = i % 2 == 0 ? 1f : 1f - fluting;
            var direction = right * Mathf.Cos(angle) + front * (depth * Mathf.Sin(angle));
            var x = Mathf.Lerp(strip.left, strip.right, Mathf.PingPong(2f * i / sides, 1f));
            Vertex(cell, centre + direction * (radius * relief), x, strip.y, shade * relief);
        }
    }

    // Samples where the buttresses meet the shaft and where the upper bark runs out of the painting.
    static readonly (int left, int right, int y)[] Waist =
    {
        (129, 385, 340), (236, 411, 340), (99, 406, 340),
        (92, 410, 340), (58, 441, 340), (113, 315, 340),
    };
    static readonly (int left, int right, int y)[] Bark =
    {
        (202, 340, 118), (287, 389, 118), (109, 411, 224),
        (209, 328, 118), (179, 342, 118), (182, 304, 118),
    };

    static readonly (int left, int right, int y)[] UpperBark =
    {
        (206, 338, 67), (342, 390, 70), (90, 170, 69),
        (213, 323, 66), (183, 342, 72), (194, 274, 72),
    };

    public void Tree(int cell, Vector3 centre, Vector3 right, float foot, float height)
    {
        const int sides = 10;
        int first = vertices.Count;
        var bark = Bark[cell];
        var top = UpperBark[cell];
        var lean = right * ((cell % 3 - 1) * foot * 0.12f);
        Ring(cell, centre - Vector3.up * RouteScenery.Deep, right, foot, 1f, sides, (78, 424, 440), .28f, .36f);
        Ring(cell, centre + Vector3.up * .18f, right, foot, 1f, sides, (78, 424, 440), .28f, .85f);
        Ring(cell, centre + Vector3.up * (foot * .82f), right, foot * .78f, 1f, sides, Waist[cell], .22f, 1f);
        Ring(cell, centre + Vector3.up * (foot * 2.65f), right, foot * .55f, 1f, sides, bark, .07f, 1f);
        Ring(cell, centre + Vector3.up * (foot * 3.2f), right, foot * .54f, 1f, sides, top, .07f, .93f);
        Ring(cell, centre + lean + Vector3.up * height, right, foot * .41f, 1f, sides,
            (top.left, top.right, top.y + 17), .05f, .76f);
        for (var i = 0; i < 5; i++) Join(first + i * (sides + 1), sides + 1);
    }

    static readonly (int left, int right, int y)[] Moss =
    {
        (191, 350, 244), (153, 244, 149), (177, 430, 299),
        (135, 266, 198), (140, 252, 158), (317, 422, 162),
    };

    public void Boulder(int cell, Vector3 centre, Vector3 right, float radius, float height)
    {
        const int sides = 6;
        int first = vertices.Count;
        var moss = Moss[cell];
        var peak = centre + right * (((moss.left + moss.right) / 512f - 1f) * radius);
        Ring(cell, centre - Vector3.up * .65f, right, radius * .86f, .86f, sides, (90, 432, 460), 0f, .35f);
        Ring(cell, centre + Vector3.up * (.26f * height), right, radius, .86f, sides, (83, 421, 401), .1f, .75f);
        Ring(cell, peak + Vector3.up * (.88f * height), right, radius * .49f, .83f, sides, moss, .11f, 1f);
        Join(first, sides + 1);
        Join(first + sides + 1, sides + 1);
        var cap = vertices.Count;
        Vertex(cell, peak + Vector3.up * height, (moss.left + moss.right) / 2f, moss.y - 10, 1f);
        for (var i = cap - sides - 1; i < cap - 1; i++)
        {
            triangles.Add(i);
            triangles.Add(cap);
            triangles.Add(i + 1);
        }
    }

    // Two intersecting, folded fans give the plant depth as the rider passes.
    public void Plant(int cell, Vector3 basePoint, Vector3 right, float radius, float height)
    {
        var front = Vector3.Cross(Vector3.up, right);
        for (var layer = 0; layer < 2; layer++)
        {
            var first = vertices.Count;
            for (var row = 0; row < 2; row++)
                for (var column = -1; column <= 1; column++)
                {
                    var bend = column == 0 ? -.12f : .34f;
                    var offset = right * (column * .92f) + front * (row * bend);
                    Vertex(cell, basePoint + offset * radius + Vector3.up * (height * row),
                        256 + 255 * column, 480 - row * 479, row == 0 ? .32f : 1f);
                }
            Join(first, 3);
            right = front;
            front = Vector3.Cross(Vector3.up, right);
            height *= .8f;
        }
    }

    public void Vine(int cell, Vector3 a, Vector3 b, float drop)
    {
        var first = vertices.Count;
        var bow = Vector3.Cross(Vector3.up, b - a).normalized * .7f;
        for (var row = 0; row < 2; row++)
            for (var i = 0; i <= 4; i++)
            {
                var t = i / 4f;
                var point = Vector3.Lerp(a, b, t) + bow * (4 * t * (1 - t));
                Vertex(cell, point - Vector3.up * (row * drop), 1 + t * 510, 32 + row * 447, 1f);
            }
        Join(first, 5);
    }

    /// An upright picture of part of a cell, from `left` to `right` on the ground and from `low` to `high` above it.
    /// Cut `from` a greater x `to` a smaller one to mirror it.
    public void Card(int cell, Vector3 left, Vector3 right, float low, float high, int from, int to, int top, int bottom,
        float shadeBelow = 1f, float shadeAbove = 1f)
    {
        var first = vertices.Count;
        Vertex(cell, left + Vector3.up * low, from, bottom, shadeBelow);
        Vertex(cell, right + Vector3.up * low, to, bottom, shadeBelow);
        Vertex(cell, left + Vector3.up * high, from, top, shadeAbove);
        Vertex(cell, right + Vector3.up * high, to, top, shadeAbove);
        Join(first, 2);
    }

    public void Build(RouteScenery scenery, string name, Transform parent, Material paint)
    {
        if (vertices.Count == 0) return;
        var mesh = new Mesh { name = name };
        mesh.SetVertices(vertices);
        mesh.SetUVs(0, uv);
        mesh.SetColors(shades);
        mesh.SetTriangles(triangles, 0);
        var holder = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
        holder.transform.SetParent(parent, false);
        holder.GetComponent<MeshFilter>().sharedMesh = mesh;
        var renderer = holder.GetComponent<MeshRenderer>();
        renderer.sharedMaterial = paint;
        renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        scenery.Keep(holder);
    }
}
