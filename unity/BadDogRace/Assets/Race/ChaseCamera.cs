using UnityEngine;

/// Follows behind and above the Dog, looking ahead along the road. The view widens with speed.
public class ChaseCamera : MonoBehaviour
{
    public float back = 6f, up = 2.6f, landscapeFov = 62f, portraitFov = 78f, speedFov = 10f, fullSpeed = 18f;
    const float crowdBack = 3.5f, crowdUp = 2.4f;
    /// How much of the Dog's lean the view takes on.
    const float LeanShare = 0.08f;
    Vector3 velocity;
    float fovVelocity, crowd;

    /// `road` is the Dog's place on its line and `dogAt` is where it really is: a Spill carries it to the roadside.
    public void Follow(Pose road, Vector3 dogAt, Vector3 lookAt, float metersPerSecond, bool onShortcut, bool reducedMotion, bool snap, bool ridersBehind = false, float lean = 0f)
    {
        // Riders on the Dog's wheel would fill the view, so pull back and look over them.
        crowd = Mathf.MoveTowards(crowd, ridersBehind ? 1f : 0f, snap ? 1f : Time.deltaTime * 0.7f);
        var ease = Mathf.SmoothStep(0f, 1f, crowd);
        float back = this.back + crowdBack * ease, up = this.up + crowdUp * ease;
        // Round a hairpin the road ahead is off to the side, and looking there would lose a Dog on the far roadside.
        lookAt = Vector3.Lerp(lookAt, dogAt + road.rotation * Vector3.forward * 10f, Vector3.Distance(dogAt, road.position));
        var target = dogAt - road.rotation * Vector3.forward * back + Vector3.up * up;
        if (snap) velocity = Vector3.zero;
        transform.position = snap ? target : Vector3.SmoothDamp(transform.position, target, ref velocity, 0.12f);
        var look = Quaternion.LookRotation((lookAt + Vector3.up * 1.0f) - transform.position, Vector3.up);
        if (!reducedMotion) look *= Quaternion.Euler(0f, 0f, -lean * LeanShare);
        transform.rotation = snap ? look : Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-6f * Time.deltaTime));
        var cam = GetComponent<Camera>();
        var fov = cam.aspect < 1f ? portraitFov : landscapeFov;
        if (!reducedMotion) fov += speedFov * (Mathf.Clamp01(metersPerSecond / fullSpeed) - 0.5f) + (onShortcut ? 4f : 0f);
        cam.fieldOfView = snap ? fov : Mathf.SmoothDamp(cam.fieldOfView, fov, ref fovVelocity, 0.5f);
    }
}
