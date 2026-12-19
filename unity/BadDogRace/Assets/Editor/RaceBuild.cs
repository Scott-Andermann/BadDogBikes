using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

/// Batch-mode entry points. Run with:
/// Unity -batchmode -quit -projectPath unity/BadDogRace -executeMethod RaceBuild.<Method>
public static class RaceBuild
{
    const string ScenePath = "Assets/Scenes/Race.unity";
    const string PipelinePath = "Assets/Settings/RacePipeline.asset";

    public static void Setup()
    {
        EnsurePipeline();
        BuildRaceScene();
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        PlayerSettings.companyName = "badDogBikes";
        PlayerSettings.productName = "BadDogRace";
        PlayerSettings.SetApplicationIdentifier(UnityEditor.Build.NamedBuildTarget.iOS, "com.baddogbikes.race");
        PlayerSettings.SetApplicationIdentifier(UnityEditor.Build.NamedBuildTarget.Android, "com.baddogbikes.race");
        PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel26;
        PlayerSettings.SetScriptingBackend(UnityEditor.Build.NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
        PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
        PlayerSettings.statusBarHidden = false;
        PlayerSettings.runInBackground = true; // the race keeps drawing in an unfocused iframe or window
        AssetDatabase.SaveAssets();
    }

    static void EnsurePipeline()
    {
        Directory.CreateDirectory("Assets/Settings");
        var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(PipelinePath);
        if (!pipeline)
        {
            var renderer = ScriptableObject.CreateInstance<UniversalRendererData>();
            AssetDatabase.CreateAsset(renderer, "Assets/Settings/RaceRenderer.asset");
            pipeline = UniversalRenderPipelineAsset.Create(renderer);
            AssetDatabase.CreateAsset(pipeline, PipelinePath);
        }
        pipeline.msaaSampleCount = 4; // smooths the toon outlines
        EditorUtility.SetDirty(pipeline);
        GraphicsSettings.defaultRenderPipeline = pipeline;
        for (var i = 0; i < QualitySettings.names.Length; i++)
        {
            QualitySettings.SetQualityLevel(i, false);
            QualitySettings.renderPipeline = pipeline;
        }
    }

    static void BuildRaceScene()
    {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
        new GameObject("RaceBridge").AddComponent<RaceBridge>();
        Directory.CreateDirectory("Assets/Scenes");
        EditorSceneManager.SaveScene(scene, ScenePath);
    }

    /// Builds the WebGL player into <repo>/public/unity for the Expo web demo, with the marker the app checks for.
    public static void BuildWebGL()
    {
        ArtSync.Sync();
        Setup();
        PlayerSettings.WebGL.template = "PROJECT:Race";
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
        PlayerSettings.WebGL.decompressionFallback = false;
        PlayerSettings.colorSpace = ColorSpace.Linear;
        var output = Path.GetFullPath("../../public/unity");
        if (Directory.Exists(output)) Directory.Delete(output, true);
        Build(BuildTarget.WebGL, output);
        File.WriteAllText(Path.Combine(output, "race.json"), "{\"build\":\"race\"}\n");
    }

    /// Builds a macOS player for visual checks: run it with -raceShots <dir>.
    public static void BuildMac()
    {
        ArtSync.Sync();
        Setup();
        Build(BuildTarget.StandaloneOSX, Path.GetFullPath("../builds/mac/BadDogRace.app"));
    }

    /// Exports the Gradle project to <repo>/unity/builds/android (the bridge's Expo plugin links unityLibrary).
    public static void ExportAndroid()
    {
        EditorUserBuildSettings.exportAsGoogleAndroidProject = true;
        var output = Path.GetFullPath("../builds/android");
        if (Directory.Exists(output)) Directory.Delete(output, true);
        Build(BuildTarget.Android, output);
        var manifest = Path.Combine(output, "unityLibrary/src/main/AndroidManifest.xml");
        if (File.Exists(manifest))
        {
            var xml = File.ReadAllText(manifest);
            xml = System.Text.RegularExpressions.Regex.Replace(xml, @"<intent-filter>[\s\S]*?</intent-filter>", "");
            File.WriteAllText(manifest, xml);
        }
    }

    /// Exports the Xcode project to <repo>/unity/builds/ios-export; UnityFramework is built from it (docs/unity-build.md).
    public static void ExportIOS() => Build(BuildTarget.iOS, Path.GetFullPath("../builds/ios-export"));

    static void Build(BuildTarget target, string output)
    {
        var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
        {
            scenes = new[] { ScenePath },
            locationPathName = output,
            target = target,
            options = BuildOptions.None,
        });
        if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded)
            throw new System.Exception($"{target} export failed: {report.summary.result}");
    }
}
