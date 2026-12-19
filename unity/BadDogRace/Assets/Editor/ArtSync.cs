using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

/// Copies runtime art from <repo>/assets/runtime into Resources, and imports rider models with legacy animation.
public class ArtSync : AssetPostprocessor
{
    static readonly string Repo = Path.GetFullPath("../..");
    /// Track name in the app (src/race/layouts.ts) → its folder under assets/runtime.
    static readonly (string name, string folder)[] Tracks = { ("furnace", "track-furnace/v4"), ("blue-hour", "track-blue-hour/v1") };
    /// Rider model → its revision under assets/runtime. Every revision shares the same sockets, so they mix.
    static readonly (string id, string revision)[] Riders =
    {
        ("dog-terrier", "v3"), ("dog-greyhound", "v3"),
        ("bike-coral-bmx", "v1"), ("bike-alley-cruiser", "v1"), ("bike-paper-fixie", "v1"),
        ("head-visor-cap", "v3"), ("head-neon-goggles", "v3"), ("neck-red-bandana", "v3"), ("neck-bell-collar", "v3"),
        ("placeholder-bike", "v1"), ("placeholder-head", "v1"), ("placeholder-neck", "v1"),
    };

    [System.Serializable] class RouteEntry { public string id, folder; }
    [System.Serializable] class RouteList { public RouteEntry[] routes; }

    /// Every route in assets/runtime/routes.json (id → folder under assets/runtime). None if the file is missing.
    static RouteEntry[] Routes()
    {
        var path = Path.Combine(Repo, "assets/runtime/routes.json");
        return File.Exists(path) ? JsonUtility.FromJson<RouteList>("{\"routes\":" + File.ReadAllText(path) + "}").routes : new RouteEntry[0];
    }

    [MenuItem("Race/Sync Art")]
    public static void Sync()
    {
        Directory.CreateDirectory("Assets/Resources/Riders");
        foreach (var (id, revision) in Riders)
            File.Copy(Path.Combine(Repo, $"assets/runtime/{id}/{revision}/{id}.fbx"), $"Assets/Resources/Riders/{id}.fbx", true);
        foreach (var (name, folder) in Tracks)
        {
            Directory.CreateDirectory($"Assets/Resources/Tracks/{name}");
            foreach (var file in new[] { "track.fbx", "sky.fbx", "racing-line.json" })
                File.Copy(Path.Combine(Repo, "assets/runtime", folder, file), $"Assets/Resources/Tracks/{name}/{file}", true);
        }
        var routes = Routes();
        foreach (var route in routes)
        {
            Directory.CreateDirectory($"Assets/Resources/Tracks/{route.id}");
            foreach (var file in new[] { "track.fbx", "sky.fbx", "racing-line.json", "layout.json" })
                File.Copy(Path.Combine(Repo, "assets/runtime", route.folder, file), $"Assets/Resources/Tracks/{route.id}/{file}", true);
        }
        // A route removed from routes.json must not stay in the build.
        foreach (var dir in Directory.GetDirectories("Assets/Resources/Tracks", "route-*"))
            if (!routes.Any(r => r.id == Path.GetFileName(dir))) AssetDatabase.DeleteAsset(dir.Replace('\\', '/'));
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
        foreach (var (id, _) in Riders)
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
