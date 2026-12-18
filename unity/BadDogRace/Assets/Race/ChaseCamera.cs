using UnityEngine;

/// Follows behind and above the Dog, looking ahead along the road. The view widens with speed.
public class ChaseCamera : MonoBehaviour
{
    public float back = 6f, up = 2.6f, landscapeFov = 62f, portraitFov = 78f, speedFov = 10f, fullSpeed = 18f;
    Vector3 velocity;
    float fovVelocity;

    public void Follow(Pose dog, Vector3 lookAt, float metersPerSecond, bool onShortcut, bool reducedMotion, bool snap)
    {
        var target = dog.position - dog.rotation * Vector3.forward * back + Vector3.up * up;
        if (snap) velocity = Vector3.zero;
        transform.position = snap ? target : Vector3.SmoothDamp(transform.position, target, ref velocity, 0.12f);
        var look = Quaternion.LookRotation((lookAt + Vector3.up * 1.0f) - transform.position, Vector3.up);
        transform.rotation = snap ? look : Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-6f * Time.deltaTime));
        var cam = GetComponent<Camera>();
        var fov = cam.aspect < 1f ? portraitFov : landscapeFov;
        if (!reducedMotion) fov += speedFov * (Mathf.Clamp01(metersPerSecond / fullSpeed) - 0.5f) + (onShortcut ? 4f : 0f);
        cam.fieldOfView = snap ? fov : Mathf.SmoothDamp(cam.fieldOfView, fov, ref fovVelocity, 0.5f);
    }
}
