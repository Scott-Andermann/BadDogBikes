using UnityEngine;

/// The leader's trail split into two strands that pass both sides of a rider in their Draft.
public class DraftEnvelope : MonoBehaviour
{
    /// Points along a strand; the last `Tail` of them are behind the follower.
    const int Points = 48, Tail = 8, Verts = Points * 4;
    /// How far behind the follower the strands end, and how high they pass, in meters.
    const float TailLength = 0.8f, Height = 0.75f;
    const float Half = 0.85f, Thick = 0.085f, FadeSeconds = 0.3f, Glow = 0.2f, Brighter = 0.8f;
    /// As in the Race sim (raceSim's `around`): a rider out wide is a wheel once this far ahead, 0.6 of `drafting.wheel`.
    const float WideClear = 2.04f;
    /// The shimmer: waves per meter, and how fast they run back from the leader in waves a second.
    const float Ripple = 0.55f, RippleSpeed = 2.2f;

    readonly Vector3[] left = new Vector3[Points], right = new Vector3[Points];
    readonly Vector3[] vertices = new Vector3[Verts * 2];
    readonly Color32[] colors = new Color32[Verts * 2];
    Mesh mesh;
    Material material;
    MeshRenderer view;
    Color tint;
    float shown, clock;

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
            if (i == follower || !other.present || other.down) continue;
            if (other.hasLateral && Mathf.Abs(other.lateral - self.lateral) >= 1f) continue;
            var gap = RivalPlacement.Gap(self.meters, other.meters, lap);
            if (gap <= 0f || gap >= nearest || other.wide && gap < WideClear) continue;
            leader = i;
            nearest = gap;
        }
        return leader;
    }

    /// Fills both strands, from the leader's wheel, opening to `half` beside the follower and carrying on behind them.
    /// `road` is the way between them: 0 is at the follower and 1 at the leader's wheel.
    public static void Strands(Pose leaderWheel, Pose follower, float half, System.Func<float, Vector3> road, Vector3[] left, Vector3[] right)
    {
        var head = left.Length - Tail;
        var forward = follower.rotation * Vector3.forward;
        // The road, moved by what it takes to start at the wheel and pass over the follower.
        var from = follower.position + Vector3.up * Height - road(0f);
        var to = leaderWheel.position - road(1f);
        var centre = right; // the middle line first, then each point splits to its two sides
        for (var i = 0; i < head; i++)
        {
            var u = 1f - i / (head - 1f); // 1 at the leader's wheel, 0 beside the follower
            centre[i] = road(u) + Vector3.Lerp(from, to, u);
        }
        for (var i = head; i < left.Length; i++)
            centre[i] = centre[head - 1] - forward * (TailLength * (i - head + 1f) / Tail);
        var before = centre[0];
        for (var i = 0; i < left.Length; i++)
        {
            var at = centre[i];
            // Behind the follower they run on parallel to its heading.
            var along = i < head ? before - centre[Mathf.Min(i + 1, left.Length - 1)] : forward;
            before = at;
            // Wide soon after the wheel, so the Dog does not hide the way to it, and it stays wide.
            var open = Mathf.Sin(Mathf.Min(1f, 2.2f * i / (head - 1f)) * Mathf.PI / 2f);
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

    /// Draws the strands at `strength`. At 0 it fades out where it was last shown, and the riders are not read.
    public void Show(Pose leaderWheel, Pose follower, System.Func<float, Vector3> road, Color color, float strength, bool reducedMotion)
    {
        if (strength > 0f)
        {
            tint = color;
            Strands(leaderWheel, follower, Half, road, left, right);
            transform.SetPositionAndRotation(follower.position, Quaternion.identity);
        }
        shown = Mathf.MoveTowards(shown, strength, Time.deltaTime / FadeSeconds);
        view.enabled = shown > 0.01f;
        if (!view.enabled) return;
        if (!reducedMotion) clock += Time.deltaTime;

        Ribbons(0, left, reducedMotion);
        Ribbons(1, right, reducedMotion);
        material.SetFloat("_Emission", Glow + Brighter * shown * shown);
        mesh.vertices = vertices;
        mesh.colors32 = colors;
        mesh.RecalculateBounds();
    }

    void Ribbons(int strand, Vector3[] points, bool still)
    {
        var along = 0f;
        for (var i = 0; i < Points; i++)
        {
            if (i > 0) along += Vector3.Distance(points[i - 1], points[i]);
            var shimmer = still ? 1f : 1f + 0.45f * Mathf.Sin((along * Ripple - clock * RippleSpeed) * 2f * Mathf.PI);
            // Heaviest where it leaves the leader's wheel, thinning to a point behind the follower.
            var taper = Mathf.Lerp(1.3f, 0.75f, i / (Points - 1f - Tail)) * Mathf.Min(1f, (Points - 1f - i) / Tail + 0.1f);
            // Squared, so a weak Draft is plainly thinner and dimmer than a full one.
            var width = Thick * (0.25f + 0.75f * shown * shown) * taper * shimmer;
            var color = (Color32)(still ? tint : Color.Lerp(tint, Color.white, Mathf.Max(0f, shimmer - 1f)));
            var centre = points[i] - transform.position;
            var side = Vector3.Cross(Vector3.up, points[Mathf.Max(i - 1, 0)] - points[Mathf.Min(i + 1, Points - 1)]).normalized;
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
