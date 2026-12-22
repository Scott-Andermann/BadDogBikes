using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// One moment of a Dog's body language. Angles are in degrees; up, open and raised are positive.
/// Offsets are in the rider's own space: X right, Y up, Z forward.
public struct DogPose
{
    public Vector3 offset;
    public Vector3 dogOffset;
    public float noseUp, yaw, roll;  // the whole Rig, turned about `pivot`
    public Vector3 pivot;
    public float stretch;            // 0 = normal, negative = squashed, positive = stretched tall
    public float headUp, headYaw, headRoll, jaw, earLeft, earRight, tailUp, tailYaw, armLeft, armRight;
    public float cadence;            // extra cadence on top of riding, as a multiple
    public bool hidden;
    public float tuck;               // 0 = sitting up, 1 = down over the handlebars
}

/// Turns a Dog's joints (Head, Jaw, Ear L/R, Tail, Arm L/R) about the rider's axes, whatever axes the model file uses.
public class DogJoints
{
    class Joint { public Transform t; public Quaternion rest; public Quaternion toParent; }
    class Part { public Transform t; public Vector3 place; public Quaternion rest; public bool turned; }
    const float TuckDegrees = 22f;
    readonly Dictionary<string, Joint> joints = new();
    /// What leans forward over the saddle in a tuck. The legs stay on the pedals and the arms on the handlebars.
    readonly List<Part> torso = new();
    readonly List<Part> arms = new();
    readonly Vector3 hips;
    readonly Quaternion toModel;
    readonly float scale;
    bool tucked;

    /// Call while the Dog is in its rest pose. `rider` faces +Z.
    public DogJoints(GameObject dog, Transform rider)
    {
        foreach (var name in new[] { "Head", "Jaw", "Ear L", "Ear R", "Tail", "Arm L", "Arm R" })
        {
            var t = dog.GetComponentsInChildren<Transform>().FirstOrDefault(x => x.name == name);
            if (t) joints[name] = new Joint { t = t, rest = t.localRotation, toParent = Quaternion.Inverse(t.parent.rotation) * rider.rotation };
        }
        var seat = Named(dog, "seat_anchor");
        if (!seat) return;
        hips = seat.localPosition;
        toModel = Quaternion.Inverse(seat.parent.rotation) * rider.rotation;
        scale = 1f / Mathf.Max(1e-4f, seat.parent.lossyScale.x / rider.lossyScale.x);
        Collect(dog, seat.parent, torso, "Body", "Head", "Tail", "socket_neck");
        Collect(dog, seat.parent, arms, "Arm L", "Arm R");
    }

    static Transform Named(GameObject dog, string name) => dog.GetComponentsInChildren<Transform>().FirstOrDefault(x => x.name == name);

    static void Collect(GameObject dog, Transform parent, List<Part> into, params string[] names)
    {
        foreach (var name in names)
        {
            var t = Named(dog, name);
            if (t && t.parent == parent) into.Add(new Part { t = t, place = t.localPosition, rest = t.localRotation, turned = name is "Head" or "Tail" });
        }
    }

    public void Apply(in DogPose p)
    {
        // In a tuck the Dog still looks up the road, with its ears blown back.
        Turn("Head", Quaternion.Euler(-p.headUp - p.tuck * TuckDegrees * 0.7f, p.headYaw, p.headRoll));
        Turn("Jaw", Quaternion.Euler(p.jaw, 0, 0));
        float left = p.earLeft - 30f * p.tuck, right = p.earRight - 30f * p.tuck;
        Turn("Ear L", Quaternion.Euler(-left, 0, left * 0.4f));
        Turn("Ear R", Quaternion.Euler(-right, 0, -right * 0.4f));
        Turn("Tail", Quaternion.Euler(p.tailUp, p.tailYaw, 0));
        Turn("Arm L", Quaternion.Euler(-p.armLeft - p.tuck * 8f, 0, 0));
        Turn("Arm R", Quaternion.Euler(-p.armRight - p.tuck * 8f, 0, 0));
        Tuck(p.tuck);
    }

    /// Runs after the joints have turned, so the head and tail keep their own movement.
    void Tuck(float amount)
    {
        if (amount == 0f && !tucked) return;
        tucked = amount != 0f;
        var lean = toModel * Quaternion.Euler(TuckDegrees * amount, 0f, 0f) * Quaternion.Inverse(toModel);
        foreach (var part in torso)
        {
            part.t.localPosition = hips + lean * (part.place - hips);
            part.t.localRotation = lean * (part.turned ? part.t.localRotation : part.rest);
        }
        foreach (var arm in arms) arm.t.localPosition = arm.place + toModel * Vector3.down * (0.08f * amount * scale);
    }

    void Turn(string name, Quaternion turn)
    {
        if (!joints.TryGetValue(name, out var j)) return;
        j.t.localRotation = j.toParent * turn * Quaternion.Inverse(j.toParent) * j.rest;
    }
}
