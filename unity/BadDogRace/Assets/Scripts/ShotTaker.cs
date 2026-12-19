using System;
using System.Collections;
using System.IO;
using UnityEngine;

/// For visual checks: run a player with `-raceShots <dir>` to save screenshots during the attract loop, then quit.
public class ShotTaker : MonoBehaviour
{
    static readonly float[] Times = { 2f, 6f, 8f, 14f, 24.5f, 26f, 40f };

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot()
    {
        var args = Environment.GetCommandLineArgs();
        var i = Array.IndexOf(args, "-raceShots");
        if (i < 0 || i + 1 >= args.Length) return;
        Debug.Log($"[ShotTaker] saving to {args[i + 1]}");
        var go = new GameObject("ShotTaker").AddComponent<ShotTaker>();
        go.StartCoroutine(go.Take(args[i + 1]));
    }

    IEnumerator Take(string dir)
    {
        Directory.CreateDirectory(dir);
        // Fixed steps, as fast as they render: a sleeping display would otherwise stall the run.
        QualitySettings.vSyncCount = 0;
        Time.captureFramerate = 60;
        var start = Time.time;
        for (var n = 0; n < Times.Length; n++)
        {
            while (Time.time - start < Times[n]) yield return null;
            var cam = Camera.main;
            Save(cam, 645, 1350, Path.Combine(dir, $"shot-{n}.png"));
            Debug.Log($"[ShotTaker] shot {n} at {Time.time - start:F1}s");
        }
        // Each rider up close, from the front and from behind.
        foreach (var rider in FindObjectsByType<Rider>())
            foreach (var (view, offset) in new[] { ("front", new Vector3(1.9f, 1.6f, 2.2f)), ("back", new Vector3(1.6f, 1.9f, -2.4f)) })
            {
                var cam = Camera.main;
                var (pos, rot, fov) = (cam.transform.position, cam.transform.rotation, cam.fieldOfView);
                cam.transform.position = rider.transform.TransformPoint(offset);
                cam.transform.LookAt(rider.transform.TransformPoint(new Vector3(0, 1.05f, 0)));
                cam.fieldOfView = 42f;
                Save(cam, 1000, 1000, Path.Combine(dir, $"{rider.name}-{view}.png"));
                cam.transform.SetPositionAndRotation(pos, rot);
                cam.fieldOfView = fov;
            }
        yield return new WaitForSeconds(1f);
        Application.Quit();
    }

    /// Renders into a texture: works even when the window is hidden or occluded.
    static void Save(Camera cam, int width, int height, string path)
    {
        var rt = RenderTexture.GetTemporary(width, height, 24, RenderTextureFormat.Default, RenderTextureReadWrite.Default, 4);
        cam.targetTexture = rt;
        cam.Render();
        cam.targetTexture = null;
        RenderTexture.active = rt;
        var tex = new Texture2D(width, height, TextureFormat.RGB24, false);
        tex.ReadPixels(new Rect(0, 0, width, height), 0, 0);
        RenderTexture.active = null;
        RenderTexture.ReleaseTemporary(rt);
        File.WriteAllBytes(path, tex.EncodeToPNG());
    }
}
