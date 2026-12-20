using UnityEngine;

/// A one-off spray of chunky shapes, or an expanding ring. One mesh; removes itself when it is over.
public class Burst : MonoBehaviour
{
    struct Bit { public Vector3 position, velocity; public float size; public Color32 color; }
    const float RingWidth = 0.05f;
    Bit[] bits;
    Vector3[] vertices;
    Mesh mesh;
    Material material;
    float age, life;
    bool ring;

    static readonly Vector3[] Corners = { Vector3.up, Vector3.down, Vector3.left, Vector3.right, Vector3.forward, Vector3.back };
    static readonly int[] Faces = { 0, 4, 3, 0, 3, 5, 0, 5, 2, 0, 2, 4, 1, 3, 4, 1, 5, 3, 1, 2, 5, 1, 4, 2 };

    public static void Shards(Vector3 at, Color color, int count = 26, float speed = 3.2f, float size = 0.055f) => Make(at, 1.1f).Spray(count, speed, size, color, 5f);
    public static void Dust(Vector3 at) => Make(at, 0.6f).Spray(12, 1.5f, 0.06f, new Color(0.73f, 0.67f, 0.79f), 1.5f);
    /// A ring facing the camera that grows and thins out.
    public static void Ring(Vector3 at, Quaternion facing, Color color)
    {
        var b = Make(at, 1.1f);
        b.transform.rotation = facing;
        b.ring = true;
        b.Build(80, 1, Color.Lerp(color, Color.white, 0.35f));
        var triangles = new int[40 * 12];
        for (var i = 0; i < 40; i++)
        {
            int a = i * 2, c = (i * 2 + 2) % 80, n = i * 12;
            foreach (var v in new[] { a, a + 1, c, c, a + 1, c + 1, c, a + 1, a, c + 1, a + 1, c }) triangles[n++] = v;
        }
        b.Step(0);
        b.mesh.triangles = triangles;
    }

    static Burst Make(Vector3 at, float life)
    {
        var go = new GameObject("Burst", typeof(MeshFilter), typeof(MeshRenderer));
        go.transform.position = at;
        var b = go.AddComponent<Burst>();
        b.life = life;
        return b;
    }

    void Build(int vertexCount, int bitCount, Color color)
    {
        vertices = new Vector3[vertexCount];
        bits = new Bit[bitCount];
        mesh = new Mesh { bounds = new Bounds(Vector3.zero, Vector3.one * 20) };
        mesh.MarkDynamic();
        mesh.vertices = vertices;
        var normals = new Vector3[vertexCount];
        var colors = new Color32[vertexCount];
        for (var i = 0; i < vertexCount; i++)
        {
            normals[i] = Corners[i % 6];
            colors[i] = Color.Lerp(color, Color.white, i / 6 % 3 * 0.3f);
        }
        mesh.normals = normals; mesh.colors32 = colors;
        GetComponent<MeshFilter>().sharedMesh = mesh;
        material = RaceLook.Make(1.2f, outline: 0);
        material.SetShaderPassEnabled("SRPDefaultUnlit", false);
        GetComponent<MeshRenderer>().sharedMaterial = material;
    }

    void Spray(int count, float speed, float size, Color color, float gravity)
    {
        Build(count * 6, count, color);
        var triangles = new int[count * Faces.Length];
        for (var i = 0; i < count; i++)
        {
            var d = Random.onUnitSphere;
            d.y = Mathf.Abs(d.y) * 1.2f;
            bits[i] = new Bit { velocity = d * speed * Random.Range(0.5f, 1f), size = size * Random.Range(0.6f, 1.5f) };
            for (var j = 0; j < Faces.Length; j++) triangles[i * Faces.Length + j] = i * 6 + Faces[j];
        }
        fall = gravity;
        Step(0);
        mesh.triangles = triangles;
    }

    float fall;

    void Update() => Step(Time.deltaTime);

    void Step(float dt)
    {
        age += dt;
        var u = age / life;
        if (u >= 1) { Destroy(gameObject); return; }
        if (ring)
        {
            var r = Mathf.Lerp(0.12f, 1.15f, 1 - (1 - u) * (1 - u));
            var w = RingWidth * (1 - u);
            for (var i = 0; i < 40; i++)
            {
                var a = i / 40f * Mathf.PI * 2;
                var d = new Vector3(Mathf.Cos(a), Mathf.Sin(a));
                vertices[i * 2] = d * (r - w); vertices[i * 2 + 1] = d * (r + w);
            }
        }
        else for (var i = 0; i < bits.Length; i++)
        {
            bits[i].velocity += Vector3.down * fall * dt;
            bits[i].position += bits[i].velocity * dt;
            for (var j = 0; j < 6; j++) vertices[i * 6 + j] = bits[i].position + Corners[j] * bits[i].size * (1 - u * u);
        }
        mesh.vertices = vertices;
    }

    void OnDestroy() { Destroy(mesh); Destroy(material); }
}
