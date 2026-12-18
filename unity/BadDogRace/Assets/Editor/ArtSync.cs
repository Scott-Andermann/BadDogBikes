using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

/// Copies runtime art from <repo>/assets/runtime into Resources, and imports rider models with legacy animation.
public class ArtSync : AssetPostprocessor
{
    static readonly string Repo = Path.GetFullPath("../..");
    public const string RiderRevision = "v1";
    /// Track name in the app (src/race/layouts.ts) → its folder under assets/runtime.
    static readonly (string name, string folder)[] Tracks = { ("furnace", "track-furnace/v4"), ("blue-hour", "track-blue-hour/v1") };
    static readonly string[] Riders =
    {
        "dog-terrier", "dog-greyhound", "bike-coral-bmx", "bike-alley-cruiser", "bike-paper-fixie",
        "head-visor-cap", "head-neon-goggles", "neck-red-bandana", "neck-bell-collar",
        "placeholder-bike", "placeholder-head", "placeholder-neck",
    };

    [MenuItem("Race/Sync Art")]
    public static void Sync()
    {
        Directory.CreateDirectory("Assets/Resources/Riders");
        foreach (var id in Riders)
            File.Copy(Path.Combine(Repo, $"assets/runtime/{id}/{RiderRevision}/{id}.fbx"), $"Assets/Resources/Riders/{id}.fbx", true);
        foreach (var (name, folder) in Tracks)
        {
            Directory.CreateDirectory($"Assets/Resources/Tracks/{name}");
            foreach (var file in new[] { "track.fbx", "sky.fbx", "racing-line.json" })
                File.Copy(Path.Combine(Repo, "assets/runtime", folder, file), $"Assets/Resources/Tracks/{name}/{file}", true);
        }
        AssetDatabase.Refresh();
    }

    void OnPreprocessModel()
    {
        var importer = (ModelImporter)assetImporter;
        importer.importCameras = false;
        importer.importLights = false;
        importer.materialImportMode = ModelImporterMaterialImportMode.ImportViaMaterialDescription;
        if (assetPath.Contains("/Resources/Riders/"))
        {
            importer.animationType = ModelImporterAnimationType.Legacy;
            importer.importAnimation = true;
        }
        if (assetPath.Contains("/Resources/Tracks/")) importer.importAnimation = false;
    }

    /// Logs what the imported models contain, to check coordinates and names.
    public static void Inspect()
    {
        var track = Resources.Load<GameObject>("Tracks/furnace/track");
        foreach (var t in track.GetComponentsInChildren<Transform>().Where(t => t.name.StartsWith("rl_check")))
            Debug.Log($"[Inspect] {t.name} {t.position.x:F3} {t.position.y:F3} {t.position.z:F3}");
        foreach (var r in track.GetComponentsInChildren<Renderer>().Take(5))
            Debug.Log($"[Inspect] track renderer {r.name}: {string.Join(",", r.sharedMaterials.Select(m => m ? m.name : "null"))}");
        foreach (var id in Riders)
        {
            var go = Resources.Load<GameObject>("Riders/" + id);
            var names = string.Join(",", go.GetComponentsInChildren<Transform>().Select(t => t.name));
            var anim = go.GetComponent<Animation>();
            var clips = anim ? string.Join(",", anim.Cast<AnimationState>().Select(s => s.clip.name + ":" + s.clip.length.ToString("F2"))) : "none";
            var mats = string.Join(",", go.GetComponentsInChildren<Renderer>().SelectMany(r => r.sharedMaterials).Select(m => m ? m.name : "null").Distinct());
            Debug.Log($"[Inspect] {id} nodes={names} clips={clips} mats={mats}");
        }
    }
}
