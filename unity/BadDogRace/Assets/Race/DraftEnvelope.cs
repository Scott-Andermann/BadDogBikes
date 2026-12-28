using UnityEngine;

/// The leader's trail split into two strands that pass both sides of a rider in their Draft.
public class DraftEnvelope : MonoBehaviour
{
    /// Points along a strand; the last `Tail` of them are behind the follower.
    const int Points = 24, Tail = 5, Verts = Points * 4;
    /// How far behind the follower the strands end, and how high they pass, in meters.
    const float TailLength = 1.4f, Height = 0.75f;
    const float Half = 0.85f, Thick = 0.065f, FadeSeconds = 0.3f, Glow = 0.4f, Brighter = 0.6f;
    /// The shimmer: waves per meter, and how fast they run back from the leader in waves a second.
    const float Ripple = 0.55f, RippleSpeed = 2.2f;

    readonly Vector3[] left = new Vector3[Points], right = new Vector3[Points];
    readonly Vector3[] vertices = new Vector3[Verts * 2];
    readonly Color32[] colors = new Color32[Verts * 2];
    Mesh mesh;
    Material material;
    MeshRenderer view;
    Pose leader, follower;
    Color tint;
    float shown, wanted, clock;

    /// How strongly to draw a Draft that saves the share `draft` of the air drag; 0 when there is none.
    public static float Strength(float draft) => draft > 0.005f ? Mathf.Lerp(0.35f, 1f, draft / 0.38f) : 0f;

    /// The nearest rider ahead of `follower` in line, as the Race sim finds them, or -1.
    public static int Leader(Pack.Spot[] riders, int follower, float lap)
    {
        var self = riders[follower];
        if (self.wide || self.down) return -1;
        var leader = -1;
        var nearest = float.PositiveInfinity;
        for (var i = 0; i < riders.Length; i++)
        {
            var other = riders[i];
            if (i == follower || !other.present || other.wide || other.down) continue;
            if (other.hasLateral && Mathf.Abs(other.lateral - self.lateral) >= 1f) continue;
            var gap = RivalPlacement.Gap(self.meters, other.meters, lap);
            if (gap <= 0f || gap >= nearest) continue;
            leader = i;
            nearest = gap;
        }
        return leader;
    }

    /// Fills both strands, from the leader's wheel, opening to `half` beside the follower and ending behind them.
    public static void Strands(Pose leaderWheel, Pose follower, float half, Vector3[] left, Vector3[] right)
    {
        Vector3 from = follower.position + Vector3.up * Height, to = leaderWheel.position;
        Vector3 back = follower.rotation * Vector3.forward, front = leaderWheel.rotation * Vector3.forward;
        // This tangent length makes the curve close to an arc of a circle, so it stays on the road through a bend.
        var reach = 2f * Vector3.Distance(from, to) / (1f + Mathf.Cos(Vector3.Angle(back, front) * Mathf.Deg2Rad / 2f));
        Vector3 m0 = back * reach, m1 = front * reach;
        var head = left.Length - Tail;
        for (var i = 0; i < left.Length; i++)
        {
            Vector3 at, along;
            float open;
            if (i < head)
            {
                var u = i / (head - 1f); // 0 at the leader's wheel, 1 beside the follower
                float t = 1f - u, t2 = t * t, t3 = t2 * t;
                at = (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * to + (t3 - t2) * m1;
                along = (6 * t2 - 6 * t) * from + (3 * t2 - 4 * t + 1) * m0 + (-6 * t2 + 6 * t) * to + (3 * t2 - 2 * t) * m1;
                open = Mathf.Sin(Mathf.Min(1f, 1.6f * u) * Mathf.PI / 2f); // wide early, so the Dog does not hide it
            }
            else
            {
                var v = (i - head + 1f) / Tail;
                at = from - back * (TailLength * v);
                along = back;
                open = 1f - 0.35f * v * v;
            }
            var side = Vector3.Cross(Vector3.up, along).normalized * (half * open);
            left[i] = at - side;
            right[i] = at + side;
        }
    }

    public static DraftEnvelope Build(Transform parent)
    {
        var envelope = new GameObject("Draft envelope", typeof(MeshFilter), typeof(MeshRenderer)).AddComponent<DraftEnvelope>();
        envelope.transform.SetParent(parent, false);
        envelope.mesh = new Mesh { name = "Draft envelope" };
        envelope.mesh.MarkDynamic();
        // Two strands, each of two ribbons crossed, so one always faces the camera.
        var triangles = new int[4 * (Points - 1) * 12];
        var normals = new Vector3[Verts * 2];
        var n = 0;
        for (var ribbon = 0; ribbon < 4; ribbon++)
            for (var i = 0; i < Points - 1; i++)
            {
                var v = (ribbon * Points + i) * 2;
                foreach (var k in new[] { 0, 1, 2, 1, 3, 2, 2, 1, 0, 2, 3, 1 }) triangles[n++] = v + k;
            }
        for (var i = 0; i < normals.Length; i++) normals[i] = Vector3.up;
        envelope.mesh.vertices = envelope.vertices;
        envelope.mesh.normals = normals;
        envelope.mesh.triangles = triangles;
        envelope.GetComponent<MeshFilter>().sharedMesh = envelope.mesh;
        envelope.material = RaceLook.Make(Glow, outline: 0f);
        envelope.material.SetShaderPassEnabled("SRPDefaultUnlit", false);
        envelope.view = envelope.GetComponent<MeshRenderer>();
        envelope.view.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        envelope.view.sharedMaterial = envelope.material;
        envelope.view.enabled = false;
        return envelope;
    }

    /// Draws the strands at `strength`. At 0 it fades out where it was last shown, and the poses are not read.
    public void Show(Pose leaderWheel, Pose follower, Color color, float strength, bool reducedMotion)
    {
        wanted = strength;
        if (strength > 0f) (leader, this.follower, tint) = (leaderWheel, follower, color);
        shown = Mathf.MoveTowards(shown, wanted, Time.deltaTime / FadeSeconds);
        view.enabled = shown > 0.01f;
        if (!view.enabled) return;
        if (!reducedMotion) clock += Time.deltaTime;

        Strands(leader, this.follower, Half, left, right);
        transform.SetPositionAndRotation(this.follower.position, Quaternion.identity);
        Ribbons(0, left, reducedMotion);
        Ribbons(1, right, reducedMotion);
        material.SetFloat("_Emission", Glow + Brighter * shown);
        mesh.vertices = vertices;
        mesh.colors32 = colors;
        mesh.RecalculateBounds();
    }

    void Ribbons(int strand, Vector3[] points, bool still)
    {
        var side = this.follower.rotation * Vector3.right;
        var along = 0f;
        for (var i = 0; i < Points; i++)
        {
            if (i > 0) along += Vector3.Distance(points[i - 1], points[i]);
            var shimmer = still ? 1f : 1f + 0.45f * Mathf.Sin((along * Ripple - clock * RippleSpeed) * 2f * Mathf.PI);
            // Thin where it leaves the wheel and where it ends.
            var taper = Mathf.Min(1f, 0.35f + i / 5f) * Mathf.Min(1f, (Points - 1 - i) / 4f + 0.15f);
            var width = Thick * (0.4f + 0.6f * shown) * taper * shimmer;
            var color = (Color32)(still ? tint : Color.Lerp(tint, Color.white, Mathf.Max(0f, shimmer - 1f)));
            var centre = points[i] - transform.position;
            for (var ribbon = 0; ribbon < 2; ribbon++)
            {
                var v = ((strand * 2 + ribbon) * Points + i) * 2;
                var across = (ribbon == 0 ? Vector3.up : side) * width;
                vertices[v] = centre - across;
                vertices[v + 1] = centre + across;
                colors[v] = colors[v + 1] = color;
            }
        }
    }

    void OnDestroy()
    {
        if (Application.isPlaying) { Destroy(mesh); Destroy(material); }
        else { DestroyImmediate(mesh); DestroyImmediate(material); }
    }
}
