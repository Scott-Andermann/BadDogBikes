using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

/// Copies runtime art from <repo>/assets/runtime into Resources, and imports rider models with legacy animation.
public class ArtSync : AssetPostprocessor
{
    static readonly string Repo = Path.GetFullPath("../..");
    /// Track name in the app (src/race/layouts.ts) → its folder under assets/runtime.
    static readonly (string name, string folder)[] Tracks = { ("furnace", "track-furnace/v4"), ("blue-hour", "track-blue-hour/v1"), ("violet-heights", "track-violet-heights/v1") };
    /// Every rider part under assets/runtime, at its newest revision: adding a model needs no change here.
    static (string id, string file)[] Riders() =>
        Directory.GetDirectories(Path.Combine(Repo, "assets/runtime"))
            .Select(Path.GetFileName)
            .Where(id => new[] { "dog-", "bike-", "head-", "neck-", "placeholder-" }.Any(id.StartsWith))
            .Select(id => (id, Directory.GetDirectories(Path.Combine(Repo, "assets/runtime", id), "v*")
                .OrderBy(d => int.Parse(Path.GetFileName(d).Substring(1))).Last() + $"/{id}.fbx"))
            .ToArray();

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
        foreach (var (id, file) in Riders()) File.Copy(file, $"Assets/Resources/Riders/{id}.fbx", true);
        Directory.CreateDirectory("Assets/Resources/Kennel");
        File.Copy(Path.Combine(Repo, "assets/runtime/kennel-garage/v1/garage.fbx"), "Assets/Resources/Kennel/garage.fbx", true);
        foreach (var (name, folder) in Tracks)
        {
            Directory.CreateDirectory($"Assets/Resources/Tracks/{name}");
            foreach (var file in new[] { "track.fbx", "sky.fbx", "racing-line.json" })
                File.Copy(Path.Combine(Repo, "assets/runtime", folder, file), $"Assets/Resources/Tracks/{name}/{file}", true);
            CopyScenery(name);
        }
        Directory.CreateDirectory("Assets/Resources/Shops");
        File.Copy(Path.Combine(Repo, "assets/runtime/neon-shops/v1/shops.png"), "Assets/Resources/Shops/shops.png", true);
        File.Copy(Path.Combine(Repo, "assets/runtime/neon-shops/v1/shops.json"), "Assets/Resources/Shops/shops-list.json", true);
        Directory.CreateDirectory("Assets/Resources/Rainforest");
        foreach (var sheet in new[] { "trunks", "vines", "plants", "rocks" })
            File.Copy(Path.Combine(Repo, $"assets/source/rainforest-{sheet}/v1/{sheet}.png"), $"Assets/Resources/Rainforest/{sheet}.png", true);
        Directory.CreateDirectory("Assets/Resources/Caldera");
        foreach (var sheet in new[] { "mushrooms", "guardians", "lava" })
            File.Copy(Path.Combine(Repo, $"assets/source/caldera-{sheet}/v1/{sheet}.png"), $"Assets/Resources/Caldera/{sheet}.png", true);
        var routes = Routes();
        foreach (var route in routes)
        {
            Directory.CreateDirectory($"Assets/Resources/Tracks/{route.id}");
            foreach (var file in new[] { "track.fbx", "sky.fbx", "racing-line.json", "layout.json" })
                File.Copy(Path.Combine(Repo, "assets/runtime", route.folder, file), $"Assets/Resources/Tracks/{route.id}/{file}", true);
            CopyScenery(route.id);
        }
        // A route removed from routes.json must not stay in the build.
        foreach (var dir in Directory.GetDirectories("Assets/Resources/Tracks", "route-*"))
            if (!routes.Any(r => r.id == Path.GetFileName(dir))) AssetDatabase.DeleteAsset(dir.Replace('\\', '/'));
        AssetDatabase.Refresh();
    }

    static void CopyScenery(string name)
    {
        var scenery = Path.Combine(Repo, "assets/scenery", name + ".json");
        var copy = $"Assets/Resources/Tracks/{name}/scenery.json";
        if (File.Exists(scenery)) File.Copy(scenery, copy, true);
        else if (File.Exists(copy)) AssetDatabase.DeleteAsset(copy);
    }

    /// Cutout sheets use ASTC on the phone and preserve their silhouettes in mipmaps.
    void OnPreprocessTexture()
    {
        var sheets = assetPath.Contains("/Resources/Rainforest/") || assetPath.Contains("/Resources/Caldera/");
        if (!sheets && !assetPath.Contains("/Resources/Shops/")) return;
        var importer = (TextureImporter)assetImporter;
        if (sheets) importer.npotScale = TextureImporterNPOTScale.None;
        importer.wrapMode = TextureWrapMode.Clamp;
        importer.mipMapsPreserveCoverage = true;
        importer.alphaTestReferenceValue = 0.5f;
        importer.alphaIsTransparency = true;
        importer.maxTextureSize = 2048;
        var phone = importer.GetPlatformTextureSettings("iPhone");
        phone.overridden = true;
        phone.maxTextureSize = 2048;
        phone.format = TextureImporterFormat.ASTC_6x6;
        importer.SetPlatformTextureSettings(phone);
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
        if (assetPath.Contains("/Resources/Tracks/") || assetPath.Contains("/Resources/Kennel/")) importer.importAnimation = false;
    }

    /// Logs what the imported models contain, to check coordinates and names.
    public static void Inspect()
    {
        var track = Resources.Load<GameObject>("Tracks/furnace/track");
        foreach (var t in track.GetComponentsInChildren<Transform>().Where(t => t.name.StartsWith("rl_check")))
            Debug.Log($"[Inspect] {t.name} {t.position.x:F3} {t.position.y:F3} {t.position.z:F3}");
        foreach (var r in track.GetComponentsInChildren<Renderer>().Take(5))
            Debug.Log($"[Inspect] track renderer {r.name}: {string.Join(",", r.sharedMaterials.Select(m => m ? m.name : "null"))}");
        foreach (var (id, _) in Riders())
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
