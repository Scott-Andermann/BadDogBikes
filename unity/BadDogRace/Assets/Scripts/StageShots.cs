using System;
using System.Collections;
using System.IO;
using UnityEngine;

/// For visual checks of the menu stage: run a player with `-stageShots <dir> <file>`, where each line of the
/// file is `<seconds to wait>|<stage message>`. Saves one picture per line, then quits.
public class StageShots : MonoBehaviour
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot()
    {
        var args = Environment.GetCommandLineArgs();
        var i = Array.IndexOf(args, "-stageShots");
        if (i < 0 || i + 2 >= args.Length) return;
        var go = new GameObject("StageShots").AddComponent<StageShots>();
        go.StartCoroutine(go.Take(args[i + 1], File.ReadAllLines(args[i + 2])));
    }

    IEnumerator Take(string dir, string[] lines)
    {
        Directory.CreateDirectory(dir);
        QualitySettings.vSyncCount = 0;
        Time.captureFramerate = 60;
        var rt = new RenderTexture(480, 520, 24);
        yield return null;
        for (var n = 0; n < lines.Length; n++)
        {
            var bar = lines[n].IndexOf('|');
            var wait = float.Parse(lines[n].Substring(0, bar), System.Globalization.CultureInfo.InvariantCulture);
            RaceMessages.Receive(lines[n].Substring(bar + 1));
            Camera.main.aspect = 480f / 520f;
            for (var start = Time.time; Time.time - start < wait;) yield return null;
            var cam = Camera.main;
            cam.targetTexture = rt;
            cam.Render();
            cam.targetTexture = null;
            RenderTexture.active = rt;
            var tex = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
            RenderTexture.active = null;
            File.WriteAllBytes(Path.Combine(dir, $"{n:00}.png"), tex.EncodeToPNG());
        }
        Application.Quit();
    }
}
