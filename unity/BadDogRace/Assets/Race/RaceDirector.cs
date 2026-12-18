using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

/// Draws the race from React Native's frames. It decides nothing about the race (ADR 0001).
/// With no frames arriving (editor, standalone preview) it runs a short attract loop.
public class RaceDirector : MonoBehaviour
{
    const float RivalLane = -2.2f, RiderScale = 1.4f;

    RaceTrack track;
    ShortcutGate[] gates;
    Rider dog, rival;
    ChaseCamera cam;
    readonly FrameBuffer frames = new(delay: 0.15f);
    float lastFrameAt = -99f, attractMeters = 230f, rivalFade, lastDogMain;
    Vector3 lastDogPos;
    Pose lastRivalPose;
    bool snapCamera = true;
    string rigKey;

    void Awake()
    {
        Application.targetFrameRate = 60;
        BuildWorld();
        RaceMessages.RigReceived += OnRig;
        RaceMessages.FrameReceived += f => { frames.Push(f, Time.time); lastFrameAt = Time.time; };
        OnRig(new RaceMessages.Rig
        {
            dog = new RaceMessages.Part { id = "terrier", color = "#FF786A" },
            bike = new RaceMessages.Part { id = "coral-bmx", color = "#FF786A" },
            neck = new RaceMessages.Part { id = "red-bandana", color = "#FF5A6E" },
            trail = new RaceMessages.Part { id = "cyan-streak", color = "#54DDF0" },
            rival = new RaceMessages.Rival { dog = new RaceMessages.Part { id = "greyhound" }, bike = new RaceMessages.Part { id = "alley-cruiser" }, tint = "#AC8AFF" },
        });
    }

    void OnDestroy() => RaceMessages.RigReceived -= OnRig;

    void BuildWorld()
    {
        var solid = RaceLook.Make(outline: 0f); // the road's normals face down in places, so an outline hull shows through
        solid.SetColor("_RimColor", Color.black); // rim light is for riders; on flat road it bands at grazing angles
        var glow = RaceLook.Make(emission: 2.5f, outline: 0f);
        var model = Instantiate(Resources.Load<GameObject>("Track/track"));
        RaceLook.Apply(model, solid, glow);
        track = new RaceTrack(Resources.Load<TextAsset>("Track/racing-line").text);

        var gateGlow = RaceLook.Make(emission: 3f, outline: 0f);
        gateGlow.SetColor("_Tint", new Color(1f, 0.64f, 0.37f)); gateGlow.SetFloat("_TintAmount", 1f);
        gates = new ShortcutGate[track.Shortcuts.Length];
        for (var i = 0; i < gates.Length; i++) gates[i] = ShortcutGate.Build(track.Shortcuts[i].PoseAt(track.ShortcutGate[i]), solid, gateGlow);

        RenderSettings.fog = true;
        RenderSettings.fogMode = FogMode.Linear;
        RenderSettings.fogColor = new Color(0.1f, 0.07f, 0.22f);
        RenderSettings.fogStartDistance = 90f;
        RenderSettings.fogEndDistance = 340f;
        RenderSettings.ambientMode = AmbientMode.Flat;
        RenderSettings.ambientLight = new Color(0.35f, 0.3f, 0.5f);

        var sun = FindAnyObjectByType<Light>() ?? new GameObject("Light").AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.color = new Color(1f, 0.78f, 0.62f);
        sun.intensity = 1.1f;
        sun.transform.rotation = Quaternion.Euler(45f, -30f, 0f);

        var camera = Camera.main ?? new GameObject("Main Camera") { tag = "MainCamera" }.AddComponent<Camera>();
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.backgroundColor = RenderSettings.fogColor;
        camera.nearClipPlane = 0.3f;
        camera.farClipPlane = 360f;
        camera.GetUniversalAdditionalCameraData().renderPostProcessing = true;
        cam = camera.GetComponent<ChaseCamera>() ?? camera.gameObject.AddComponent<ChaseCamera>();

        var profile = ScriptableObject.CreateInstance<VolumeProfile>();
        var bloom = profile.Add<Bloom>(true);
        bloom.threshold.Override(0.95f);
        bloom.intensity.Override(1.4f);
        bloom.scatter.Override(0.6f);
        var vignette = profile.Add<Vignette>(true);
        vignette.intensity.Override(0.28f);
        vignette.color.Override(new Color(0.09f, 0.06f, 0.14f));
        var volume = new GameObject("Post").AddComponent<Volume>();
        volume.isGlobal = true;
        volume.sharedProfile = profile;
    }

    void OnRig(RaceMessages.Rig rig)
    {
        var key = JsonUtility.ToJson(rig);
        if (key == rigKey) return;
        rigKey = key;
        if (dog) Destroy(dog.gameObject);
        dog = Rider.Build("Dog", rig.dog, rig.bike, rig.head, rig.neck, rig.trail, new Color(0.33f, 0.87f, 0.94f));
        dog.transform.localScale = Vector3.one * RiderScale;
        var hasRival = rig.rival != null && RaceMessages.IsSet(rig.rival.dog);
        if (rival && hasRival) Destroy(rival.gameObject);
        if (hasRival)
        {
            var rim = ColorUtility.TryParseHtmlString(rig.rival.tint, out var c) ? c : new Color(0.67f, 0.54f, 1f);
            rival = Rider.Build("Rival", rig.rival.dog, rig.rival.bike, null, null, null, rim);
        }
    }

    RaceFrame Current()
    {
        if (Time.time - lastFrameAt < 2f && frames.HasFrame) return frames.Sample(Time.time);
        // Attract loop: ride at a steady pace with a rival nearby, taking the first Shortcut each lap.
        attractMeters += 15f * Time.deltaTime;
        var f = new RaceFrame { phase = "challenge", cadence = 90, effort = 1, shortcut = "none", shortcutIndex = -1, hasRival = true };
        var here = Mathf.Repeat(attractMeters, track.Main.Length);
        if (here > track.ShortcutEntry[0] - 60f && here < track.ShortcutExit[0]) { f.shortcut = "riding"; f.shortcutIndex = 0; }
        f.dogMeters = attractMeters;
        f.rivalMeters = attractMeters + 6f * Mathf.Sin(Time.time * 0.3f);
        return f;
    }

    void Update()
    {
        if (!dog) return;
        var f = Current();
        var onCut = f.shortcut == "riding" && track.LaneMeters(f.shortcutIndex, f.dogMeters) >= 0f;
        var pose = track.DogPose(f);
        var ahead = track.DogPose(f, 10f);

        var speed = Time.deltaTime > 0 ? Vector3.Distance(pose.position, lastDogPos) / Time.deltaTime : 0f;
        if (speed > 60f) speed = 0f; // a teleport, e.g. the first frame
        lastDogPos = pose.position;
        dog.transform.SetPositionAndRotation(pose.position, pose.rotation);
        dog.Animate(f.cadence, speed, f.reducedMotion);
        dog.Struggle(onCut && !f.reducedMotion ? 1f : 0f);

        for (var i = 0; i < gates.Length; i++) gates[i].SetOpen(f.shortcutIndex == i && f.shortcut != "none");

        if (rival)
        {
            if (f.hasRival)
            {
                rivalFade = Mathf.MoveTowards(rivalFade, 1f, Time.deltaTime);
                var main = RivalPlacement.Clamp(f.dogMeters, f.rivalMeters);
                lastRivalPose = RaceTrack.Offset(track.Main.PoseAt(main), RivalLane);
                rival.Animate(88f, speed, f.reducedMotion);
            }
            else
            {
                rivalFade = Mathf.MoveTowards(rivalFade, 0f, Time.deltaTime);
                lastRivalPose = RaceTrack.Offset(lastRivalPose, -3f * Time.deltaTime);
            }
            rival.gameObject.SetActive(rivalFade > 0.01f);
            rival.transform.SetPositionAndRotation(lastRivalPose.position, lastRivalPose.rotation);
            rival.transform.localScale = Vector3.one * RiderScale * rivalFade;
        }

        if (Mathf.Abs(f.dogMeters - lastDogMain) > 30f) snapCamera = true;
        cam.Follow(pose, ahead.position, speed, onCut, f.reducedMotion, snapCamera);
        snapCamera = false;
        lastDogMain = f.dogMeters;
    }
}
