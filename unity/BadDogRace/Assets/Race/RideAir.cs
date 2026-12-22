using UnityEngine;

/// The air and dust around a fast rider: pale streaks on descents and in a draft, dust from the tires in hard corners.
public class RideAir : MonoBehaviour
{
    const int Streaks = 14;
    const float Ahead = 16f, Behind = 3f, DustEvery = 0.22f;
    /// The draft, as in src/racing/physics.ts: full up to `DraftFull` meters behind a rider and gone at `DraftReach`.
    const float DraftFull = 3.7f, DraftReach = 13.2f;

    readonly Vector3[] at = new Vector3[Streaks];
    readonly Vector3[] vertices = new Vector3[Streaks * 4];
    Mesh mesh;
    Material material;
    MeshRenderer view;
    float strength, dustAt;

    /// 0 for still air, 1 for a full rush. `gapAhead` is how far in front the next rider in line is, in meters.
    public static float Wind(float metersPerSecond, float slope, float gapAhead)
    {
        var descent = Mathf.InverseLerp(-0.02f, -0.06f, slope) * Mathf.InverseLerp(7f, 11f, metersPerSecond);
        var draft = gapAhead <= 0f ? 0f : 0.7f * Mathf.InverseLerp(DraftReach, DraftFull, gapAhead) * Mathf.InverseLerp(5f, 8f, metersPerSecond);
        return Mathf.Max(descent, draft);
    }

    public static bool Dusty(float metersPerSecond, float lean) => metersPerSecond > 5f && Mathf.Abs(lean) > 13f;

    public static RideAir Build(Transform parent)
    {
        var air = new GameObject("Ride air", typeof(MeshFilter), typeof(MeshRenderer)).AddComponent<RideAir>();
        air.transform.SetParent(parent, false);
        air.mesh = new Mesh { name = "Wind" };
        air.mesh.MarkDynamic();
        var triangles = new int[Streaks * 12];
        var normals = new Vector3[Streaks * 4];
        var colors = new Color32[Streaks * 4];
        for (var i = 0; i < Streaks; i++)
        {
            air.at[i] = Place(i, Random.Range(-Behind, Ahead));
            int v = i * 4, t = i * 12, n = 0;
            foreach (var k in new[] { 0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0 }) triangles[t + n++] = v + k;
            for (var k = 0; k < 4; k++) { normals[v + k] = Vector3.up; colors[v + k] = new Color32(0xB9, 0xCC, 0xF5, 255); }
        }
        air.mesh.vertices = air.vertices;
        air.mesh.normals = normals;
        air.mesh.colors32 = colors;
        air.mesh.triangles = triangles;
        air.mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 60f);
        air.GetComponent<MeshFilter>().sharedMesh = air.mesh;
        air.material = RaceLook.Make(0.8f, outline: 0f);
        air.material.SetShaderPassEnabled("SRPDefaultUnlit", false);
        air.view = air.GetComponent<MeshRenderer>();
        air.view.sharedMaterial = air.material;
        air.view.enabled = false;
        return air;
    }

    /// Beside the rider, alternating sides, never over the road ahead of them.
    static Vector3 Place(int i, float z) =>
        new Vector3((i % 2 == 0 ? -1f : 1f) * Random.Range(1.9f, 3.8f), Random.Range(0.7f, 3.4f), z);

    public void Step(Pose dog, float metersPerSecond, float wind, bool dusty, bool off)
    {
        if (off) { strength = 0f; view.enabled = false; return; }
        var dt = Time.deltaTime;
        strength = Mathf.MoveTowards(strength, wind, dt * 1.5f);
        view.enabled = strength > 0.02f;
        transform.SetPositionAndRotation(dog.position, dog.rotation);
        if (view.enabled)
        {
            for (var i = 0; i < Streaks; i++)
            {
                at[i].z -= (metersPerSecond + 9f) * dt;
                if (at[i].z < -Behind) at[i] = Place(i, Ahead + Random.Range(0f, 4f));
                // Thin and short at both ends of the run, so none pop in or out.
                var fade = strength * Mathf.InverseLerp(Ahead, Ahead - 5f, at[i].z);
                float length = 1.6f * fade, thick = 0.018f * fade;
                vertices[i * 4] = at[i] + new Vector3(0, 0, length);
                vertices[i * 4 + 1] = at[i] + new Vector3(thick, thick, 0);
                vertices[i * 4 + 2] = at[i] - new Vector3(0, 0, length);
                vertices[i * 4 + 3] = at[i] - new Vector3(thick, thick, 0);
            }
            mesh.vertices = vertices;
        }
        if (!dusty) { dustAt = 0f; return; }
        dustAt -= dt;
        if (dustAt > 0f) return;
        dustAt = DustEvery;
        Burst.Dust(dog.position - dog.rotation * Vector3.forward * 0.8f + Vector3.up * 0.08f);
    }

    void OnDestroy()
    {
        if (Application.isPlaying) { Destroy(mesh); Destroy(material); }
        else { DestroyImmediate(mesh); DestroyImmediate(material); }
    }
}
