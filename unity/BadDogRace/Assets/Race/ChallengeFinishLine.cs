using UnityEngine;

/// The checkered line marks the predicted endpoint of the timed Challenge.
public class ChallengeFinishLine : MonoBehaviour
{
    const float VisibilityMeters = 350f;
    const float RoadWidth = 12f, ShortcutWidth = 7f;
    Material light, dark;

    public static ChallengeFinishLine Build(Transform parent)
    {
        var line = new GameObject("Challenge finish line").AddComponent<ChallengeFinishLine>();
        line.transform.SetParent(parent, false);
        line.light = Paint(Color.white, 1f);
        line.dark = Paint(new Color(0.04f, 0.02f, 0.07f), 0f);

        const int columns = 12;
        const float cell = RoadWidth / columns;
        for (var column = 0; column < columns; column++)
        {
            var x = (column + 0.5f) * cell - RoadWidth / 2f;
            for (var row = 0; row < 2; row++)
            {
                var paint = (column + row) % 2 == 0 ? line.light : line.dark;
                line.Block(new Vector3(x, 0.08f, (row - 0.5f) * cell), new Vector3(cell, 0.05f, cell), paint);
                line.Block(new Vector3(x, 3.4f + row * 0.35f, 0f), new Vector3(cell, 0.35f, 0.2f), paint);
            }
        }
        line.Block(new Vector3(-5.9f, 1.8f, 0f), new Vector3(0.2f, 3.6f, 0.2f), line.light);
        line.Block(new Vector3(5.9f, 1.8f, 0f), new Vector3(0.2f, 3.6f, 0.2f), line.light);
        line.gameObject.SetActive(false);
        return line;
    }

    public void Place(RaceTrack track, RaceFrame frame)
    {
        var lead = frame.finishMeters - frame.dogMeters;
        // A later lap shares the same road, but its marker belongs to that lap only.
        var visible = track.Closed && frame.hasFinish && lead <= VisibilityMeters && lead >= -10f;
        gameObject.SetActive(visible);
        if (!visible) return;

        var lane = track.LaneMeters(frame.finishShortcutIndex, frame.finishMeters);
        var pose = lane >= 0f ? track.Shortcuts[frame.finishShortcutIndex].PoseAt(lane) : track.Main.PoseAt(frame.finishMeters);
        transform.SetPositionAndRotation(pose.position, pose.rotation);
        transform.localScale = new Vector3(lane >= 0f ? ShortcutWidth / RoadWidth : 1f, 1f, 1f);
    }

    static Material Paint(Color tint, float emission)
    {
        var paint = RaceLook.Make(emission, outline: 0f);
        paint.SetColor("_Tint", tint);
        paint.SetFloat("_TintAmount", 1f);
        paint.SetColor("_RimColor", Color.black);
        return paint;
    }

    void Block(Vector3 position, Vector3 size, Material paint)
    {
        var block = GameObject.CreatePrimitive(PrimitiveType.Cube);
        block.transform.SetParent(transform, false);
        block.transform.localPosition = position;
        block.transform.localScale = size;
        block.GetComponent<Renderer>().sharedMaterial = paint;
        Destroy(block.GetComponent<Collider>());
    }

    void OnDestroy()
    {
        Destroy(light);
        Destroy(dark);
    }
}
