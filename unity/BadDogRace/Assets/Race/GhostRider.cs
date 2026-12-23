using UnityEngine;

/// A Time Trial's ghost: a faded copy of the rider's Rig at the frame's ghost distance. It is not in the Pack,
/// so it shelters nobody, takes no lane and moves nobody over.
public class GhostRider : MonoBehaviour
{
    /// Meters left of the Dog's line, so the two stay apart when they are level.
    const float Aside = -0.8f;
    const float Cadence = 85f;
    static Material material;

    Rider rider;
    Vector3 lastPos;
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

    public void Follow(RaceTrack track, RaceFrame f, Vector3 camera, bool snap)
    {
        if (!f.hasGhost || !RivalPlacement.InSight(f.dogMeters, f.ghostMeters))
        {
            placed = false;
            gameObject.SetActive(false);
            return;
        }
        var side = track.DogLane + track.OnRoad(Aside);
        var pose = RaceTrack.Offset(track.Main.PoseAt(f.ghostMeters), side);
        var speed = placed && !snap && Time.deltaTime > 0f ? Vector3.Distance(pose.position, lastPos) / Time.deltaTime : 0f;
        if (speed > 60f) speed = 0f; // a teleport: the next lap's ghost starting at the line
        lastPos = pose.position;
        placed = true;
        transform.SetPositionAndRotation(pose.position, pose.rotation);
        // A rider right in front of the lens would hide the race.
        var blocking = Vector3.Distance(pose.position + Vector3.up * 1.5f, camera) < 2.6f;
        gameObject.SetActive(!blocking);
        if (blocking) return;
        rider.Animate(speed > 0.5f ? Cadence : 0f, speed, f.reducedMotion);
    }
}
