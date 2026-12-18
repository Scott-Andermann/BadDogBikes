using UnityEngine;

/// Follows behind and above the Dog, looking ahead along the road. Widens briefly on a Shortcut.
public class ChaseCamera : MonoBehaviour
{
    public float back = 6.5f, up = 2.8f, lookAhead = 8f, baseFov = 60f, shortcutFov = 8f;
    Vector3 velocity;
    float fovVelocity;

    public void Follow(Pose dog, Vector3 lookAt, bool onShortcut, bool reducedMotion, bool snap)
    {
        var target = dog.position - dog.rotation * Vector3.forward * back + Vector3.up * up;
        transform.position = snap ? target : Vector3.SmoothDamp(transform.position, target, ref velocity, 0.25f);
        var look = Quaternion.LookRotation((lookAt + Vector3.up * 1.0f) - transform.position, Vector3.up);
        transform.rotation = snap ? look : Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-6f * Time.deltaTime));
        var cam = GetComponent<Camera>();
        var fov = baseFov + (onShortcut && !reducedMotion ? shortcutFov : 0f);
        cam.fieldOfView = Mathf.SmoothDamp(cam.fieldOfView, fov, ref fovVelocity, 0.4f);
    }
}
