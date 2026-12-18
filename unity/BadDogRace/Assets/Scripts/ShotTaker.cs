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
            // Render the main camera into a texture: works even when the window is hidden or occluded.
            var cam = Camera.main;
            var rt = RenderTexture.GetTemporary(645, 1350, 24);
            cam.targetTexture = rt;
            cam.Render();
            cam.targetTexture = null;
            RenderTexture.active = rt;
            var tex = new Texture2D(645, 1350, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, 645, 1350), 0, 0);
            RenderTexture.active = null;
            RenderTexture.ReleaseTemporary(rt);
            File.WriteAllBytes(Path.Combine(dir, $"shot-{n}.png"), tex.EncodeToPNG());
            Debug.Log($"[ShotTaker] shot {n} at {Time.time - start:F1}s");
        }
        yield return new WaitForSeconds(1f);
        Application.Quit();
    }
}
