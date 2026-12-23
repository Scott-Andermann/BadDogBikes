using System;
using System.Collections;
using System.IO;
using UnityEngine;

/// For visual checks: run a player with `-raceShots <dir>` to save screenshots during the attract loop, then quit.
/// Add `-raceClip <meters>` to save 10 seconds of riding from there instead, as 30 frames a second.
/// `-raceClipSize <width>x<height>` takes them at another shape than a phone's, such as for the app's course pictures.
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
        var director = FindAnyObjectByType<RaceDirector>();
        yield return null;
        var clip = Array.IndexOf(Environment.GetCommandLineArgs(), "-raceClip");
        if (clip >= 0)
        {
            var (width, height) = ClipSize();
            Camera.main.aspect = (float)width / height;
            director.Seek(float.Parse(Environment.GetCommandLineArgs()[clip + 1], System.Globalization.CultureInfo.InvariantCulture));
            for (var n = 0; n < 600; n++)
            {
                yield return null;
                if (n % 2 == 0) Save(Camera.main, width, height, Path.Combine(dir, $"clip-{n / 2:D3}.png"));
            }
            Application.Quit();
            yield break;
        }
        if (director && director.Track is { Shortcuts: { Length: 0 } } route)
        {
            // A route is long: visit its climb, hairpin and Speed Trap board instead of waiting for the attract ride to get there.
            var n = 0;
            foreach (var (what, meters) in Highlights(route, director.TrackName))
            {
                director.Seek(meters - 7.5f);
                var until = Time.time + 0.5f;
                while (Time.time < until) yield return null;
                Save(Camera.main, 645, 1350, Path.Combine(dir, $"shot-{n}.png"));
                Debug.Log($"[ShotTaker] shot {n}: {what} at {meters:F0} m");
                n++;
            }
        }
        else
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

    static (int width, int height) ClipSize()
    {
        var args = Environment.GetCommandLineArgs();
        var i = Array.IndexOf(args, "-raceClipSize");
        if (i < 0) return (430, 900);
        var size = Array.ConvertAll(args[i + 1].Split('x'), int.Parse);
        return (size[0], size[1]);
    }

    [Serializable] class Trap { public float brakeMeters, cornerMeters; }
    [Serializable] class Layout { public Trap[] traps; }

    /// The finish line of a loop, the steepest climb, the sharpest turn and the first Speed Traps of a route, as meters along it.
    static (string what, float meters)[] Highlights(RaceTrack route, string trackName)
    {
        const float step = 10f, window = 60f;
        var found = new System.Collections.Generic.List<(string, float)>();
        float best = 0f, climbAt = -1f, turn = 0f, turnAt = -1f;
        for (var m = 0f; m + window < route.Main.Length; m += step)
        {
            var a = route.Main.PoseAt(m); var b = route.Main.PoseAt(m + window);
            var rise = b.position.y - a.position.y;
            if (rise > best) { best = rise; climbAt = m + window / 2f; }
            var angle = Quaternion.Angle(a.rotation, b.rotation);
            if (angle > turn) { turn = angle; turnAt = m + window / 2f; }
        }
        if (route.Closed) found.Add(("finish line", route.Main.Length - 9f));
        if (climbAt >= 0f) found.Add(("climb", climbAt));
        if (turnAt >= 0f) found.Add(("hairpin", turnAt));
        var layout = Resources.Load<TextAsset>($"Tracks/{trackName}/layout");
        var traps = layout ? JsonUtility.FromJson<Layout>(layout.text).traps : null;
        if (traps is { Length: > 1 })
            foreach (var (what, i, gap) in new[] { ("trap ahead", 1, -22f), ("trap, slow enough", 0, -9f), ("trap cleared", 0, 2f), ("trap busted", 1, 2f) })
                found.Add((what, traps[i].cornerMeters + gap));
        return found.ToArray();
    }

    /// Renders into a texture: works even when the window is hidden or occluded.
    static void Save(Camera cam, int width, int height, string path)
    {
        var aspect = cam.aspect;
        cam.aspect = (float)width / height;
        var rt = RenderTexture.GetTemporary(width, height, 24, RenderTextureFormat.Default, RenderTextureReadWrite.Default, 4);
        cam.targetTexture = rt;
        cam.Render();
        cam.targetTexture = null;
        cam.aspect = aspect;
        RenderTexture.active = rt;
        var tex = new Texture2D(width, height, TextureFormat.RGB24, false);
        tex.ReadPixels(new Rect(0, 0, width, height), 0, 0);
        RenderTexture.active = null;
        RenderTexture.ReleaseTemporary(rt);
        File.WriteAllBytes(path, tex.EncodeToPNG());
        Destroy(tex);
    }
}
