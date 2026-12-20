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
}

/// Turns a Dog's joints (Head, Jaw, Ear L/R, Tail, Arm L/R) about the rider's axes, whatever axes the model file uses.
public class DogJoints
{
    class Joint { public Transform t; public Quaternion rest; public Quaternion toParent; }
    readonly Dictionary<string, Joint> joints = new();

    /// Call while the Dog is in its rest pose. `rider` faces +Z.
    public DogJoints(GameObject dog, Transform rider)
    {
        foreach (var name in new[] { "Head", "Jaw", "Ear L", "Ear R", "Tail", "Arm L", "Arm R" })
        {
            var t = dog.GetComponentsInChildren<Transform>().FirstOrDefault(x => x.name == name);
            if (t) joints[name] = new Joint { t = t, rest = t.localRotation, toParent = Quaternion.Inverse(t.parent.rotation) * rider.rotation };
        }
    }

    public void Apply(in DogPose p)
    {
        Turn("Head", Quaternion.Euler(-p.headUp, p.headYaw, p.headRoll));
        Turn("Jaw", Quaternion.Euler(p.jaw, 0, 0));
        Turn("Ear L", Quaternion.Euler(-p.earLeft, 0, p.earLeft * 0.4f));
        Turn("Ear R", Quaternion.Euler(-p.earRight, 0, -p.earRight * 0.4f));
        Turn("Tail", Quaternion.Euler(p.tailUp, p.tailYaw, 0));
        Turn("Arm L", Quaternion.Euler(-p.armLeft, 0, 0));
        Turn("Arm R", Quaternion.Euler(-p.armRight, 0, 0));
    }

    void Turn(string name, Quaternion turn)
    {
        if (!joints.TryGetValue(name, out var j)) return;
        j.t.localRotation = j.toParent * turn * Quaternion.Inverse(j.toParent) * j.rest;
    }
}
