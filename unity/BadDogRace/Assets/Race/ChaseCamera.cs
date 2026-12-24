using UnityEngine;

/// Follows behind and above the Dog, looking ahead along the road. The view widens with speed.
public class ChaseCamera : MonoBehaviour
{
    public float back = 7.75f, up = 3.8f, landscapeFov = 62f, portraitFov = 78f, speedFov = 10f, fullSpeed = 18f;
    const float crowdBack = 1.75f, crowdUp = 1.2f;
    /// How much of the Dog's lean the view takes on.
    const float LeanShare = 0.08f;
    /// How far it moves with a Dog that slides to the roadside: all the way would take it through a sign's post.
    const float SpillShare = 0.35f;
    /// How many degrees it looks away from the Dog at most. An upright phone shows about 20 to each side.
    /// A Dog spinning at the roadside is a whole bike wide, so it gets more room.
    const float MostAside = 9f, MostAsideInSpill = 2f;
    Vector3 velocity;
    float fovVelocity, crowd, foreground;
    bool wasReducedMotion;

    /// `road` is the Dog's place on its line and `dogAt` is where it really is: a Spill carries it to the roadside.
    public void Follow(Pose road, Vector3 dogAt, Vector3 lookAt, float metersPerSecond, bool onShortcut, bool reducedMotion, bool snap, bool ridersBehind = false, float lean = 0f, bool showForeground = false, bool wideForeground = false)
    {
        // Riders on the Dog's wheel would fill the view, so pull back and look over them.
        crowd = Mathf.MoveTowards(crowd, ridersBehind ? 1f : 0f, snap ? 1f : Time.deltaTime * 0.7f);
        snap |= reducedMotion && !wasReducedMotion;
        wasReducedMotion = reducedMotion;
        var ease = Mathf.SmoothStep(0f, 1f, crowd);
        float back = this.back + crowdBack * ease, up = this.up + crowdUp * ease;
        // A lower eye line brings the nearby trail edges into view as the Dog advances.
        var foregroundTarget = showForeground && !reducedMotion
            ? 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(5f, 10f, metersPerSecond))
            : 0f;
        foreground = snap || reducedMotion ? foregroundTarget
            : Mathf.MoveTowards(foreground, foregroundTarget, Time.deltaTime);
        up -= 0.65f * foreground * (1f - ease);
        var target = Vector3.Lerp(road.position, dogAt, SpillShare) - road.rotation * Vector3.forward * back + Vector3.up * up;
        if (snap)
        {
            velocity = Vector3.zero;
            fovVelocity = 0f;
        }
        transform.position = snap ? target : Vector3.SmoothDamp(transform.position, target, ref velocity, 0.12f);
        var look = Quaternion.LookRotation((lookAt + Vector3.up * 1.0f) - transform.position, Vector3.up);
        if (!reducedMotion) look *= Quaternion.Euler(0f, 0f, -lean * LeanShare);
        transform.rotation = snap ? look : Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-6f * Time.deltaTime));
        // Round a hairpin the road ahead is far to the side, and looking all the way there would lose the Dog.
        var aside = Vector3.SignedAngle(Flat(dogAt - transform.position), Flat(transform.forward), Vector3.up);
        var most = Mathf.Lerp(MostAside, MostAsideInSpill, Vector3.Distance(dogAt, road.position) / 2f);
        transform.rotation = Quaternion.AngleAxis(Mathf.Clamp(aside, -most, most) - aside, Vector3.up) * transform.rotation;
        var cam = GetComponent<Camera>();
        var fov = cam.aspect < 1f ? portraitFov : landscapeFov;
        if (!reducedMotion) fov += speedFov * (Mathf.Clamp01(metersPerSecond / fullSpeed) - 0.5f) + (onShortcut ? 4f : 0f);
        if (wideForeground) fov += 7f * foreground;
        cam.fieldOfView = snap ? fov : Mathf.SmoothDamp(cam.fieldOfView, fov, ref fovVelocity, 0.5f);
    }

    static Vector3 Flat(Vector3 v) => new(v.x, 0f, v.z);
}
