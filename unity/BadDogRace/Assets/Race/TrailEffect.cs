using System.Collections.Generic;
using UnityEngine;
using static UnityEngine.Mathf;

public sealed class TrailEffect : MonoBehaviour
{
    const float Step = .125f, Reach = 2.6f;
    /// At a full surge the Trail is this much longer, wider and brighter.
    const float Longer = .6f, Wider = .6f, Brighter = 1.6f, Glow = .85f;
    struct Point { public Vector3 position; public float age; public int seed; }
    readonly Point[] points = new Point[34];
    readonly List<Vector3> vertices = new(1600);
    readonly List<Vector3> normals = new(1600);
    readonly List<Color32> colors = new(1600);
    readonly List<int> indices = new(4500);
    static readonly Color[] bands = { RGB(0xAC8AFF), RGB(0x54DDF0), RGB(0x75E6BF), RGB(0xF2CB68), RGB(0xFF786A), RGB(0xF477DC) };
    static Color RGB(int hex) => new Color32((byte)(hex >> 16), (byte)(hex >> 8), (byte)hex, 255);
    Vector3 Up = Vector3.up; // as long as the Trail is wide
    Mesh mesh;
    Material material;
    string style;
    Color tint;
    Matrix4x4 local;
    Vector3 last;
    int count, serial;
    float remainder, clock;
    bool running;

    public static TrailEffect Attach(Transform socket, string id, Color color)
    {
        var go = new GameObject("Trail", typeof(MeshFilter), typeof(MeshRenderer));
        go.transform.SetParent(socket, false);
        var fx = go.AddComponent<TrailEffect>();
        fx.style = id;
        fx.tint = color;
        fx.mesh = new Mesh { name = "Wheel wake" };
        fx.mesh.MarkDynamic();
        go.GetComponent<MeshFilter>().sharedMesh = fx.mesh;
        fx.material = RaceLook.Make(Glow, outline: 0);
        fx.material.SetShaderPassEnabled("SRPDefaultUnlit", false);
        var renderer = go.GetComponent<MeshRenderer>();
        renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        renderer.sharedMaterial = fx.material;
        return fx;
    }

    void OnDestroy()
    {
        Destroy(mesh);
        Destroy(material);
    }

    void Push(Vector3 p)
    {
        count = Min(count + 1, points.Length);
        for (int i = count - 1; i > 0; --i) points[i] = points[i - 1];
        points[0] = new Point { position = p, seed = serial++ };
    }

    public void Drive(float speed, bool emitting, Vector3 treadmill, float surge = 0f)
    {
        float reach = Reach * (1 + Longer * surge), wide = 1 + Wider * surge;
        Up = Vector3.up * wide;
        material.SetFloat("_Emission", Glow + Brighter * surge);
        float dt = Time.deltaTime;
        clock += dt;
        var here = transform.position;
        var drift = treadmill * dt;
        if ((here - last).sqrMagnitude > 25) { running = false; count = 0; }
        for (int i = 0; i < count; i++)
        {
            points[i].position += drift;
            points[i].age += dt * (emitting ? Max(Max(speed, treadmill.magnitude), 3f) / reach : 3f);
            if (points[i].age >= 1) { count = i; break; }
        }
        if (emitting)
        {
            if (!running || count == 0)
            {
                count = 0;
                remainder = 0;
                Push(here);
            }
            else
            {
                var delta = here - last - drift;
                float length = delta.magnitude;
                remainder += length;
                while (remainder >= Step)
                {
                    remainder -= Step;
                    Push(here - delta.normalized * remainder);
                    points[0].age = remainder / reach;
                }
            }
        }
        running = emitting;
        last = here;
        vertices.Clear(); normals.Clear(); colors.Clear(); indices.Clear();
        local = transform.worldToLocalMatrix;
        for (int i = 0; i < count; ++i)
        {
            var a = points[i];
            var b = i == 0 ? new Point { position = here, seed = a.seed + 1 } : points[i - 1];
            if (i == 0 && !running) b = a;
            var forward = (b.position - a.position).normalized;
            if (forward == Vector3.zero && i + 1 < count) forward = (a.position - points[i+1].position).normalized;
            var side = Vector3.Cross(Vector3.up, forward).normalized * wide;
            Draw(a, b, side, forward);
        }
        mesh.Clear();
        if (vertices.Count == 0) return;
        mesh.SetVertices(vertices);
        mesh.SetColors(colors);
        mesh.SetTriangles(indices, 0);
        mesh.SetNormals(normals);
    }

    void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color low, Color high)
    {
        int n = vertices.Count;
        vertices.Add(local.MultiplyPoint3x4(a)); vertices.Add(local.MultiplyPoint3x4(b));
        vertices.Add(local.MultiplyPoint3x4(c)); vertices.Add(local.MultiplyPoint3x4(d));
        // Opposite windings share vertices, so averaging face normals would cancel.
        var normal = Vector3.Cross(vertices[n+1]-vertices[n], vertices[n+2]-vertices[n]).normalized;
        if (normal == Vector3.zero) normal = Vector3.up;
        for (int j = 0; j < 4; j++) normals.Add(normal);
        colors.Add(low); colors.Add(low); colors.Add(high); colors.Add(high);
        Triangle(n,n+1,n+2); Triangle(n,n+2,n+3);
        Triangle(n,n+2,n+1); Triangle(n,n+3,n+2);
    }

    void Triangle(int a, int b, int c)
    {
        indices.Add(a); indices.Add(b); indices.Add(c);
    }

    void Strip(Vector3 p, Vector3 q, Vector3 width, float s, float t, Color c)
        => Quad(p-width*s,q-width*t,q+width*t,p+width*s,c,c);

    void Ring(Vector3 p, Vector3 axis, float radius, float width, Color c)
    {
        var prev = axis;
        for (int j = 1; j <= 10; ++j)
        {
            float angle = j * PI / 5;
            var next = axis * Cos(angle) + Up * Sin(angle);
            Quad(p+prev*radius,p+next*radius,p+next*(radius+width),p+prev*(radius+width),c,c);
            prev = next;
        }
    }

    void Gem(Vector3 p, Vector3 x, Vector3 y, Vector3 z, Color c)
    {
        Quad(p-y,p+x,p+y,p-x,c,c);
        Quad(p-y,p+z,p+y,p-z,c,c);
        Quad(p-x,p+z,p+x,p-z,c,c);
    }

    float Wave(Point a) => Sin(12*a.age - 5*clock);
    static float Zig(Point a) => (a.seed % 4 - 1.5f) * .065f;
    float Bolt(Point a) => .19f * Sin(a.seed*2.39f + Floor(clock*2.5f)*2);
    void Draw(Point a, Point b, Vector3 x, Vector3 z)
    {
        float u = a.age, s = 1-u, t = 1-b.age;
        int i = a.seed;
        float noise = Sin(i*73.21f), wave = Wave(a);
        var p = a.position;
        var q = b.position;
        var scatter = p + u * (x * noise * .38f + Up * (.18f + .31f*Cos(i*43f)));
        var gold = bands[3];
        var cream = RGB(0xFFF6DA);
        switch (style)
        {
            case "cyan-streak":
                // Two ribbons in a V, so one always faces the side camera and the chase camera.
                Strip(p-x*.07f,q-x*.07f,(Up-x)*.05f,s,t,bands[1]);
                Strip(p+x*.07f+Up*.05f,q+x*.07f+Up*.05f,(Up+x)*.036f,s,t,RGB(0xA6FAFF));
                break;
            case "spark-trail":
                float bounce = Abs(Sin(u*(8 + 3*noise))) * s;
                Gem(p+x*noise*u*.46f+Up*(bounce*.62f-.24f*u),x*.035f*s,Up*.042f*s,z*.11f*s,i%3==0?cream:gold);
                break;
            case "bubble-trail":
                if (i%3!=0) break;
                var center = scatter + Up*.45f*u;
                float r = (.115f+.032f*noise)*Min(1,s*6);
                Ring(center,z,r,r*.3f,bands[1]);
                Ring(center,x,r,r*.14f,bands[0]);
                Gem(center+(Up-z)*r*.5f,x*r*.25f,Up*r*.25f,z*r*.25f,cream);
                break;
            case "comet-tail":
                Strip(p,q,Up*.13f,s*s,t*t,gold);
                Strip(p,q,x*.125f,s*s,t*t,cream);
                if (u<.09f) Gem(p,x*.14f*s,Up*.16f*s,z*.16f*s,cream);
                Gem(scatter,x*.04f*s,Up*.052f*s,z*.045f*s,cream);
                break;
            case "laser-ribbon":
                p += (Up+x)*Zig(a); q += (Up+x)*Zig(b);
                Strip(p,q,Up*.065f,s,t,RGB(0xFF345D));
                Strip(p,q,x*.07f,s,t,RGB(0xFFBBCD));
                break;
            case "mist-trail":
                float puff = (.12f+.2f*u)*Sqrt(s);
                center = p + Up*(.25f*u+.075f*wave)+x*noise*.11f;
                Ring(center,z,puff*.44f,puff*.56f,RGB(0xA7D6FF));
                Gem(center,x*puff,Up*puff,z*puff,i%2==0?RGB(0xA7D6FF):RGB(0xD3E9FF));
                break;
            case "thunder-trail":
                p += (Up+x*.8f)*Bolt(a); q += (Up+x*.8f)*Bolt(b);
                Strip(p,q,Up*.052f,s,t,gold);
                Strip(p,q,x*.052f,s,t,cream);
                if (i%4==0) Strip(p,p-z*.26f+Up*.21f*noise,Up*.034f,s,0,gold);
                break;
            case "glitter-wake":
                float shine = (.078f+.03f*Sin(clock*12+i))*Sqrt(s);
                Gem(scatter,x*shine*.44f,Up*shine*1.5f,z*shine*.48f,i%3==0?bands[5]:gold);
                Gem(scatter,x*shine,Up*shine*.24f,z*shine,cream);
                break;
            case "aurora-trail":
                p += x*.18f*wave; q += x*.18f*Wave(b);
                Quad(p,q,q+(Up+x*.45f)*t*(.46f+.16f*Wave(b)),p+(Up+x*.45f)*s*(.46f+.16f*wave),bands[2],bands[0]);
                break;
            case "fire-trail":
                var ember = Color.Lerp(RGB(0xFFA45E),RGB(0x59204B),u);
                Strip(p,q,Up*.12f,s,t,ember);
                var tip = p + Up*(.4f+.18f*Sin(i*18+clock*10))*s - z*.24f*s + x*noise*.16f*s;
                Strip(p,tip,z*.13f,s,0,ember);
                Strip(p,Vector3.Lerp(p,tip,.63f),x*.09f,s,0,gold);
                break;
            case "supernova-trail":
                if (i%6==0) Ring(p+Up*.08f,x,(.17f+.25f*u+.04f*wave)*Min(1,4*s),.055f*s,bands[4]);
                Gem(scatter,x*.06f*s,Up*.07f*s,z*.135f*s,i%2==0?gold:bands[5]);
                break;
            case "rainbow-wake":
                for (int j=0;j<bands.Length;j++)
                {
                    var offset = (Up+x*.9f)*((j-2.5f)*.066f);
                    Strip(p+offset*s+Up*.06f*wave,q+offset*t+Up*.06f*Wave(b),(Up+x*.9f)*.033f,s,t,bands[j]);
                }
                break;
            default:
                Strip(p,q,Up*.07f,s,t,tint);
                Strip(p,q,x*.07f,s,t,tint);
                break;
        }
    }
}
