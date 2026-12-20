using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

/// Draws the race from React Native's frames. It decides nothing about the race (ADR 0001).
/// With no frames arriving (editor, standalone preview) it runs a short attract loop.
public class RaceDirector : MonoBehaviour
{
    const float RiderScale = 1.4f;
    /// How far a passing rider swings out of the line, and how fast, in meters and meters per second.
    const float WideSwing = -1.7f, SwingSpeed = 2.2f;

    /// A rider on the Dog's wheel sits this far to the curb side, so the camera behind still sees the Dog.
    const float WheelOffset = 1.1f;

    class Rival { public Rider rider; public float fade, side; public Pose pose; }

    RaceTrack track;
    string trackName;
    GameObject world; // everything that belongs to the current track
    Transform sky;
    Bloom bloom;
    Light sun;
    ShortcutGate[] gates;
    TrapBanner[] banners;
    float bannerCorner;
    ChallengeFinishLine finishLine;
    Rider dog;
    readonly List<Rival> rivals = new();
    ChaseCamera cam;
    readonly FrameBuffer frames = new(delay: 0.15f);
    float lastFrameAt = -99f, attractMeters = 230f, dogSide, lastDogMain;
    Vector3 lastDogPos;
    bool snapCamera = true;
    string rigKey;

    void Awake()
    {
        Application.targetFrameRate = 60;
        BuildStage();
        finishLine = ChallengeFinishLine.Build(transform);
        RaceMessages.RigReceived += OnRig;
        RaceMessages.FrameReceived += f => { frames.Push(f, Time.time); lastFrameAt = Time.time; };
        OnRig(new RaceMessages.Rig
        {
            track = StartTrack(),
            dog = new RaceMessages.Part { id = "terrier", color = "#FF786A" },
            bike = new RaceMessages.Part { id = "coral-bmx", color = "#FF786A" },
            neck = new RaceMessages.Part { id = "red-bandana", color = "#FF5A6E" },
            trail = new RaceMessages.Part { id = Argument("-raceTrail", "cyan-streak"), color = "#54DDF0" },
            rivals = new[] { Npc("greyhound", "alley-cruiser", "#AC8AFF"), Npc("terrier", "paper-fixie", "#FF786A"), Npc("greyhound", "coral-bmx", "#F2CB68") }
                .Take(InLinePreview ? 3 : 1).ToArray(),
        });
    }

    static RaceMessages.Rival Npc(string dog, string bike, string tint) =>
        new RaceMessages.Rival { dog = new RaceMessages.Part { id = dog }, bike = new RaceMessages.Part { id = bike }, tint = tint };

    /// `-raceInLine` previews Race mode: a line of riders instead of one Rival.
    static readonly bool InLinePreview = System.Environment.GetCommandLineArgs().Contains("-raceInLine");

    public RaceTrack Track => track;
    public string TrackName => trackName;

    /// For screenshots: puts the attract ride at `meters`.
    public void Seek(float meters) => attractMeters = meters;

    void OnDestroy() => RaceMessages.RigReceived -= OnRig;

    /// `-raceTrack <name>` picks the preview's track and `-raceTrail <id>` its Trail; React Native picks it otherwise.
    static string StartTrack() => Argument("-raceTrack", RaceTheme.Default);

    static string Argument(string name, string fallback)
    {
        var args = System.Environment.GetCommandLineArgs();
        var i = System.Array.IndexOf(args, name);
        return i >= 0 && i + 1 < args.Length ? args[i + 1] : fallback;
    }

    /// Camera, light and effects, shared by every track.
    void BuildStage()
    {
        RenderSettings.fog = true;
        RenderSettings.fogMode = FogMode.Linear;
        RenderSettings.ambientMode = AmbientMode.Flat;

        sun = FindAnyObjectByType<Light>() ?? new GameObject("Light").AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.intensity = 1.1f;
        sun.transform.rotation = Quaternion.Euler(45f, -30f, 0f);

        var camera = Camera.main ?? new GameObject("Main Camera") { tag = "MainCamera" }.AddComponent<Camera>();
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.nearClipPlane = 0.3f;
        camera.farClipPlane = 400f;
        camera.GetUniversalAdditionalCameraData().renderPostProcessing = true;
        cam = camera.GetComponent<ChaseCamera>() ?? camera.gameObject.AddComponent<ChaseCamera>();

        var profile = ScriptableObject.CreateInstance<VolumeProfile>();
        bloom = profile.Add<Bloom>(true);
        bloom.threshold.Override(0.95f);
        bloom.scatter.Override(0.6f);
        var vignette = profile.Add<Vignette>(true);
        vignette.intensity.Override(0.28f);
        vignette.color.Override(new Color(0.09f, 0.06f, 0.14f));
        var volume = new GameObject("Post").AddComponent<Volume>();
        volume.isGlobal = true;
        volume.sharedProfile = profile;
    }

    /// Swaps the world for another track. Does nothing if it is already showing.
    void LoadTrack(string name)
    {
        if (string.IsNullOrEmpty(name) || !Resources.Load<TextAsset>($"Tracks/{name}/racing-line")) name = RaceTheme.Default;
        if (name == trackName) return;
        trackName = name;
        if (world) { world.SetActive(false); Destroy(world); }
        world = new GameObject("World " + name);

        var solid = RaceLook.Make(outline: 0f);
        solid.SetColor("_RimColor", Color.black); // rim light is for riders; on flat road it bands at grazing angles
        var glow = RaceLook.Make(emission: 2.5f, outline: 0f);
        var model = Instantiate(Resources.Load<GameObject>($"Tracks/{name}/track"), world.transform);
        RaceLook.Apply(model, solid, glow);
        track = new RaceTrack(Resources.Load<TextAsset>($"Tracks/{name}/racing-line").text, name);
        var theme = RaceTheme.For(track.Theme);

        var backdrop = RaceLook.Make(emission: 1f, outline: 0f);
        backdrop.SetFloat("_FogAmount", 0f);
        var skyModel = Instantiate(Resources.Load<GameObject>($"Tracks/{name}/sky"), world.transform);
        RaceLook.Apply(skyModel, backdrop, backdrop);
        sky = skyModel.transform;

        var gateGlow = RaceLook.Make(emission: 3f, outline: 0f);
        gateGlow.SetColor("_Tint", theme.gate); gateGlow.SetFloat("_TintAmount", 1f);
        gates = new ShortcutGate[track.Shortcuts.Length];
        for (var i = 0; i < gates.Length; i++)
        {
            gates[i] = ShortcutGate.Build(track.Shortcuts[i].PoseAt(track.ShortcutGate[i]), solid, gateGlow);
            gates[i].transform.SetParent(world.transform, true);
        }

        banners = null; // gone with the old world

        RenderSettings.fogColor = theme.fog;
        RenderSettings.fogStartDistance = theme.fogStart;
        RenderSettings.fogEndDistance = theme.fogEnd;
        RenderSettings.ambientLight = theme.ambient;
        sun.color = theme.sun;
        cam.GetComponent<Camera>().backgroundColor = theme.fog;
        bloom.intensity.Override(theme.bloom);
        attractMeters = track.AttractStart;
        snapCamera = true;
    }

    /// Hangs the Speed Trap banners with the rider's own corner speeds. Does nothing if they already show them.
    void HangBanners(float corner)
    {
        if (banners != null && corner == bannerCorner) return;
        bannerCorner = corner;
        if (banners != null) foreach (var old in banners) Destroy(old.gameObject);
        var layout = Resources.Load<TextAsset>($"Tracks/{trackName}/layout"); // Routes only
        banners = TrapBanner.BuildAll(track, layout ? layout.text : null, world.transform, corner);
    }

    void OnRig(RaceMessages.Rig rig)
    {
        var key = JsonUtility.ToJson(rig);
        if (key == rigKey) return;
        rigKey = key;
        LoadTrack(rig.track);
        HangBanners(rig.corner > 0f ? rig.corner : 1f);
        if (dog) Destroy(dog.gameObject);
        dog = Rider.Build("Dog", rig.dog, rig.bike, rig.head, rig.neck, rig.trail, new Color(0.33f, 0.87f, 0.94f));
        dog.transform.localScale = Vector3.one * RiderScale;
        // With no rivals in the message, the last one stays and fades out.
        if (rig.rivals == null || rig.rivals.Length == 0) return;
        foreach (var old in rivals) Destroy(old.rider.gameObject);
        rivals.Clear();
        foreach (var r in rig.rivals)
        {
            var rim = ColorUtility.TryParseHtmlString(r.tint, out var c) ? c : new Color(0.67f, 0.54f, 1f);
            rivals.Add(new Rival { rider = Rider.Build("Rival" + (rivals.Count == 0 ? "" : rivals.Count + 1), r.dog, r.bike, r.head, null, null, rim) });
        }
    }

    RaceFrame Current()
    {
        if (Time.time - lastFrameAt < 2f && frames.HasFrame) return frames.Sample(Time.time);
        // Attract loop: ride at a steady pace, taking the first Shortcut each lap, with a rival nearby on a closed track.
        // A route is ridden start to finish, then starts over.
        attractMeters = track.AttractLoop(attractMeters + 15f * Time.deltaTime);
        var f = new RaceFrame { phase = "challenge", cadence = 90, effort = 1, shortcut = "none", shortcutIndex = -1 };
        var cut = track.AttractShortcut(attractMeters);
        if (cut >= 0) { f.shortcut = "riding"; f.shortcutIndex = cut; }
        f.dogMeters = attractMeters;
        f.traps = TrapBanner.Preview(banners, track, attractMeters);
        if (InLinePreview)
        {
            // One rider ahead, one on the Dog's wheel, and one swinging out to pass.
            var passing = Mathf.PingPong(Time.time * 0.9f, 14f) - 7f;
            f.shortcut = "none"; f.shortcutIndex = -1; f.inLine = true;
            f.rivals = new[] { new RivalFrame { meters = attractMeters + 3.4f, cadence = 88 }, new RivalFrame { meters = attractMeters - 3.4f, cadence = 85 }, new RivalFrame { meters = attractMeters + passing, cadence = 100, wide = true } };
        }
        else if (track.Closed) f.rivals = new[] { new RivalFrame { meters = attractMeters + 6f * Mathf.Sin(Time.time * 0.3f), cadence = 88 } };
        return f;
    }

    void Update()
    {
        if (!dog) return;
        var f = Current();
        var onCut = f.shortcut == "riding" && track.LaneMeters(f.shortcutIndex, f.dogMeters) >= 0f;
        dogSide = Mathf.MoveTowards(dogSide, f.inLine && f.wide ? track.OnRoad(WideSwing) : 0f, SwingSpeed * Time.deltaTime);
        var pose = RaceTrack.Offset(track.DogPose(f), dogSide);
        var ahead = track.DogPose(f, 10f);

        var speed = Time.deltaTime > 0 ? Vector3.Distance(pose.position, lastDogPos) / Time.deltaTime : 0f;
        if (speed > 60f) speed = 0f; // a teleport, e.g. the first frame
        lastDogPos = pose.position;
        dog.transform.SetPositionAndRotation(pose.position, pose.rotation);
        dog.Animate(f.cadence, speed, f.reducedMotion);
        dog.Struggle(onCut && !f.reducedMotion ? 1f : 0f);

        for (var i = 0; i < gates.Length; i++) gates[i].SetOpen(f.shortcutIndex == i && f.shortcut != "none");
        finishLine.Place(track, f);

        for (var i = 0; i < banners.Length; i++)
        {
            string lit = null;
            if (f.traps != null) foreach (var sign in f.traps) if (sign.index == i) lit = sign.state;
            banners[i].Show(lit, f.reducedMotion);
        }

        var ridersBehind = false;
        for (var i = 0; i < rivals.Count; i++)
        {
            var r = rivals[i];
            var racing = f.rivals != null && i < f.rivals.Length;
            if (racing)
            {
                var state = f.rivals[i];
                var gap = state.meters - f.dogMeters;
                ridersBehind |= f.inLine && gap < -1f && gap > -11f;
                r.fade = Mathf.MoveTowards(r.fade, !f.inLine || RivalPlacement.InSight(f.dogMeters, state.meters) ? 1f : 0f, Time.deltaTime);
                r.side = Mathf.MoveTowards(r.side, !f.inLine ? 0f : state.wide ? track.OnRoad(WideSwing) : track.OnRoad(WheelOffset) * Mathf.InverseLerp(-1f, -3f, gap), SwingSpeed * Time.deltaTime);
                r.pose = f.inLine
                    ? RaceTrack.Offset(track.Main.PoseAt(state.meters), track.DogLane + r.side)
                    : RaceTrack.Offset(track.Main.PoseAt(RivalPlacement.Clamp(f.dogMeters, state.meters)), track.RivalLane);
                r.rider.Animate(state.cadence, speed, f.reducedMotion);
            }
            else
            {
                r.fade = Mathf.MoveTowards(r.fade, 0f, Time.deltaTime);
                r.pose = RaceTrack.Offset(r.pose, -3f * Time.deltaTime);
            }
            // A rider right in front of the lens would hide the race.
            var blocking = f.inLine && Vector3.Distance(r.pose.position + Vector3.up * 1.5f, cam.transform.position) < 2.6f;
            r.rider.gameObject.SetActive(r.fade > 0.01f && !blocking);
            r.rider.transform.SetPositionAndRotation(r.pose.position, r.pose.rotation);
            r.rider.transform.localScale = Vector3.one * RiderScale * r.fade;
        }

        if (Mathf.Abs(f.dogMeters - lastDogMain) > 30f) snapCamera = true;
        cam.Follow(pose, ahead.position, speed, onCut, f.reducedMotion, snapCamera, ridersBehind);
        sky.position = cam.transform.position;
        snapCamera = false;
        lastDogMain = f.dogMeters;
    }
}
