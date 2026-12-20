using System;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering.Universal;

/// The menu's 3D stage: the rider's Rig on bike rollers in the club garage. It opens on a `stage`
/// message and hands the screen back to the race on the next `rig` or `frame`.
public class KennelStage : MonoBehaviour
{
    const float CruiseCadence = 62f, RollerSpeed = 6f, StandHeight = 0.34f;
    static readonly Vector3 Place = new(0, -300, 0); // out of sight of the race world
    static readonly string[] Slots = { "dog", "bike", "head", "neck", "trail" };

    struct Shot { public Vector3 center; public float width, height, yaw; }
    static Shot ShotFor(string focus) => focus switch
    {
        "bike" => new Shot { center = new Vector3(0, 0.62f, 0), width = 2.2f, height = 1.6f, yaw = 108 },
        "head" => new Shot { center = new Vector3(0, 1.72f, 0.16f), width = 1.25f, height = 1.25f, yaw = 138 },
        "neck" => new Shot { center = new Vector3(0, 1.34f, 0.05f), width = 1.4f, height = 1.25f, yaw = 138 },
        "trail" => new Shot { center = new Vector3(0, 0.85f, -1.05f), width = 4.2f, height = 2.1f, yaw = 112 },
        _ => new Shot { center = new Vector3(0, 1.02f, 0), width = 2.25f, height = 2.45f, yaw = 124 },
    };

    RaceDirector director;
    Camera raceCamera, cam;
    Light raceLight;
    GameObject set;
    Transform turntable, rollerFront, rollerMid, rollerBack, rails;
    Material standLight;
    Rider rider;
    string playing, framedFor;
    RaceMessages.Stage now;
    readonly string[] parts = new string[Slots.Length];
    Color accent = Color.white, accentNow = Color.white;
    float yaw = 124, distance, moveAt = -1, hopAt = -1, yawSpeed, distanceSpeed, rearReach, frontReach;
    Vector3 center, centerSpeed;
    int cue;
    bool snap;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot() => new GameObject("KennelStage").AddComponent<KennelStage>();

    void Awake()
    {
        RaceMessages.StageReceived += Show;
        RaceMessages.RigReceived += OnRace;
        RaceMessages.FrameReceived += OnFrame;
    }

    void OnDestroy()
    {
        RaceMessages.StageReceived -= Show;
        RaceMessages.RigReceived -= OnRace;
        RaceMessages.FrameReceived -= OnFrame;
    }

    void OnRace(RaceMessages.Rig _) => Close();
    void OnFrame(RaceFrame _) { if (now != null) Close(); }

    void Close()
    {
        if (now == null) return;
        now = null;
        set.SetActive(false);
        cam.gameObject.SetActive(false);
        if (raceCamera) raceCamera.enabled = true;
        if (raceLight) raceLight.enabled = true;
        if (director) director.enabled = true;
    }

    void Show(RaceMessages.Stage stage)
    {
        if (!set) BuildSet();
        var opening = now == null;
        if (opening)
        {
            director = FindAnyObjectByType<RaceDirector>();
            if (director) director.enabled = false;
            if (Camera.main != cam) raceCamera = Camera.main;
            if (raceCamera) raceCamera.enabled = false;
            raceLight = FindObjectsByType<Light>().FirstOrDefault(l => !l.transform.IsChildOf(set.transform));
            if (raceLight) raceLight.enabled = false;
            set.SetActive(true);
            cam.gameObject.SetActive(true);
            snap = true;
        }
        var playMove = opening ? stage.move > 0 : stage.move != now.move; // a greeting when the menu opens
        now = stage;
        Dress(stage, opening, ref playMove);
        if (playMove && SignatureMoves.Has(stage.signature)) { playing = stage.signature; moveAt = Time.time; cue = 0; }
    }

    /// Rebuilds the rider when a part changed, and makes the new part arrive with a pop.
    void Dress(RaceMessages.Stage stage, bool opening, ref bool playMove)
    {
        var next = new[] { stage.dog, stage.bike, stage.head, stage.neck, stage.trail };
        var changed = Slots.Where((_, i) => (next[i]?.id ?? "") != (parts[i] ?? "")).ToArray();
        if (changed.Length == 0 && rider) return;
        for (var i = 0; i < next.Length; i++) parts[i] = next[i]?.id ?? "";

        if (rider) { rider.gameObject.SetActive(false); Destroy(rider.gameObject); }
        rider = Rider.Build("Stage rider", stage.dog, stage.bike, stage.head, stage.neck, stage.trail, new Color(0.33f, 0.87f, 0.94f));
        rider.transform.SetParent(turntable, false);
        moveAt = -1;

        // Rollers sit under the wheels of whichever Bike is on the stand.
        var front = rider.WheelZ("wheel_front", 0.59f); var rear = rider.WheelZ("wheel_rear", -0.59f);
        rearReach = Mathf.Max(0, -0.59f - rear);
        frontReach = Mathf.Max(0, front - 0.59f);
        rails.localScale = new Vector3(1, (front - rear + 0.5f) / 1.9f, 1); // the model's own Y runs along the Bike
        rails.localPosition = new Vector3(rails.localPosition.x, rails.localPosition.y, (front + rear - 0.1f) / 2);
        rollerFront.localPosition = new Vector3(0, rollerFront.localPosition.y, front);
        rollerMid.localPosition = new Vector3(0, rollerMid.localPosition.y, rear + 0.15f);
        rollerBack.localPosition = new Vector3(0, rollerBack.localPosition.y, rear - 0.15f);

        var slot = changed.Length == 1 ? Array.IndexOf(Slots, changed[0]) : 0;
        accent = RaceMessages.ColorOf(parts[slot] == "" ? stage.dog : next[slot], Color.white);
        if (opening) { accentNow = accent; return; }
        if (changed.Contains("dog")) playMove = true;
        if (stage.reducedMotion) return;
        rider.Pop(changed);
        var spot = rider.PartPosition(Slots[slot]);
        if (next[slot] != null && parts[slot] != "") Burst.Shards(spot, accent, slot < 2 ? 34 : 20, slot < 2 ? 3.4f : 2.2f);
        if (!playMove) hopAt = Time.time;
    }

    void BuildSet()
    {
        set = new GameObject("Kennel garage");
        set.transform.position = Place;
        var solid = RaceLook.Make(outline: 0);
        solid.SetColor("_RimColor", Color.black);
        solid.SetFloat("_FogAmount", 0);
        var glow = RaceLook.Make(emission: 1.6f, outline: 0);
        glow.SetFloat("_FogAmount", 0);
        standLight = new Material(glow);
        standLight.SetFloat("_TintAmount", 1);

        var model = Instantiate(Resources.Load<GameObject>("Kennel/garage"), set.transform);
        RaceLook.Apply(model, solid, glow);
        turntable = new GameObject("Turntable").transform;
        turntable.SetParent(set.transform, false);
        // The model faces Unity -Z (Blender +Y); riders face +Z.
        turntable.localRotation = Quaternion.Euler(0, 180, 0);
        Transform Take(string name)
        {
            var t = model.GetComponentsInChildren<Transform>().First(x => x.name == name);
            t.SetParent(turntable, true);
            return t;
        }
        Take("stand");
        rails = Take("rails");
        Take("stand light").GetComponent<Renderer>().sharedMaterial = standLight;
        rollerFront = Take("roller front"); rollerMid = Take("roller mid"); rollerBack = Take("roller back");
        // The model's camera side is Unity +X; turn it to face the stage camera at -Z.
        model.transform.localRotation = Quaternion.Euler(0, 90, 0) * model.transform.localRotation;
        model.transform.localPosition = Vector3.down * StandHeight;

        cam = new GameObject("Stage camera") { tag = "MainCamera" }.AddComponent<Camera>();
        cam.transform.SetParent(set.transform, false);
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = new Color(0.094f, 0.059f, 0.141f);
        cam.fieldOfView = 26;
        cam.nearClipPlane = 0.1f;
        cam.farClipPlane = 60;
        var extra = cam.GetUniversalAdditionalCameraData();
        extra.renderPostProcessing = true;
        extra.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;

        // Neutral light, so colors look the same here as in the item pictures. The race light takes the track's tint.
        var light = new GameObject("Stage light").AddComponent<Light>();
        light.transform.SetParent(set.transform, false);
        light.type = LightType.Directional;
        light.intensity = 1.1f;
        light.color = new Color(1f, 0.96f, 0.98f);
        light.transform.rotation = Quaternion.Euler(42, -32, 0);
    }

    void Update()
    {
        if (now == null || !rider) return;
        var calm = now.reducedMotion;
        var t = Time.time;

        // What the Dog is doing: its signature move, or idling on the rollers.
        var pose = Idle(t, calm);
        var moving = moveAt >= 0 && t - moveAt < SignatureMoves.Seconds(playing);
        if (moving)
        {
            var at = t - moveAt;
            pose = SignatureMoves.At(playing, at);
            if (calm) { pose.offset = Vector3.zero; pose.noseUp = pose.yaw = pose.roll = pose.stretch = pose.cadence = 0; pose.hidden = false; }
            else Play(at);
        }
        else if (hopAt >= 0 && t - hopAt < 0.45f)
        {
            var u = (t - hopAt) / 0.45f;
            pose.offset.y = 0.16f * 4 * u * (1 - u);
            pose.stretch = 0.08f * Mathf.Sin(u * Mathf.PI * 2);
        }
        rider.SetPose(pose);

        var pace = Mathf.Max(0.1f, 1 + pose.cadence);
        turntable.localRotation = Quaternion.Euler(0, yaw, 0);
        rider.Animate(calm ? 30 : CruiseCadence * pace, RollerSpeed * pace * (calm ? 0.4f : 1), calm, -rider.transform.forward * RollerSpeed);
        var spin = -RollerSpeed * pace / 0.075f * Mathf.Rad2Deg * Time.deltaTime * (calm ? 0.05f : 0.2f);
        foreach (var r in new[] { rollerFront, rollerMid, rollerBack }) r.Rotate(turntable.right, spin, Space.World);

        accentNow = Color.Lerp(accentNow, accent, 1 - Mathf.Exp(-5 * Time.deltaTime));
        standLight.SetColor("_Tint", accentNow);
        Frame(moving);
    }

    void Play(float at)
    {
        var cues = SignatureMoves.Cues(playing);
        while (cue < cues.Length && at >= cues[cue].time)
        {
            var c = cues[cue++];
            var place = turntable.TransformPoint(c.at);
            if (c.effect == SignatureMoves.Effect.Shards) Burst.Shards(place, accent);
            else if (c.effect == SignatureMoves.Effect.Ring) Burst.Ring(place, cam.transform.rotation, accent);
            else Burst.Dust(place);
        }
    }

    /// Panting, ear twitches, a lazy tail, and a glance at the player now and then.
    DogPose Idle(float t, bool calm)
    {
        var toCamera = Quaternion.Inverse(turntable.rotation) * Vector3.back;
        var side = Mathf.Atan2(toCamera.x, toCamera.z) * Mathf.Rad2Deg;
        var glance = Mathf.Abs(side) > 100 ? 0 : Mathf.SmoothStep(0, 1, Mathf.Clamp01(Mathf.Sin(t * 0.7f) * 2 + 0.8f));
        var pose = new DogPose { headYaw = Mathf.Clamp(side, -42, 42) * 0.75f * glance };
        if (calm) return pose;
        pose.offset.y = 0.012f * Mathf.Sin(t * 6.5f);
        pose.roll = 1.4f * Mathf.Sin(t * 3.25f);
        pose.headUp = 2.5f * Mathf.Sin(t * 3.25f);
        pose.headRoll = 7 * Mathf.Sin(t * 0.7f) * glance;
        pose.jaw = 7 + 4 * Mathf.Sin(t * 9);
        var twitch = Mathf.Pow(Mathf.Max(0, Mathf.Sin(t * 1.1f)), 24);
        pose.earLeft = 5 * Mathf.Sin(t * 6.5f) - 22 * twitch;
        pose.earRight = 5 * Mathf.Sin(t * 6.5f + 1);
        pose.tailYaw = 16 * Mathf.Sin(t * 7);
        return pose;
    }

    void Frame(bool moving)
    {
        var shot = ShotFor(moving ? "dog" : now.focus);
        if (moving) { shot.height += 1.05f; shot.center.y += 0.42f; }
        if (now.focus is "bike" or "dog" or "trail" or null or "") { shot.width += rearReach + frontReach; shot.center.z += (frontReach - rearReach) / 2; }
        var tan = Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad);
        var open = Mathf.Clamp(1 - now.top - now.bottom, 0.3f, 1); // the part of the view no label covers
        var far = Mathf.Max(shot.height / 2 / tan / open, shot.width / 2 / tan / Mathf.Max(0.2f, cam.aspect)) * 1.06f;
        var wantYaw = shot.yaw + now.yaw;
        var ease = snap || now.reducedMotion ? 0 : 0.22f;
        // Keeps its size while the window changes shape; only a new subject is eased.
        yaw = ease == 0 ? wantYaw : Mathf.SmoothDampAngle(yaw, wantYaw, ref yawSpeed, 0.14f);
        var wantCenter = Quaternion.Euler(0, wantYaw, 0) * shot.center;
        wantCenter.z = 0;
        center = ease == 0 ? wantCenter : Vector3.SmoothDamp(center, wantCenter, ref centerSpeed, ease);
        distance = ease == 0 ? far : Mathf.SmoothDamp(distance, far, ref distanceSpeed, ease);
        var aim = center + Vector3.down * ((now.bottom - now.top) * distance * tan);
        cam.transform.localPosition = aim + new Vector3(0, distance * 0.1f, -distance);
        cam.transform.localRotation = Quaternion.LookRotation(aim - cam.transform.localPosition);
        snap = false;
    }
}
