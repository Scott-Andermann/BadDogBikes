using System;
using UnityEngine;
using UnityEngine.Rendering;

/// Red, ridged tarmac into a Speed Trap, from the rider's own braking point to the corner: where it starts is where to
/// ease off. The app says where that is, as it moves with the rider's speed (src/route/speedTraps.ts). The ridges tell it
/// from the rest of the road without color.
public class BrakeSurface : MonoBehaviour
{
    [Serializable] class Trap { public float cornerMeters, exitMeters; }
    [Serializable] class Layout { public Trap[] traps; }

    /// It grows and shrinks by one ridge and the tarmac up to the next.
    public const float Strip = 2.5f;
    const float Ridge = 0.5f;
    /// The longest it gets. Slowing from full speed to a tight corner takes about this long.
    public const float Reach = 150f;
    /// Its start stays put for smaller changes of the braking point, so it doesn't twitch with the rider's speed.
    const float Settle = 4f;
    /// How fast it grows out from the corner, in m/s. It is there well before the rider.
    const float Growth = 60f;
    /// Above the road's own lines and joints, and under the painted arrows.
    const float Lift = 0.055f;

    /// Close to each other: the ridges pass several times a second, and stronger ones would flash.
    static readonly Color32 Tarmac = new(0x86, 0x22, 0x40, 255), Worn = new(0x9A, 0x2C, 0x4A, 255);

    Mesh mesh;
    Material paint;
    MeshRenderer body;
    int strips, corners;
    float goal, shown;

    /// How far before the corner the red starts now, in meters; 0 when there is none.
    public float Meters { get; private set; }

    /// The surface for each trap in the track's layout.json, in the order the app numbers them.
    public static BrakeSurface[] BuildAll(RaceTrack track, string layoutJson, Transform parent)
    {
        var traps = layoutJson == null ? null : JsonUtility.FromJson<Layout>(layoutJson).traps;
        if (traps == null) return new BrakeSurface[0];
        var all = new BrakeSurface[traps.Length];
        for (var i = 0; i < traps.Length; i++)
        {
            // Never back into the corner before, which it would seem to be about.
            var from = i > 0 ? traps[i - 1].exitMeters : track.Closed ? traps[^1].exitMeters - track.Main.Length : 0f;
            all[i] = Build(track, traps[i].cornerMeters, Mathf.Min(Reach, traps[i].cornerMeters - from), parent);
        }
        return all;
    }

    static BrakeSurface Build(RaceTrack track, float corner, float reach, Transform parent)
    {
        var strips = Mathf.Max(0, Mathf.FloorToInt(reach / Strip));
        var half = track.WidthMeters / 2f - 0.42f; // inside the painted edge lines
        // Nearest the corner first, so showing only the first strips is showing the road up to the corner.
        var shape = new SceneryMesh();
        for (var s = 0; s < strips; s++)
        {
            Vector3 P(float before, float across) => RaceTrack.Offset(track.Main.PoseAt(corner - before), across).position + Vector3.up * Lift;
            void Band(float near, float far, Color32 color) => shape.Quad(P(far, -half), P(near, -half), P(near, half), P(far, half), color);
            var at = s * Strip;
            Band(at, at + 1f, Tarmac); // short, to follow the bends and slopes
            Band(at + 1f, at + Strip - Ridge, Tarmac);
            Band(at + Strip - Ridge, at + Strip, Worn);
        }
        var paint = RaceLook.Make(emission: 0.6f, outline: 0f);
        paint.SetColor("_RimColor", Color.black);
        var made = shape.Build("BrakeSurface", parent, paint).AddComponent<BrakeSurface>();
        made.strips = strips;
        made.paint = paint;
        made.mesh = made.GetComponent<MeshFilter>().sharedMesh;
        made.corners = strips > 0 ? (int)made.mesh.GetIndexCount(0) / strips : 0;
        made.body = made.GetComponent<MeshRenderer>();
        made.body.enabled = false;
        return made;
    }

    /// `brake` is where to ease off, in meters before the corner, 0 when there is no need to, or null when this corner is
    /// neither the next one nor just taken. It follows the braking point only until the rider gets there (`coming`). From
    /// then on, and once they are slow enough, it stays as it is through the corner; the banner says how they are doing.
    /// It takes `seconds` of its growth; Reduce Motion puts it there at once.
    public void Show(float? brake, bool coming, float seconds, bool reducedMotion)
    {
        var next = brake ?? 0f;
        if (brake == null) goal = 0f;
        else if (!coming) goal = Mathf.Max(goal, next);
        else if (goal <= 0f || Mathf.Abs(next - goal) > Settle) goal = next;
        shown = brake == null || reducedMotion ? goal : Mathf.MoveTowards(shown, goal, Growth * seconds);
        var count = Mathf.Min(strips, Mathf.FloorToInt(shown / Strip));
        if (count * Strip == Meters) return;
        Meters = count * Strip;
        body.enabled = count > 0;
        if (count == 0) return;
        var bounds = mesh.bounds;
        mesh.SetSubMesh(0, new SubMeshDescriptor(0, count * corners), MeshUpdateFlags.DontRecalculateBounds);
        mesh.bounds = bounds;
    }

    void OnDestroy()
    {
        foreach (var thing in new UnityEngine.Object[] { mesh, paint })
            if (Application.isPlaying) Destroy(thing); else DestroyImmediate(thing);
    }
}
