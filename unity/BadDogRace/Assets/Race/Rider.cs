using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// A Dog on a Bike with accessories, assembled at runtime from catalog IDs.
public class Rider : MonoBehaviour
{
    static HashSet<string> known;
    Animation dogAnim, bikeAnim;
    Transform[] wheels = new Transform[0];
    TrailEffect trail;
    Transform trailSocket;
    public Color TrailColor { get; private set; }
    Material solid;
    Transform stunt, body; // stunt carries poses; body carries the model's own placement
    DogJoints joints;
    Transform dogModel;
    Vector3 seatPosition;
    bool dismounted;
    readonly Dictionary<string, Transform> parts = new();
    readonly Dictionary<string, Vector3> partScale = new();
    string[] popping = new string[0];
    float popAt;
    string lastSpill;
    float lastSpillAge;

    public static Rider Build(string name, RaceMessages.Part dog, RaceMessages.Part bike, RaceMessages.Part head,
        RaceMessages.Part neck, RaceMessages.Part trail, Color rim)
    {
        known ??= new HashSet<string>(Resources.LoadAll<GameObject>("Riders").Select(g => g.name));
        var root = new GameObject(name).AddComponent<Rider>();
        root.stunt = new GameObject("stunt").transform;
        root.stunt.SetParent(root.transform, false);
        root.body = new GameObject("body").transform;
        root.body.SetParent(root.stunt, false);
        root.TrailColor = RaceMessages.ColorOf(trail, rim);

        var bikeGo = root.Spawn("bike", bike, rim);
        var dogGo = root.Spawn("dog", dog, rim);

        if (bikeGo && dogGo)
        {
            var seat = Find(dogGo, "seat_anchor");
            var saddle = Find(bikeGo, "saddle");
            if (seat && saddle) dogGo.transform.position += saddle.position - seat.position;
            Attach(root.Spawn("head", head, rim), Find(dogGo, "socket_head"), seat);
            Attach(root.Spawn("neck", neck, rim), Find(dogGo, "socket_neck"), seat);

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
            var socket = root.trailSocket = Find(bikeGo, "socket_trail");
            if (RaceMessages.IsSet(trail) && socket) root.trail = TrailEffect.Attach(socket, trail.id, RaceMessages.ColorOf(trail, Color.cyan));
        }
        if (dogGo)
        {
            root.joints = new DogJoints(dogGo, root.transform);
            root.dogModel = dogGo.transform;
            root.seatPosition = root.dogModel.localPosition;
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
        parts[slot] = go.transform;
        partScale[slot] = go.transform.localScale;
        solid ??= RaceLook.Make(outline: 0.012f);
        var mat = new Material(solid);
        mat.SetColor("_RimColor", rim);
        if (placeholder) { mat.SetColor("_Tint", RaceMessages.ColorOf(part, Color.white)); mat.SetFloat("_TintAmount", 0.75f); }
        RaceLook.Apply(go, mat, mat);
        return go;
    }

    static void Attach(GameObject item, Transform socket, Transform seat)
    {
        if (!item || !socket) return;
        // Sockets inherit their joint's axes, so the part keeps the upright rotation it shares with the Dog's model.
        if (seat) item.transform.localScale *= socket.lossyScale.x / seat.lossyScale.x;
        item.transform.position = socket.position;
        item.transform.SetParent(socket, true);
    }

    static Transform Find(GameObject go, string name) => go.GetComponentsInChildren<Transform>().FirstOrDefault(t => t.name == name);

    /// Cadence drives the pedal stroke; ground speed spins the wheels.
    /// `treadmill` is how fast the air moves past a Bike that stays in place, as on the menu stage.
    public void Animate(float cadence, float metersPerSecond, bool reducedMotion, Vector3 treadmill = default, float surge = 0f)
    {
        var revPerSec = Mathf.Max(0f, cadence) / 60f;
        foreach (var a in new[] { dogAnim, bikeAnim })
            if (a) foreach (AnimationState s in a) s.speed = revPerSec;
        var spin = metersPerSecond / 0.34f * Mathf.Rad2Deg * Time.deltaTime;
        foreach (var w in wheels) w.Rotate(Vector3.right, spin, Space.Self);
        if (trail) trail.Drive(metersPerSecond, !reducedMotion && metersPerSecond > 0.5f, treadmill, surge);
        PopParts();
    }

    /// Body language and stunts; DogPose's default is the riding pose.
    public void SetPose(in DogPose p)
    {
        joints?.Apply(p);
        var turn = Quaternion.Euler(-p.noseUp, p.yaw, p.roll);
        var tall = 1 + p.stretch;
        var scale = p.hidden ? Vector3.zero : new Vector3(1 / Mathf.Sqrt(tall), tall, 1 / Mathf.Sqrt(tall));
        stunt.localScale = scale;
        stunt.localRotation = turn;
        stunt.localPosition = p.offset + p.pivot - turn * p.pivot;
        var offBike = p.dogOffset.sqrMagnitude > 0f;
        if (dogModel && (offBike || dismounted))
            dogModel.localPosition = seatPosition + Quaternion.Inverse(turn * body.localRotation) * p.dogOffset;
        dismounted = offBike;
    }

    /// Tips the Rig over its tires, right for positive degrees. The Dog keeps its head more level and looks into the turn.
    /// `tuck` brings it down over the handlebars, from 0 to 1.
    public void Lean(float degrees, float tuck = 0f) =>
        SetPose(new DogPose { roll = -degrees, headRoll = degrees * 0.4f, headYaw = degrees * 0.7f, tuck = tuck });

    public void RidePose(float lean, string spill, float age, float repair, bool reducedMotion, float turn, float tuck = 0f)
    {
        if (SpillMoves.Active(spill))
        {
            SetPose(SpillMoves.At(spill, age, repair, reducedMotion, turn));
            if (!reducedMotion && age < 0.5f && (spill != lastSpill || age < lastSpillAge))
                Burst.Dust(transform.position - transform.forward * 0.55f);
        }
        else Lean(lean, tuck);
        lastSpill = spill;
        lastSpillAge = age;
    }

    /// Newly fitted parts bounce up to size.
    public void Pop(string[] slots) { popping = slots; popAt = Time.time; PopParts(); }

    void PopParts()
    {
        if (popping.Length == 0) return;
        var u = Mathf.Clamp01((Time.time - popAt) / 0.5f);
        var size = u >= 1 ? 1 : 1 + Mathf.Pow(2, -9 * u) * Mathf.Sin((u * 9 - 0.75f) * 2.1f) * 0.8f;
        foreach (var slot in popping)
            if (parts.TryGetValue(slot, out var t) && t) t.localScale = partScale[slot] * Mathf.Max(0.05f, size);
        if (u >= 1) popping = new string[0];
    }

    /// Where the Trail leaves the Bike, facing as the rider does.
    public Pose TrailPose => new Pose(trailSocket ? trailSocket.position : transform.position, transform.rotation);

    public Vector3 PartPosition(string slot) =>
        slot == "trail" && trail ? trail.transform.position
        : slot is "head" or "neck" && parts.TryGetValue(slot, out var t) && t ? t.position
        : transform.position + Vector3.up * (slot == "bike" ? 0.5f : 1.2f) * transform.lossyScale.y;

    /// How far in front of the rider's origin a wheel touches down.
    public float WheelZ(string socket, float fallback)
    {
        var t = GetComponentsInChildren<Transform>().FirstOrDefault(x => x.name == socket);
        return t ? transform.InverseTransformPoint(t.position).z : fallback;
    }

    /// Small bob while climbing a Shortcut, so the struggle shows.
    public void Struggle(float amount) => body.localPosition = new Vector3(0, Mathf.Abs(Mathf.Sin(Time.time * 9f)) * 0.06f * amount, 0);
}
