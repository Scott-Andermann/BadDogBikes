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

    class Rival { public Rider rider; public float fade; public Pose pose; public Balance balance = new(); }

    /// How far each way a rider's turn is measured, in meters.
    const float BendReach = 6f;

    RaceTrack track;
    string trackName;
    GameObject world; // everything that belongs to the current track
    Transform sky;
    Bloom bloom;
    Light sun;
    ShortcutGate[] gates;
    TrapBanner[] banners;
    BrakeSurface[] brakes;
    float[] spillTurns;
    float bannerCorner;
    RouteScenery scenery;
    bool routeEffects;
    RideAir air;
    readonly EffortSurge surge = new();
    ChallengeFinishLine finishLine;
    Rider dog;
    GhostRider ghost; // only in a Time Trial
    Pack pack;
    Pack.Spot[] spots;
    readonly Balance dogBalance = new();
    readonly List<Rival> rivals = new();
    DraftEnvelope[] envelopes = new DraftEnvelope[0]; // by follower: the Dog, then each rival
    ChaseCamera cam;
    readonly FrameBuffer frames = new(delay: 0.2f);
    float lastFrameAt = -99f, attractMeters = 230f, lastDogMain;
    Vector3 lastDogPos;
    bool snapCamera = true;
    string rigKey;
    FrameMeter meter;

    void Awake()
    {
        Application.targetFrameRate = 60;
        BuildStage();
        finishLine = ChallengeFinishLine.Build(transform);
        air = RideAir.Build(transform);
        RaceMessages.RigReceived += OnRig;
        RaceMessages.FrameReceived += f => { frames.Push(f, Time.time); lastFrameAt = Time.time; };
        OnRig(new RaceMessages.Rig
        {
            ghost = GhostPreview,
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
    static readonly string SpillPreview = Argument("-raceSpill", "");
    /// `-raceGhost` previews a Time Trial's ghost drifting around the Dog.
    static readonly bool GhostPreview = System.Environment.GetCommandLineArgs().Contains("-raceGhost");

    static readonly float PreviewSpeed = Number("-raceSpeed", 15f);
    static readonly bool PreviewReducedMotion = System.Environment.GetCommandLineArgs().Contains("-raceReducedMotion");
    static readonly float PreviewEffort = Number("-raceEffort", 1f);
    /// Meters between a Route's roadside posts and paving joints; 0 leaves them out.
    static readonly float PostSpacing = Number("-racePosts", 4f);
    static readonly string PreviewCamera = Argument("-raceCamera", "");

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

    static float Number(string name, float fallback) =>
        float.TryParse(Argument(name, ""), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var n)
        && float.IsFinite(n) && n >= 0f ? n : fallback;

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
        if (track.Theme == "rainforest")
        {
            solid.SetShaderPassEnabled("SRPDefaultUnlit", false);
            glow.SetShaderPassEnabled("SRPDefaultUnlit", false);
            solid.EnableKeyword("RAINFOREST_LIGHT");
            glow.EnableKeyword("RAINFOREST_LIGHT");
        }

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
        var settings = Resources.Load<TextAsset>($"Tracks/{name}/scenery");
        var roads = Resources.Load<TextAsset>($"Tracks/{name}/layout"); // Routes only
        brakes = BrakeSurface.BuildAll(track, roads ? roads.text : null, world.transform);
        scenery = settings ? RouteScenery.Build(track, settings.text, roads ? roads.text : null, world.transform, PostSpacing, addJoints: roads) : null;
        routeEffects = roads && scenery;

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
        spillTurns = banners.Select(banner => SpillMoves.TurnDirection(track.Main, banner.Meters)).ToArray();
    }

    void OnRig(RaceMessages.Rig rig)
    {
        if (rig.startsRide)
        {
            frames.BeginRide();
            snapCamera = true;
        }
        meter = rig.measure ? new FrameMeter() : null;
        var key = JsonUtility.ToJson(rig);
        if (key == rigKey) return;
        rigKey = key;
        LoadTrack(rig.track);
        HangBanners(rig.corner > 0f ? rig.corner : 1f);
        if (dog) Destroy(dog.gameObject);
        dog = Rider.Build("Dog", rig.dog, rig.bike, rig.head, rig.neck, rig.trail, new Color(0.33f, 0.87f, 0.94f));
        dog.transform.localScale = Vector3.one * RiderScale;
        if (ghost) Destroy(ghost.gameObject);
        ghost = rig.ghost ? GhostRider.Build(rig) : null;
        if (ghost) ghost.transform.localScale = Vector3.one * RiderScale;
        // With no rivals in the message, the last one stays and fades out.
        if (rig.rivals == null || rig.rivals.Length == 0) { GatherPack(); return; }
        foreach (var old in rivals) Destroy(old.rider.gameObject);
        rivals.Clear();
        foreach (var r in rig.rivals)
        {
            var rim = ColorUtility.TryParseHtmlString(r.tint, out var c) ? c : new Color(0.67f, 0.54f, 1f);
            rivals.Add(new Rival { rider = Rider.Build("Rival" + (rivals.Count == 0 ? "" : rivals.Count + 1), r.dog, r.bike, r.head, null, new RaceMessages.Part { id = "plain", color = r.tint }, rim) });
        }
        GatherPack();
    }

    void GatherPack()
    {
        pack = new Pack(track, rivals.Count + 1, pack);
        spots = new Pack.Spot[rivals.Count + 1];
        foreach (var old in envelopes) Destroy(old.gameObject);
        envelopes = new DraftEnvelope[rivals.Count + 1];
        for (var i = 0; i < envelopes.Length; i++) envelopes[i] = DraftEnvelope.Build(transform);
    }

    // The pair `Road` is between, kept here so that one delegate serves every frame.
    int roadFollower, roadLeader;
    RaceFrame roadFrame;
    float roadSpan, roadGap;
    System.Func<float, Vector3> road;

    /// Each point lies between the two riders' own paths, so the strands follow the road and cross over gradually.
    Vector3 Road(float u) => Vector3.Lerp(PathAt(roadFollower, roadFrame, u * roadSpan).position,
        PathAt(roadLeader, roadFrame, u * roadSpan - roadGap).position, u);

    /// Wraps each pair in a Draft that has the Dog in it.
    void ShowDrafts(RaceFrame f, float lap, bool snap)
    {
        for (var i = 0; i < envelopes.Length; i++)
        {
            var leader = f.inLine && !snap ? DraftEnvelope.Leader(spots, i, lap) : -1;
            Rider ahead = null, behind = null;
            var strength = 0f;
            if (leader >= 0 && (i == 0 || leader == 0))
            {
                ahead = leader == 0 ? dog : rivals[leader - 1].rider;
                behind = i == 0 ? dog : rivals[i - 1].rider;
                var draft = i == 0 ? f.draft : spots[i].present ? f.rivals[i - 1].draft : 0f;
                if (ahead.gameObject.activeSelf && behind.gameObject.activeSelf) strength = DraftEnvelope.Strength(draft);
            }
            if (strength <= 0f)
            {
                envelopes[i].Show(default, default, null, default, 0f, f.reducedMotion);
                continue;
            }
            var wheel = ahead.TrailPose;
            var gap = RivalPlacement.Gap(spots[i].meters, spots[leader].meters, lap);
            // Meters of road from the follower to the leader's wheel, which is behind the leader.
            var span = Mathf.Max(0f, gap - Vector3.Dot(ahead.transform.position - wheel.position, ahead.transform.forward));
            (roadFollower, roadLeader, roadFrame, roadSpan, roadGap) = (i, leader, f, span, gap);
            envelopes[i].Show(wheel, new Pose(behind.transform.position, behind.transform.rotation), road ??= Road, ahead.TrailColor, strength, f.reducedMotion);
        }
    }

    /// Where rider `i` is on its own path `lead` meters further on. The Dog may be on a Shortcut.
    Pose PathAt(int i, RaceFrame f, float lead)
    {
        if (i == 0 && f.shortcut == "riding" && track.LaneMeters(f.shortcutIndex, f.dogMeters + lead) >= 0f)
            return RaceTrack.Offset(track.DogPose(f, lead), pack.Swing(0));
        var meters = spots[i].meters + lead;
        return RaceTrack.Offset(track.RoadPose(meters), pack.Side(i, meters));
    }

    /// Stands rider `i` on its path, facing along it, and gives how sharply the path turns there.
    Pose Ride(int i, RaceFrame f, out float bend)
    {
        var here = PathAt(i, f, 0f);
        bend = Cornering.Bend(PathAt(i, f, -BendReach).position, here.position, PathAt(i, f, BendReach).position);
        var along = PathAt(i, f, 2f).position - PathAt(i, f, -2f).position;
        if (along.sqrMagnitude > 0.01f) here.rotation = Quaternion.LookRotation(along, Vector3.up);
        return here;
    }

    /// Turns a rider who is changing lanes towards where they are going.
    static Pose Steer(Pose p, float swingSpeed, float speed) =>
        new Pose(p.position, p.rotation * Quaternion.Euler(0f, Mathf.Atan2(swingSpeed, Mathf.Max(speed, 4f)) * Mathf.Rad2Deg, 0f));

    float SpillTurn(int trap) => trap > 0 && spillTurns.Length > 0 ? spillTurns[(trap - 1) % spillTurns.Length] : 1f;

    Pose SpillPose(int i, Pose pose, string kind, float age, float repair, float turn)
    {
        var share = SpillMoves.Roadside(kind, age, repair);
        if (share == 0f) return pose;
        var meters = spots[i].meters;
        var shoulder = track.DogLane + track.OnRoad(-turn * track.WidthMeters);
        var side = Mathf.Lerp(pack.Side(i, meters), shoulder, share);
        pose.position = RaceTrack.Offset(track.RoadPose(meters), side).position;
        return pose;
    }

    bool HasLiveFrames => Time.time - lastFrameAt < 2f && frames.HasFrame;

    RaceFrame Current()
    {
        if (HasLiveFrames) return frames.Sample(Time.time);
        // Attract loop: ride at a steady pace, taking the first Shortcut each lap, with a rival nearby on a closed track.
        // A route is ridden start to finish, then starts over.
        var duration = SpillMoves.Seconds(SpillPreview);
        var age = Mathf.Repeat(Time.time, duration + 3f) - 2f;
        var previewSpill = duration > 0f && age >= 0f && age < duration;
        var pace = previewSpill ? PreviewSpeed * Mathf.Clamp01(1f - age / 1.5f) : PreviewSpeed;
        attractMeters = track.AttractLoop(attractMeters + pace * Time.deltaTime);
        var f = new RaceFrame { phase = "challenge", cadence = 90, effort = PreviewEffort, reducedMotion = frames.ReduceMotion(PreviewReducedMotion), shortcut = "none", shortcutIndex = -1 };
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
        if (GhostPreview)
        {
            f.rivals = null;
            f.hasGhost = true;
            f.ghostMeters = attractMeters + 4f + 3f * Mathf.Sin(Time.time * 0.3f);
        }
        if (previewSpill)
        {
            f.shortcut = "none"; f.shortcutIndex = -1;
            f.spill = SpillPreview;
            f.spillAge = age;
            f.spillRepair = Mathf.Clamp(18f - age, 0f, 15f);
        }
        return f;
    }

    /// Meters to the wheel the Dog is on, or infinity when nobody shelters it.
    static float GapAhead(RaceFrame f, float lap)
    {
        var gap = float.PositiveInfinity;
        if (!f.inLine || f.wide || f.rivals == null) return gap;
        foreach (var r in f.rivals)
        {
            var ahead = RivalPlacement.Gap(f.dogMeters, r.meters, lap);
            if (!r.wide && !SpillMoves.Active(r.spill) && ahead > 0f &&
                (!f.hasLateral || Mathf.Abs(f.lateral - r.lateral) < 0.6f))
                gap = Mathf.Min(gap, ahead);
        }
        return gap;
    }

    void Update()
    {
        if (meter != null && meter.Add(Time.unscaledDeltaTime) is { } report) RaceMessages.Post(report);
        if (!dog) return;
        var f = Current();
        var lap = f.hasLateral && track.Closed ? track.Main.Length : 0f;
        var onCut = f.shortcut == "riding" && track.LaneMeters(f.shortcutIndex, f.dogMeters) >= 0f;
        var snap = snapCamera || Mathf.Abs(f.dogMeters - lastDogMain) > 30f;
        var dogDown = SpillMoves.Active(f.spill);
        spots[0] = new Pack.Spot { meters = f.dogMeters, wide = f.wide, present = true, down = dogDown, hasLateral = f.hasLateral, lateral = f.lateral };
        for (var i = 0; i < rivals.Count; i++)
        {
            var present = f.rivals != null && i < f.rivals.Length;
            var meters = !present ? spots[i + 1].meters : f.inLine ? f.rivals[i].meters : RivalPlacement.Clamp(f.dogMeters, f.rivals[i].meters);
            spots[i + 1] = new Pack.Spot { meters = meters, wide = present && f.rivals[i].wide, present = present, down = present && SpillMoves.Active(f.rivals[i].spill), hasLateral = f.hasLateral, lateral = present ? f.rivals[i].lateral : 0f };
        }
        pack.Step(spots, f.inLine, Time.deltaTime, snap);
        var pose = Ride(0, f, out var bend);
        var ahead = PathAt(0, f, 10f);

        var speed = Time.deltaTime > 0 ? Vector3.Distance(pose.position, lastDogPos) / Time.deltaTime : 0f;
        if (speed > 60f) speed = 0f; // a teleport, e.g. the first frame
        lastDogPos = pose.position;
        var lean = dogBalance.Lean(f.dogMeters, bend, pack.SwingSpeed(0), snap);
        var spillTurn = SpillTurn(f.spillTrap);
        var steered = dogDown ? SpillPose(0, pose, f.spill, f.spillAge, f.spillRepair, spillTurn) : Steer(pose, pack.SwingSpeed(0), dogBalance.Speed);
        dog.transform.SetPositionAndRotation(steered.position, steered.rotation);
        surge.Step(f.effort, !routeEffects || f.reducedMotion || dogDown, Time.deltaTime);
        dog.RidePose(lean, f.spill, f.spillAge, f.spillRepair, f.reducedMotion, spillTurn, surge.Amount);
        dog.Animate(dogDown ? 0f : f.cadence, speed, f.reducedMotion || dogDown, surge: surge.Amount);
        if (scenery) scenery.Step(f.dogMeters, f.reducedMotion);
        air.Step(pose, dogBalance.Speed, RideAir.Wind(dogBalance.Speed, (pose.rotation * Vector3.forward).y, GapAhead(f, lap)),
            RideAir.Dusty(dogBalance.Speed, lean), !routeEffects || f.reducedMotion || dogDown || snap);
        dog.Struggle(onCut && !f.reducedMotion ? 1f : 0f);

        for (var i = 0; i < gates.Length; i++) gates[i].SetOpen(f.shortcutIndex == i && f.shortcut != "none");
        finishLine.Place(track, f);

        for (var i = 0; i < banners.Length; i++)
        {
            string lit = null;
            float? brake = null;
            if (f.traps != null) foreach (var sign in f.traps) if (sign.index == i) { lit = sign.state; brake = sign.brake; }
            banners[i].Show(lit, f.reducedMotion);
            brakes[i].Show(brake, lit == "slow", Time.deltaTime, f.reducedMotion);
        }

        var ridersBehind = false;
        for (var i = 0; i < rivals.Count; i++)
        {
            var r = rivals[i];
            var racing = f.rivals != null && i < f.rivals.Length;
            if (racing)
            {
                var state = f.rivals[i];
                var gap = RivalPlacement.Gap(f.dogMeters, state.meters, lap);
                var down = spots[i + 1].down;
                ridersBehind |= f.inLine && !down && gap < -1f && gap > -11f;
                r.fade = Mathf.MoveTowards(r.fade, !f.inLine || RivalPlacement.InSight(f.dogMeters, state.meters, lap) ? 1f : 0f, Time.deltaTime);
                r.pose = Ride(i + 1, f, out var turn);
                var rivalLean = r.balance.Lean(spots[i + 1].meters, turn, pack.SwingSpeed(i + 1), snap);
                var rivalTurn = SpillTurn(state.spillTrap);
                r.pose = down ? SpillPose(i + 1, r.pose, state.spill, state.spillAge, state.spillRepair, rivalTurn) : Steer(r.pose, pack.SwingSpeed(i + 1), r.balance.Speed);
                r.rider.transform.SetPositionAndRotation(r.pose.position, r.pose.rotation);
                r.rider.RidePose(rivalLean, state.spill, state.spillAge, state.spillRepair, f.reducedMotion, rivalTurn);
                r.rider.Animate(down ? 0f : state.cadence, r.balance.Speed, f.reducedMotion || down);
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

        ShowDrafts(f, lap, snap);
        if (ghost) ghost.Follow(track, pack, f, BendReach, cam.transform.position, snap);

        var lively = routeEffects && !dogDown;
        var preview = !HasLiveFrames;
        var foreground = lively && (frames.HasFrame || trackName == StartTrack()) && (!preview || PreviewCamera != "baseline");
        var wideForeground = foreground && (!preview || PreviewCamera != "low");
        cam.Follow(pose, steered.position, ahead.position, speed, onCut, f.reducedMotion, snap, ridersBehind,
            dogDown ? 0f : lean, foreground, wideForeground);
        sky.position = cam.transform.position;
        snapCamera = false;
        lastDogMain = f.dogMeters;
    }
}
