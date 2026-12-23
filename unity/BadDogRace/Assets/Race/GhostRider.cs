using UnityEngine;

/// A Time Trial's ghost: a faded copy of the rider's Rig at the frame's ghost distance. It is not in the Pack,
/// so it shelters nobody, takes no lane and moves nobody over.
public class GhostRider : MonoBehaviour
{
    const float Cadence = 85f;
    static Material material;

    Rider rider;
    readonly Balance balance = new();
    bool placed;

    public static GhostRider Build(RaceMessages.Rig rig)
    {
        var rider = Rider.Build("Ghost", rig.dog, rig.bike, rig.head, rig.neck, null, Color.white);
        if (!material) material = new Material(Resources.Load<Shader>("Race/Ghost"));
        foreach (var r in rider.GetComponentsInChildren<Renderer>(true))
        {
            var faded = new Material[r.sharedMaterials.Length];
            System.Array.Fill(faded, material);
            r.sharedMaterials = faded;
        }
        var ghost = rider.gameObject.AddComponent<GhostRider>();
        ghost.rider = rider;
        rider.gameObject.SetActive(false);
        return ghost;
    }

    /// Rides the ghost the way the Dog is ridden: on the Dog's own line, facing along it and leaning for its own speed.
    public void Follow(RaceTrack track, Pack pack, RaceFrame f, float bendReach, Vector3 camera, bool snap)
    {
        if (!f.hasGhost || !RivalPlacement.InSight(f.dogMeters, f.ghostMeters))
        {
            placed = false;
            gameObject.SetActive(false);
            return;
        }
        Vector3 At(float lead) =>
            RaceTrack.Offset(track.RoadPose(f.ghostMeters + lead), pack.Side(0, f.ghostMeters + lead)).position;
        var pose = track.RoadPose(f.ghostMeters);
        pose.position = At(0f);
        var along = At(2f) - At(-2f);
        if (along.sqrMagnitude > 0.01f) pose.rotation = Quaternion.LookRotation(along, Vector3.up);
        var lean = balance.Lean(f.ghostMeters, Cornering.Bend(At(-bendReach), pose.position, At(bendReach)), 0f, snap || !placed);
        placed = true;
        transform.SetPositionAndRotation(pose.position, pose.rotation);
        // A rider right in front of the lens would hide the race.
        var blocking = Vector3.Distance(pose.position + Vector3.up * 1.5f, camera) < 2.6f;
        gameObject.SetActive(!blocking);
        if (blocking) return;
        rider.Lean(lean);
        rider.Animate(balance.Speed > 0.5f ? Cadence : 0f, balance.Speed, f.reducedMotion);
    }
}
