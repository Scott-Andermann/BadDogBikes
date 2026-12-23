using System.Collections.Generic;
using UnityEngine;

/// Collects flat-shaded, vertex-colored shapes into one mesh.
public class SceneryMesh
{
    readonly List<Vector3> vertices = new(), normals = new();
    readonly List<Color32> colors = new();
    readonly List<int> triangles = new();

    /// Corners go clockwise as seen from the front.
    public void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color32 color)
    {
        var n = vertices.Count;
        var normal = Vector3.Cross(b - a, c - a).normalized;
        foreach (var corner in new[] { a, b, c, d }) { vertices.Add(corner); normals.Add(normal); colors.Add(color); }
        triangles.AddRange(new[] { n, n + 1, n + 2, n, n + 2, n + 3 });
    }

    /// A quad seen from the side that `way` points to, whichever order its corners come in.
    public void Facing(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 way, Color32 color)
    {
        if (Vector3.Dot(Vector3.Cross(c - a, d - b), way) >= 0f) Quad(a, b, c, d, color);
        else Quad(d, c, b, a, color);
    }

    /// A triangle seen from the side that `way` points to, whichever order its corners come in.
    public void Facing(Vector3 a, Vector3 b, Vector3 c, Vector3 way, Color32 color)
    {
        if (Vector3.Dot(Vector3.Cross(b - a, c - a), way) >= 0f) Triangle(a, b, c, color);
        else Triangle(c, b, a, color);
    }

    public void Triangle(Vector3 a, Vector3 b, Vector3 c, Color32 color)
    {
        var n = vertices.Count;
        var normal = Vector3.Cross(b - a, c - a).normalized;
        foreach (var corner in new[] { a, b, c }) { vertices.Add(corner); normals.Add(normal); colors.Add(color); }
        triangles.AddRange(new[] { n, n + 1, n + 2 });
    }

    /// `centre` and `size` are in the space of `at`.
    public void Box(Pose at, Vector3 centre, Vector3 size, Color32 color)
    {
        Vector3 P(int x, int y, int z) => at.position + at.rotation * (centre + Vector3.Scale(size, new Vector3(x, y, z)) / 2f);
        Quad(P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), color);
        Quad(P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), P(-1, -1, 1), color);
        Quad(P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1), color);
        Quad(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), color);
        Quad(P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), color);
        Quad(P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), color);
    }

    /// A bar of square section between two points in the space of `at`.
    public void Bar(Pose at, Vector3 from, Vector3 to, float thick, Color32 color)
    {
        var along = Quaternion.LookRotation(to - from, Mathf.Abs((to - from).normalized.z) > 0.9f ? Vector3.up : Vector3.forward);
        var pose = new Pose(at.position + at.rotation * ((from + to) / 2f), at.rotation * along);
        Box(pose, Vector3.zero, new Vector3(thick, thick, (to - from).magnitude), color);
    }

    /// A chunky, slightly flattened ball of leaves.
    public void Clump(Pose at, Vector3 centre, float radius, float turn, Color32 color)
    {
        const int sides = 7;
        Vector3 P(float angle, float y, float r) => at.position + at.rotation * (centre + new Vector3(Mathf.Cos(angle) * r, y, Mathf.Sin(angle) * r));
        Vector3 top = P(0, radius * 0.8f, 0), bottom = P(0, -radius * 0.6f, 0);
        for (var i = 0; i < sides; i++)
        {
            float a = turn + i * 2f * Mathf.PI / sides, b = turn + (i + 1) * 2f * Mathf.PI / sides;
            Vector3 highA = P(a, radius * 0.4f, radius * 0.75f), highB = P(b, radius * 0.4f, radius * 0.75f);
            Vector3 lowA = P(a, -radius * 0.25f, radius), lowB = P(b, -radius * 0.25f, radius);
            Triangle(top, highB, highA, color);
            Quad(highA, highB, lowB, lowA, color);
            Triangle(bottom, lowA, lowB, color);
        }
    }

    /// A tier of a pine, wide at `centre` and coming to a point `height` above it.
    public void Cone(Pose at, Vector3 centre, float radius, float height, float turn, Color32 color)
    {
        const int sides = 6;
        Vector3 P(int i) { var a = turn + i * 2f * Mathf.PI / sides; return at.position + at.rotation * (centre + new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)) * radius); }
        Vector3 top = at.position + at.rotation * (centre + Vector3.up * height), middle = at.position + at.rotation * centre;
        for (var i = 0; i < sides; i++)
        {
            Triangle(top, P(i + 1), P(i), color);
            Triangle(middle, P(i), P(i + 1), color);
        }
    }

    /// A post with `sides` flat faces from `from` up to `to`, narrowing to `topRadius`, its faces taking the two colors in turn.
    public void Prism(Pose at, Vector3 from, Vector3 to, float radius, float topRadius, int sides, float turn, Color32 color, Color32 other)
    {
        var lean = Quaternion.FromToRotation(Vector3.up, to - from);
        Vector3 P(Vector3 centre, float r, int i)
        {
            var a = turn + i * 2f * Mathf.PI / sides;
            return at.position + at.rotation * (centre + lean * new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)) * r);
        }
        var top = at.position + at.rotation * to;
        for (var i = 0; i < sides; i++)
        {
            var paint = i % 2 == 0 ? color : other;
            Quad(P(from, radius, i), P(to, topRadius, i), P(to, topRadius, i + 1), P(from, radius, i + 1), paint);
            Triangle(top, P(to, topRadius, i + 1), P(to, topRadius, i), paint);
        }
    }

    /// A flat round shape facing `at`'s forward.
    public void Disc(Pose at, Vector3 centre, float radius, int sides, Color32 color)
    {
        Vector3 P(float a) => at.position + at.rotation * (centre + new Vector3(Mathf.Cos(a), Mathf.Sin(a)) * radius);
        for (var i = 0; i < sides; i++)
            Triangle(at.position + at.rotation * centre, P(i * 2f * Mathf.PI / sides), P((i + 1) * 2f * Mathf.PI / sides), color);
    }

    public GameObject Build(string name, Transform parent, Material material)
    {
        var mesh = new Mesh { name = name };
        if (vertices.Count > 65000) mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
        mesh.SetVertices(vertices);
        mesh.SetNormals(normals);
        mesh.SetColors(colors);
        mesh.SetTriangles(triangles, 0);
        var go = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
        go.transform.SetParent(parent, false);
        go.GetComponent<MeshFilter>().sharedMesh = mesh;
        var renderer = go.GetComponent<MeshRenderer>();
        renderer.sharedMaterial = material;
        renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        return go;
    }
}
