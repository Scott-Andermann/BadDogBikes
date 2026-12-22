using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
#if UNITY_IOS
using UnityEditor.iOS.Xcode;
#endif

/// Batch-mode entry points. Run with:
/// Unity -batchmode -quit -projectPath unity/BadDogRace -executeMethod RaceBuild.<Method>
public static class RaceBuild
{
    const string ScenePath = "Assets/Scenes/Race.unity";
    const string PipelinePath = "Assets/Settings/RacePipeline.asset";

    public static void Setup() => Setup(regenerateScene: true);

    /// The web build passes false: regenerating the scene gives every object new random IDs, which changes the
    /// data file's hash on every build. It uses the committed scene (made here if missing).
    static void Setup(bool regenerateScene)
    {
        EnsurePipeline();
        if (regenerateScene || !File.Exists(ScenePath)) BuildRaceScene();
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
    /// Optional: -webCompression gzip|brotli|none (default brotli), -webSize off to skip the size cuts.
    /// The web-only settings below are put back afterwards, so ProjectSettings.asset (and any phone build from
    /// this checkout) is left as it was.
    public static void BuildWebGL()
    {
        ArtSync.Sync();
        Setup(regenerateScene: false);
        var target = UnityEditor.Build.NamedBuildTarget.WebGL;
        var before = (
            PlayerSettings.WebGL.template, PlayerSettings.WebGL.compressionFormat, PlayerSettings.WebGL.decompressionFallback,
            PlayerSettings.WebGL.nameFilesAsHashes, PlayerSettings.GetIl2CppCodeGeneration(target));
        try
        {
            PlayerSettings.WebGL.template = "PROJECT:Race";
            // Brotli files carry no header on the dev server or an unknown host, so Unity's decompression fallback
            // unpacks them in the page. A host that sends Content-Encoding makes the browser do it instead.
            var compression = CommandLineArg("-webCompression") ?? "brotli";
            PlayerSettings.WebGL.compressionFormat = compression switch
            {
                "gzip" => WebGLCompressionFormat.Gzip,
                "none" => WebGLCompressionFormat.Disabled,
                _ => WebGLCompressionFormat.Brotli,
            };
            PlayerSettings.WebGL.decompressionFallback = compression != "none";
            // A file's name is its content hash, so a release that changes it gets a new URL, and an unchanged one keeps its cached copy.
            PlayerSettings.WebGL.nameFilesAsHashes = true;
            if (CommandLineArg("-webSize") != "off")
                PlayerSettings.SetIl2CppCodeGeneration(target, UnityEditor.Build.Il2CppCodeGeneration.OptimizeSize);
            PlayerSettings.colorSpace = ColorSpace.Linear;
            var output = Path.GetFullPath("../../public/unity");
            if (Directory.Exists(output)) Directory.Delete(output, true);
            Build(BuildTarget.WebGL, output);
            File.WriteAllText(Path.Combine(output, "race.json"), "{\"build\":\"race\"}\n");
        }
        finally
        {
            PlayerSettings.WebGL.template = before.template;
            PlayerSettings.WebGL.compressionFormat = before.compressionFormat;
            PlayerSettings.WebGL.decompressionFallback = before.decompressionFallback;
            PlayerSettings.WebGL.nameFilesAsHashes = before.nameFilesAsHashes;
            PlayerSettings.SetIl2CppCodeGeneration(target, before.Item5);
            AssetDatabase.SaveAssets();
        }
    }

    static string CommandLineArg(string name)
    {
        var args = System.Environment.GetCommandLineArgs();
        var i = System.Array.IndexOf(args, name);
        return i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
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
    public static void ExportIOS()
    {
#if UNITY_IOS
        ArtSync.Sync();
        Setup();
        var output = Path.GetFullPath("../builds/ios-export");
        Build(BuildTarget.iOS, output);

        var projectPath = PBXProject.GetPBXProjectPath(output);
        var project = new PBXProject();
        project.ReadFromFile(projectPath);
        var framework = project.GetUnityFrameworkTargetGuid();
        var data = project.FindFileGuidByProjectPath("Data");
        var header = project.FindFileGuidByProjectPath("Libraries/Plugins/iOS/NativeCallProxy.h");
        if (string.IsNullOrEmpty(data) || string.IsNullOrEmpty(header))
            throw new System.Exception("Unity iOS export is missing Data or NativeCallProxy.h.");

        project.RemoveFileFromBuild(project.GetUnityMainTargetGuid(), data);
        project.AddFileToBuild(framework, data);
        project.RemoveFileFromBuild(framework, header);
        project.AddPublicHeaderToBuild(framework, header);
        project.WriteToFile(projectPath);
#else
        throw new System.Exception("Run the iOS export with -buildTarget iOS.");
#endif
    }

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
