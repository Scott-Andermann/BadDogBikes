using UnityEngine;

/// A hazard boom across a Shortcut entry: raised and glowing while the Shortcut is open to the Dog.
public class ShortcutGate : MonoBehaviour
{
    Transform boom;
    float angle;

    public static ShortcutGate Build(Pose entry, Material post, Material glow)
    {
        var gate = new GameObject("ShortcutGate").AddComponent<ShortcutGate>();
        gate.transform.SetPositionAndRotation(entry.position, entry.rotation);
        var right = Vector3.right * 3.4f;
        var pole = GameObject.CreatePrimitive(PrimitiveType.Cube);
        pole.transform.SetParent(gate.transform, false);
        pole.transform.localPosition = -right + Vector3.up * 0.7f;
        pole.transform.localScale = new Vector3(0.3f, 1.4f, 0.3f);
        pole.GetComponent<Renderer>().sharedMaterial = post;
        var hinge = new GameObject("hinge").transform;
        hinge.SetParent(gate.transform, false);
        hinge.localPosition = -right + Vector3.up * 1.3f;
        var bar = GameObject.CreatePrimitive(PrimitiveType.Cube);
        bar.transform.SetParent(hinge, false);
        bar.transform.localPosition = new Vector3(3.4f, 0, 0);
        bar.transform.localScale = new Vector3(6.8f, 0.25f, 0.25f);
        bar.GetComponent<Renderer>().sharedMaterial = glow;
        foreach (var c in gate.GetComponentsInChildren<Collider>()) Object.Destroy(c);
        gate.boom = hinge;
        return gate;
    }

    /// Open while the Shortcut can be taken or is being ridden; shut otherwise.
    public void SetOpen(bool open)
    {
        angle = Mathf.MoveTowards(angle, open ? 80f : 0f, 160f * Time.deltaTime);
        boom.localRotation = Quaternion.Euler(0, 0, angle);
    }
}
