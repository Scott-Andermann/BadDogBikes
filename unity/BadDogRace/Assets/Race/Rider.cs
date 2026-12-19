using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// A Dog on a Bike with accessories, assembled at runtime from catalog IDs.
public class Rider : MonoBehaviour
{
    static HashSet<string> known;
    Animation dogAnim, bikeAnim;
    Transform[] wheels = new Transform[0];
    TrailRenderer trail;
    Material solid;
    Transform body;

    public static Rider Build(string name, RaceMessages.Part dog, RaceMessages.Part bike, RaceMessages.Part head,
        RaceMessages.Part neck, RaceMessages.Part trail, Color rim)
    {
        known ??= new HashSet<string>(Resources.LoadAll<GameObject>("Riders").Select(g => g.name));
        var root = new GameObject(name).AddComponent<Rider>();
        root.body = new GameObject("body").transform;
        root.body.SetParent(root.transform, false);

        var bikeGo = root.Spawn("bike", bike, rim);
        var dogGo = root.Spawn("dog", dog, rim);

        if (bikeGo && dogGo)
        {
            var seat = Find(dogGo, "seat_anchor");
            var saddle = Find(bikeGo, "saddle");
            if (seat && saddle) dogGo.transform.position += saddle.position - seat.position;
            Attach(root.Spawn("head", head, rim), Find(dogGo, "socket_head"));
            Attach(root.Spawn("neck", neck, rim), Find(dogGo, "socket_neck"));

            // Face the bike along +Z and stand it on the ground.
            var front = Find(bikeGo, "wheel_front"); var rear = Find(bikeGo, "wheel_rear");
            if (front && rear)
            {
                var fwd = Vector3.ProjectOnPlane(front.position - rear.position, Vector3.up);
                if (fwd.sqrMagnitude > 1e-6f) root.body.rotation = Quaternion.FromToRotation(fwd.normalized, Vector3.forward) * root.body.rotation;
            }
            var bounds = root.body.GetComponentsInChildren<Renderer>().Select(r => r.bounds).Aggregate((a, b) => { a.Encapsulate(b); return a; });
            root.body.position += Vector3.up * -bounds.min.y;
            root.wheels = bikeGo.GetComponentsInChildren<Transform>().Where(t => t.name.EndsWith("wheel") && t.name.Contains(" ")).ToArray();
            var socket = Find(bikeGo, "socket_trail");
            if (RaceMessages.IsSet(trail) && socket) root.AddTrail(socket, RaceMessages.ColorOf(trail, Color.cyan));
        }
        root.dogAnim = dogGo ? dogGo.GetComponentInChildren<Animation>() : null;
        root.bikeAnim = bikeGo ? bikeGo.GetComponentInChildren<Animation>() : null;
        foreach (var a in new[] { root.dogAnim, root.bikeAnim }.Where(a => a))
            foreach (AnimationState s in a) { s.wrapMode = WrapMode.Loop; a.Play(s.name); }
        return root;
    }

    GameObject Spawn(string slot, RaceMessages.Part part, Color rim)
    {
        var (model, placeholder) = RigManifest.Resolve(slot, part?.id, known);
        if (model == null) return null;
        var prefab = Resources.Load<GameObject>("Riders/" + model);
        if (!prefab) return null;
        var go = Instantiate(prefab, body, false);
        go.name = model;
        solid ??= RaceLook.Make(outline: 0.012f);
        var mat = new Material(solid);
        mat.SetColor("_RimColor", rim);
        if (placeholder) { mat.SetColor("_Tint", RaceMessages.ColorOf(part, Color.white)); mat.SetFloat("_TintAmount", 0.75f); }
        RaceLook.Apply(go, mat, mat);
        return go;
    }

    static void Attach(GameObject item, Transform socket)
    {
        if (!item || !socket) return;
        // Keep the spawned orientation: FBX import leaves the socket itself rotated.
        item.transform.SetParent(socket, true);
        item.transform.position = socket.position;
    }

    static Transform Find(GameObject go, string name) => go.GetComponentsInChildren<Transform>().FirstOrDefault(t => t.name == name);

    void AddTrail(Transform socket, Color color)
    {
        trail = socket.gameObject.AddComponent<TrailRenderer>();
        trail.time = 0.22f;
        trail.widthCurve = new AnimationCurve(new Keyframe(0, 0.14f), new Keyframe(1, 0f));
        trail.material = RaceLook.Make(emission: 1f, outline: 0f);
        trail.material.SetColor("_Tint", color);
        trail.material.SetFloat("_TintAmount", 1f);
        trail.startColor = color; trail.endColor = new Color(color.r, color.g, color.b, 0);
    }

    /// Cadence drives the pedal stroke; ground speed spins the wheels.
    public void Animate(float cadence, float metersPerSecond, bool reducedMotion)
    {
        var revPerSec = Mathf.Max(0f, cadence) / 60f;
        foreach (var a in new[] { dogAnim, bikeAnim })
            if (a) foreach (AnimationState s in a) s.speed = revPerSec;
        var spin = metersPerSecond / 0.34f * Mathf.Rad2Deg * Time.deltaTime;
        foreach (var w in wheels) w.Rotate(Vector3.right, spin, Space.Self);
        if (trail) trail.emitting = !reducedMotion && metersPerSecond > 0.5f;
    }

    /// Small bob while climbing a Shortcut, so the struggle shows.
    public void Struggle(float amount) => body.localPosition = new Vector3(0, Mathf.Abs(Mathf.Sin(Time.time * 9f)) * 0.06f * amount, 0);
}
