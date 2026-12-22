using System;
using System.Collections.Generic;
using UnityEngine;

/// An arch over a corner's entry showing the rider's target for the Speed Trap. It lights amber on the way in, flashes
/// red while the rider has to be off the pedals, turns green once they are slow enough, and bursts green or red as they ride under it.
/// A symbol on both sides of the number says the same without color: down arrows, a square, a check mark and a cross. The app decides which (src/route/speedTraps.ts).
public class TrapBanner : MonoBehaviour
{
    [Serializable] class Trap { public float cornerMeters, targetKmh; }
    [Serializable] class Layout { public Trap[] traps; }

    const float Low = 3.5f, High = 5f; // clear of the chase camera
    static readonly Color Amber = new Color(1f, 0.64f, 0.2f), Green = new Color(0.2f, 0.95f, 0.5f), Red = new Color(1f, 0.16f, 0.26f);

    /// Segments of a digit: top, upper left, upper right, middle, lower left, lower right, bottom.
    static readonly string[] Digits = { "1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011" };

    class Look { public Material unlit, amber, green, red; }

    /// Where it stands, in meters along the track.
    public float Meters { get; private set; }
    /// The number on it.
    public int Kmh { get; private set; }
    Look look;
    MeshRenderer lights;
    readonly Dictionary<string, MeshRenderer> symbols = new();
    string state;
    bool reducedMotion;
    /// Only the frame and the number flash. The symbol stays lit.
    public bool Flashing => state == "stop" && !reducedMotion;
    /// Flashes a second: easy to notice, and well under the three that can trigger seizures.
    const float FlashRate = 2f;

    /// Where each trap in a track's layout.json is, in meters along it.
    public static float[] CornerMeters(string layoutJson) =>
        Array.ConvertAll(JsonUtility.FromJson<Layout>(layoutJson).traps ?? new Trap[0], trap => trap.cornerMeters);

    /// One banner for each trap in the track's layout.json, in the order the app numbers them.
    /// `corner` is the share of the posted speeds the rider is allowed.
    public static TrapBanner[] BuildAll(RaceTrack track, string layoutJson, Transform parent, float corner = 1f)
    {
        var traps = layoutJson == null ? null : JsonUtility.FromJson<Layout>(layoutJson).traps;
        if (traps == null) return new TrapBanner[0];
        var frame = Tinted(new Color(0.1f, 0.07f, 0.17f), 0f);
        var look = new Look { unlit = Tinted(Amber * 0.5f, 1f), amber = Tinted(Amber, 2f), green = Tinted(Green, 2f), red = Tinted(Red, 2f) };
        return Array.ConvertAll(traps, trap => Build(track, trap, corner, frame, look, parent));
    }

    static Material Tinted(Color color, float emission)
    {
        var m = RaceLook.Make(emission, outline: 0f);
        m.SetColor("_RimColor", Color.black);
        m.SetColor("_Tint", color);
        m.SetFloat("_TintAmount", 1f);
        return m;
    }

    static TrapBanner Build(RaceTrack track, Trap trap, float corner, Material frame, Look look, Transform parent)
    {
        var banner = new GameObject("TrapBanner").AddComponent<TrapBanner>();
        banner.Meters = trap.cornerMeters;
        // Halves go up, as in the app's own text; the sliver keeps 25 x 1.02 from landing just under 25.5.
        banner.Kmh = Mathf.FloorToInt(trap.targetKmh * corner + 0.501f);
        banner.look = look;
        var pose = track.Main.PoseAt(trap.cornerMeters);
        // Upright on a slope, facing along the road.
        var ahead = Vector3.ProjectOnPlane(pose.rotation * Vector3.forward, Vector3.up);
        banner.transform.SetPositionAndRotation(pose.position, Quaternion.LookRotation(ahead, Vector3.up));
        banner.transform.SetParent(parent, true);

        var post = track.WidthMeters / 2f + 0.45f;
        List<CombineInstance> dark = new(), lit = new();
        foreach (var side in new[] { -post, post })
        {
            Box(dark, new Vector3(side, High / 2f - 0.6f, 0f), new Vector3(0.3f, High + 1.2f, 0.3f));
            Box(lit, new Vector3(side, Low / 2f + 0.2f, -0.18f), new Vector3(0.12f, Low - 0.8f, 0.06f));
        }
        Box(dark, new Vector3(0f, (Low + High) / 2f, 0f), new Vector3(2f * post, High - Low, 0.16f));
        foreach (var edge in new[] { Low + 0.07f, High - 0.07f })
            Box(lit, new Vector3(0f, edge, -0.1f), new Vector3(2f * post, 0.12f, 0.1f));
        Number(lit, banner.Kmh.ToString());

        Part(banner.transform, "frame", dark, frame);
        banner.lights = Part(banner.transform, "lights", lit, look.unlit);
        banner.BuildSymbols();
        return banner;
    }

    static void Number(List<CombineInstance> into, string text)
    {
        const float wide = 0.5f, tall = 0.94f, line = 0.13f, step = 0.8f;
        var middle = (Low + High) / 2f;
        for (var i = 0; i < text.Length; i++)
        {
            var x = (i - (text.Length - 1) / 2f) * step;
            var on = Digits[text[i] - '0'];
            for (var s = 0; s < 7; s++)
            {
                if (on[s] == '0') continue;
                var flat = s % 3 == 0;
                var at = flat ? new Vector3(x, middle + (3 - s) / 3 * (tall - line) / 2f, -0.1f)
                    : new Vector3(x + (s % 3 == 1 ? -1f : 1f) * (wide - line) / 2f, middle + (s < 3 ? 1f : -1f) * tall / 4f, -0.1f);
                Box(into, at, flat ? new Vector3(wide, line, 0.1f) : new Vector3(line, tall / 2f, 0.1f));
            }
        }
    }

    void BuildSymbols()
    {
        static Vector2 At(float x, float y) => new(x, y);
        symbols["slow"] = Symbol("symbol-slow", look.amber, new[] { At(-0.4f, 0.4f), At(0f, 0.05f), At(0.4f, 0.4f) }, new[] { At(-0.4f, 0f), At(0f, -0.35f), At(0.4f, 0f) });
        symbols["stop"] = Symbol("symbol-stop", look.red);
        symbols["ready"] = symbols["cleared"] = Symbol("symbol-check", look.green, new[] { At(-0.42f, 0f), At(-0.12f, -0.34f), At(0.44f, 0.38f) });
        symbols["busted"] = Symbol("symbol-cross", look.red, new[] { At(-0.36f, 0.36f), At(0.36f, -0.36f) }, new[] { At(-0.36f, -0.36f), At(0.36f, 0.36f) });
    }

    /// Strokes through the given points on both sides of the number, or a filled square without any.
    MeshRenderer Symbol(string name, Material material, params Vector2[][] strokes)
    {
        var boxes = new List<CombineInstance>();
        foreach (var x in new[] { -1.45f, 1.45f })
        {
            var centre = new Vector3(x, (Low + High) / 2f, -0.14f);
            if (strokes.Length == 0) Box(boxes, centre, new Vector3(0.78f, 0.78f, 0.1f));
            foreach (var stroke in strokes)
                for (var i = 0; i + 1 < stroke.Length; i++)
                {
                    var along = stroke[i + 1] - stroke[i];
                    var turn = Quaternion.Euler(0f, 0f, Mathf.Atan2(along.y, along.x) * Mathf.Rad2Deg);
                    Box(boxes, centre + (Vector3)((stroke[i] + stroke[i + 1]) / 2f), new Vector3(along.magnitude + 0.16f, 0.2f, 0.1f), turn);
                }
        }
        var part = Part(transform, name, boxes, material);
        part.enabled = false;
        return part;
    }

    static Mesh cube;

    static void Box(List<CombineInstance> into, Vector3 centre, Vector3 size, Quaternion? turn = null)
    {
        if (!cube)
        {
            var source = GameObject.CreatePrimitive(PrimitiveType.Cube);
            cube = source.GetComponent<MeshFilter>().sharedMesh;
            if (Application.isPlaying) Destroy(source); else DestroyImmediate(source);
        }
        into.Add(new CombineInstance { mesh = cube, transform = Matrix4x4.TRS(centre, turn ?? Quaternion.identity, size) });
    }

    static MeshRenderer Part(Transform parent, string name, List<CombineInstance> boxes, Material material)
    {
        var part = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
        part.transform.SetParent(parent, false);
        var mesh = new Mesh { name = name };
        mesh.CombineMeshes(boxes.ToArray());
        part.GetComponent<MeshFilter>().sharedMesh = mesh;
        var renderer = part.GetComponent<MeshRenderer>();
        renderer.sharedMaterial = material;
        return renderer;
    }

    void OnDestroy()
    {
        foreach (var part in GetComponentsInChildren<MeshFilter>()) Destroy(part.sharedMesh);
    }

    /// `next` is the app's state for this trap, or null when it is unlit.
    public void Show(string next, bool reducedMotion)
    {
        if (next == state && reducedMotion == this.reducedMotion) return;
        var changed = next != state;
        state = next;
        this.reducedMotion = reducedMotion;
        lights.sharedMaterial = next switch { "slow" => look.amber, "ready" or "cleared" => look.green, "stop" or "busted" => look.red, _ => look.unlit };
        foreach (var symbol in symbols.Values) symbol.enabled = false;
        if (next != null && symbols.TryGetValue(next, out var shown)) shown.enabled = true;
        if (!changed || reducedMotion || next is not ("cleared" or "busted")) return;
        // In front of the rider, who has just passed under.
        var at = transform.position + transform.forward * 3f + Vector3.up * 2.6f;
        Burst.Shards(at, next == "cleared" ? Green : Red, 60, 6f, 0.14f);
    }

    void Update()
    {
        if (Flashing) lights.sharedMaterial = Mathf.Repeat(Time.time * FlashRate, 1f) < 0.6f ? look.red : look.unlit;
    }

    /// The attract ride's states, for previews: the even traps are cleared and the odd ones busted.
    public static TrapSign[] Preview(TrapBanner[] banners, RaceTrack track, float meters)
    {
        var signs = new List<TrapSign>();
        var here = track.Closed ? Mathf.Repeat(meters, track.Main.Length) : meters;
        for (var i = 0; i < banners.Length; i++)
        {
            var bust = i % 2 == 1;
            var gap = banners[i].Meters - here;
            if (gap > 0f && gap < 45f) signs.Add(new TrapSign { index = i, state = gap > 25f ? "slow" : bust ? "stop" : "ready" });
            else if (gap <= 0f && gap > -15f) signs.Add(new TrapSign { index = i, state = bust ? "busted" : "cleared" });
        }
        return signs.ToArray();
    }
}
