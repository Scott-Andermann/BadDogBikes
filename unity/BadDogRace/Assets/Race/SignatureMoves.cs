using System;
using System.Collections.Generic;
using UnityEngine;

/// The signature moves, played on the menu stage when one is picked or the Dog is tapped. Any Dog can do any of them.
/// Names and descriptions shown in the app live in src/progression/catalog.ts, by the same ids.
public static class SignatureMoves
{
    public enum Effect { Shards, Ring, Dust }
    public readonly struct Cue
    {
        public readonly float time; public readonly Effect effect; public readonly Vector3 at;
        public Cue(float time, Effect effect, float x, float y, float z) { this.time = time; this.effect = effect; at = new Vector3(x, y, z); }
    }
    class Move { public float seconds; public Func<float, DogPose> pose; public Cue[] cues; }

    static readonly Vector3 Middle = new(0, 0.85f, 0), RearWheel = new(0, 0, -0.59f), FrontWheel = new(0, 0, 0.59f);

    static readonly Dictionary<string, Move> Moves = new()
    {
        { "alley-backflip", new Move { seconds = 2.6f, pose = AlleyBackflip, cues = new[] { new Cue(0.4f, Effect.Dust, 0, 0, 0), new Cue(1.45f, Effect.Dust, 0, 0, 0), new Cue(1.5f, Effect.Shards, 0, 1.5f, 0) } } },
        { "ghost-sprint", new Move { seconds = 2.6f, pose = GhostSprint, cues = new[] { new Cue(0.75f, Effect.Dust, 0, 0.1f, -0.7f), new Cue(0.95f, Effect.Shards, 0, 0.6f, -0.9f), new Cue(1.2f, Effect.Shards, 0, 0.6f, -0.9f) } } },
        { "biscuit-hop", new Move { seconds = 2.7f, pose = BiscuitHop, cues = new[] { new Cue(0.65f, Effect.Dust, 0, 0, 0), new Cue(1.25f, Effect.Dust, 0, 0, 0), new Cue(1.95f, Effect.Dust, 0, 0, 0), new Cue(1.95f, Effect.Shards, 0, 1.4f, 0) } } },
        { "moon-howl", new Move { seconds = 3.2f, pose = MoonHowl, cues = new[] { new Cue(0.9f, Effect.Ring, 0, 2.2f, -0.1f), new Cue(1.3f, Effect.Ring, 0, 2.2f, -0.1f), new Cue(1.7f, Effect.Ring, 0, 2.2f, -0.1f), new Cue(2.75f, Effect.Dust, 0, 0, 0.6f) } } },
        { "spot-spin", new Move { seconds = 2.8f, pose = SpotSpin, cues = new[] { new Cue(0.8f, Effect.Shards, 0, 1.3f, 0.3f), new Cue(1.4f, Effect.Shards, 0, 1.3f, 0.3f), new Cue(2.35f, Effect.Dust, 0, 0, -0.6f) } } },
        { "lightning-dash", new Move { seconds = 2.5f, pose = LightningDash, cues = new[] { new Cue(0.5f, Effect.Shards, 0, 0.7f, 0), new Cue(0.52f, Effect.Ring, 0, 0.8f, 0), new Cue(1.5f, Effect.Dust, 0, 0, 0.5f), new Cue(1.5f, Effect.Shards, 0, 0.5f, -0.5f) } } },
        { "sausage-roll", new Move { seconds = 2.6f, pose = SausageRoll, cues = new[] { new Cue(0.55f, Effect.Dust, 0, 0, 0), new Cue(1.1f, Effect.Shards, 0, 1.6f, 0), new Cue(1.65f, Effect.Dust, 0, 0, 0) } } },
        { "snort-rocket", new Move { seconds = 3.0f, pose = SnortRocket, cues = new[] { new Cue(1.15f, Effect.Ring, 0, 1.5f, 0.6f), new Cue(1.15f, Effect.Shards, 0, 1.4f, 0.7f), new Cue(1.2f, Effect.Dust, 0, 0, 0.5f), new Cue(2.05f, Effect.Dust, 0, 0, 0) } } },
        { "round-up", new Move { seconds = 2.8f, pose = RoundUp, cues = new[] { new Cue(0.6f, Effect.Dust, 0, 0, -0.5f), new Cue(1.2f, Effect.Dust, 0, 0, 0.4f), new Cue(2.1f, Effect.Shards, 0, 0.8f, 0) } } },
        { "wrecking-ball", new Move { seconds = 2.8f, pose = WreckingBall, cues = new[] { new Cue(1.5f, Effect.Ring, 0, 0.1f, 0), new Cue(1.5f, Effect.Dust, 0, 0, 0.4f), new Cue(1.5f, Effect.Dust, 0, 0, -0.4f), new Cue(1.55f, Effect.Shards, 0, 0.5f, 0) } } },
        { "side-eye", new Move { seconds = 3.0f, pose = SideEye, cues = new[] { new Cue(2.0f, Effect.Shards, 0, 1.4f, 0), new Cue(2.3f, Effect.Dust, 0, 0, 0) } } },
        { "avalanche", new Move { seconds = 3.2f, pose = Avalanche, cues = new[] { new Cue(2.15f, Effect.Ring, 0, 0.1f, 0.5f), new Cue(2.15f, Effect.Dust, 0, 0, 0.6f), new Cue(2.3f, Effect.Dust, 0, 0, -0.5f) } } },
    };

    public static bool Has(string move) => move != null && Moves.ContainsKey(move);
    public static float Seconds(string move) => Moves[move].seconds;
    public static Cue[] Cues(string move) => Moves[move].cues;
    /// The pose `t` seconds in. It starts and ends at rest, so the Dog slides back into riding.
    public static DogPose At(string move, float t) => Moves[move].pose(t);

    // Building blocks: 0→1 ramps and bumps between two times.
    static float Ramp(float t, float a, float b) => Mathf.SmoothStep(0, 1, Mathf.InverseLerp(a, b, t));
    static float Hold(float t, float a, float b, float c, float d) => Ramp(t, a, b) * (1 - Ramp(t, c, d));
    static float Arc(float t, float a, float b) { var u = Mathf.InverseLerp(a, b, t); return 4 * u * (1 - u); }
    static float Wave(float t, float hz) => Mathf.Sin(t * hz * Mathf.PI * 2);

    /// Crouch, one full backflip with the bike, a hard landing and a wave to the crowd.
    static DogPose AlleyBackflip(float t) => new()
    {
        pivot = Middle,
        offset = new Vector3(0, 1.15f * Arc(t, 0.4f, 1.45f), 0),
        noseUp = 360 * Ramp(t, 0.45f, 1.35f),
        stretch = -0.16f * Hold(t, 0f, 0.28f, 0.34f, 0.44f) + 0.1f * Hold(t, 0.38f, 0.5f, 0.6f, 0.8f) - 0.18f * Hold(t, 1.42f, 1.5f, 1.52f, 1.75f),
        headUp = -14 * Hold(t, 0, 0.25f, 0.4f, 0.6f) + 16 * Hold(t, 1.6f, 1.8f, 2.2f, 2.5f),
        jaw = 24 * Hold(t, 0.5f, 0.7f, 2.2f, 2.5f),
        earLeft = -35 * Hold(t, 0.45f, 0.7f, 1.3f, 1.6f), earRight = -35 * Hold(t, 0.45f, 0.7f, 1.3f, 1.6f),
        armRight = Hold(t, 1.6f, 1.8f, 2.2f, 2.5f) * (105 + 18 * Wave(t, 3)),
        tailYaw = 30 * Wave(t, 4) * Hold(t, 1.5f, 1.7f, 2.3f, 2.6f),
        cadence = 1.5f * Hold(t, 0.4f, 0.6f, 1.3f, 1.5f),
    };

    /// Tucks low, winds up, surges off the rollers and drops back with a cool nod.
    static DogPose GhostSprint(float t) => new()
    {
        pivot = Middle,
        offset = new Vector3(0, 0, -0.35f * Hold(t, 0.1f, 0.6f, 0.68f, 0.8f) + 0.75f * Hold(t, 0.7f, 0.95f, 1.35f, 2.0f)),
        noseUp = 9 * Hold(t, 0.68f, 0.82f, 0.9f, 1.2f) - 5 * Hold(t, 1.3f, 1.5f, 1.7f, 2f),
        roll = 7 * Wave(t, 2.2f) * Hold(t, 0.8f, 0.95f, 1.2f, 1.5f),
        stretch = -0.14f * Hold(t, 0.1f, 0.5f, 0.66f, 0.76f) - 0.06f * Hold(t, 0.8f, 0.9f, 1.2f, 1.5f),
        headUp = -24 * Hold(t, 0.1f, 0.4f, 1.4f, 1.8f) + 14 * Hold(t, 1.95f, 2.1f, 2.15f, 2.4f),
        earLeft = -28 * Hold(t, 0.6f, 0.8f, 1.5f, 1.9f), earRight = -28 * Hold(t, 0.6f, 0.8f, 1.5f, 1.9f),
        tailUp = 22 * Hold(t, 0.6f, 0.8f, 1.5f, 1.9f),
        cadence = 4f * Hold(t, 0.5f, 0.8f, 1.5f, 2.1f),
    };

    /// Three bunny hops, each higher, wiggling that fluffy bum all the way.
    static DogPose BiscuitHop(float t)
    {
        var up = 0.32f * Arc(t, 0.2f, 0.65f) + 0.45f * Arc(t, 0.75f, 1.25f) + 0.8f * Arc(t, 1.35f, 1.95f);
        var air = Mathf.Clamp01(up * 3);
        return new DogPose
        {
            pivot = RearWheel,
            offset = new Vector3(0, up, 0),
            noseUp = 14 * Wave(Mathf.Clamp(t - 1.35f, 0, 0.6f), 1.67f) * air,
            yaw = 20 * air * Mathf.Sign(Mathf.Sin(t * 5.6f)) * Hold(t, 0.2f, 0.4f, 1.9f, 2.1f) + 12 * Wave(t, 4) * Hold(t, 1.95f, 2.05f, 2.3f, 2.6f),
            stretch = 0.12f * air - 0.16f * (Hold(t, 0.64f, 0.69f, 0.7f, 0.78f) + Hold(t, 1.24f, 1.3f, 1.3f, 1.38f) + Hold(t, 1.94f, 2.0f, 2.02f, 2.2f) + Hold(t, 0f, 0.12f, 0.15f, 0.25f)),
            headUp = 12 * air, headRoll = 10 * Wave(t, 1.8f) * Hold(t, 0.1f, 0.3f, 2.2f, 2.6f),
            jaw = 24 * Hold(t, 0.1f, 0.3f, 2.2f, 2.6f),
            earLeft = -26 * air, earRight = -26 * air,
            tailYaw = 38 * Wave(t, 5) * Hold(t, 0, 0.2f, 2.3f, 2.7f),
        };
    }

    /// Pulls a long wheelie, throws the head back and howls at the moon.
    static DogPose MoonHowl(float t)
    {
        var up = Hold(t, 0.15f, 0.65f, 2.35f, 2.75f);
        var howl = Hold(t, 0.6f, 0.9f, 2.1f, 2.4f);
        return new DogPose
        {
            pivot = RearWheel,
            noseUp = up * (42 + 3 * Wave(t, 1.3f)),
            stretch = -0.1f * Hold(t, 0, 0.12f, 0.15f, 0.3f) - 0.12f * Hold(t, 2.7f, 2.78f, 2.8f, 3.0f),
            headUp = 36 * howl, headYaw = 10 * Wave(t, 0.6f) * howl,
            jaw = howl * (24 + 4 * Wave(t, 5)),
            earLeft = -24 * howl, earRight = -24 * howl,
            tailYaw = 16 * Wave(t, 2) * up,
            cadence = -0.6f * up,
        };
    }

    /// Up on the front wheel for two full spins, tongue out.
    static DogPose SpotSpin(float t)
    {
        var up = Hold(t, 0.2f, 0.6f, 1.95f, 2.35f);
        return new DogPose
        {
            pivot = FrontWheel,
            noseUp = -32 * up,
            yaw = 720 * Ramp(t, 0.45f, 2.15f),
            stretch = -0.1f * Hold(t, 0, 0.15f, 0.2f, 0.35f) - 0.14f * Hold(t, 2.33f, 2.4f, 2.42f, 2.6f),
            headUp = 30 * up, headRoll = 18 * Hold(t, 2.3f, 2.45f, 2.55f, 2.8f) + 8 * Wave(t, 3) * up,
            jaw = 25 * Hold(t, 0.3f, 0.6f, 2.45f, 2.75f),
            earLeft = 40 * up, earRight = 40 * up,
            tailUp = -24 * up, tailYaw = 26 * Wave(t, 4) * Hold(t, 0.4f, 0.6f, 2.4f, 2.7f),
            armRight = 75 * Hold(t, 0.9f, 1.1f, 1.7f, 1.95f),
        };
    }

    /// Crouches, vanishes off one side in a flash and skids back in from the other.
    static DogPose LightningDash(float t)
    {
        var away = t < 0.8f ? 5f * Mathf.Pow(Mathf.InverseLerp(0.48f, 0.72f, t), 2) : -5f * (1 - Mathf.Pow(Mathf.InverseLerp(1.15f, 1.5f, t), 0.6f));
        var skid = Hold(t, 1.4f, 1.55f, 1.7f, 2.1f);
        return new DogPose
        {
            pivot = FrontWheel,
            offset = new Vector3(0, 0, t > 1.5f ? 0.22f * Arc(t, 1.5f, 1.9f) : away),
            hidden = t > 0.76f && t < 1.12f,
            yaw = 34 * skid, roll = -13 * skid,
            noseUp = 10 * Hold(t, 0.46f, 0.52f, 0.7f, 0.8f),
            stretch = -0.2f * Hold(t, 0.05f, 0.35f, 0.46f, 0.52f),
            headUp = -18 * Hold(t, 0.05f, 0.35f, 0.5f, 0.8f) + 10 * Hold(t, 1.9f, 2.05f, 2.2f, 2.4f),
            jaw = 18 * Hold(t, 1.6f, 1.75f, 2.2f, 2.4f),
            earLeft = -32 * Hold(t, 0.4f, 0.5f, 1.6f, 1.9f), earRight = -32 * Hold(t, 0.4f, 0.5f, 1.6f, 1.9f),
            armLeft = 100 * Hold(t, 1.8f, 1.95f, 2.15f, 2.4f), armRight = 100 * Hold(t, 1.8f, 1.95f, 2.15f, 2.4f),
            cadence = 4 * Hold(t, 0.2f, 0.45f, 1.4f, 1.6f),
        };
    }

    /// Stretches long and low, hops, and barrel-rolls once with the bike.
    static DogPose SausageRoll(float t) => new()
    {
        pivot = Middle,
        offset = new Vector3(0, 0.95f * Arc(t, 0.55f, 1.65f), 0),
        roll = 360 * Ramp(t, 0.65f, 1.55f),
        stretch = -0.2f * Hold(t, 0.05f, 0.4f, 0.5f, 0.6f) - 0.15f * Hold(t, 1.62f, 1.7f, 1.72f, 1.95f),
        headUp = -12 * Hold(t, 0.05f, 0.35f, 0.5f, 0.7f) + 14 * Hold(t, 1.85f, 2.0f, 2.2f, 2.5f),
        jaw = 22 * Hold(t, 0.6f, 0.8f, 2.2f, 2.5f),
        earLeft = 38 * Hold(t, 0.6f, 0.8f, 1.5f, 1.75f), earRight = 38 * Hold(t, 0.6f, 0.8f, 1.5f, 1.75f),
        tailYaw = 36 * Wave(t, 5) * Hold(t, 1.65f, 1.8f, 2.3f, 2.6f),
        cadence = 2 * Hold(t, 0.5f, 0.7f, 1.5f, 1.7f),
    };

    /// Three little breaths in, then a sneeze that throws the whole Rig back and up.
    static DogPose SnortRocket(float t)
    {
        var breath = Hold(t, 0.05f, 0.2f, 0.25f, 0.35f) * 0.4f + Hold(t, 0.35f, 0.5f, 0.55f, 0.65f) * 0.65f + Hold(t, 0.65f, 0.9f, 1.05f, 1.13f);
        var blast = Hold(t, 1.1f, 1.18f, 1.3f, 1.6f);
        return new DogPose
        {
            pivot = RearWheel,
            offset = new Vector3(0, 0.55f * Arc(t, 1.15f, 2.05f), -0.7f * Hold(t, 1.13f, 1.4f, 1.6f, 2.5f)),
            noseUp = 24 * Hold(t, 1.15f, 1.4f, 1.6f, 2.0f),
            stretch = 0.08f * breath - 0.2f * Hold(t, 1.08f, 1.15f, 1.17f, 1.3f) - 0.14f * Hold(t, 2.02f, 2.1f, 2.12f, 2.3f),
            headUp = 26 * breath - 24 * blast, headRoll = 14 * Wave(t, 4) * Hold(t, 2.2f, 2.3f, 2.5f, 2.8f),
            jaw = 14 * breath + 28 * blast,
            earLeft = -30 * blast + 12 * Wave(t, 4) * Hold(t, 2.2f, 2.3f, 2.5f, 2.8f), earRight = -30 * blast - 12 * Wave(t, 4) * Hold(t, 2.2f, 2.3f, 2.5f, 2.8f),
            tailYaw = 30 * Wave(t, 5) * Hold(t, 2.1f, 2.3f, 2.6f, 2.9f),
        };
    }

    /// Drops its head like it has spotted a sheep, then laps the stage leaning into the turn.
    static DogPose RoundUp(float t)
    {
        var lap = Ramp(t, 0.45f, 2.1f);
        var a = lap * Mathf.PI * 2;
        var lean = Hold(t, 0.5f, 0.75f, 1.75f, 2.1f);
        return new DogPose
        {
            pivot = Middle,
            // A circle that starts and ends where the Dog stands, always facing along it.
            offset = new Vector3(0.6f * (1 - Mathf.Cos(a)), 0, 0.6f * Mathf.Sin(a)),
            yaw = 360 * lap, roll = -18 * lean,
            stretch = -0.12f * Hold(t, 0.05f, 0.3f, 1.8f, 2.2f),
            headUp = -22 * Hold(t, 0.05f, 0.3f, 1.8f, 2.1f) + 14 * Hold(t, 2.1f, 2.25f, 2.4f, 2.7f), headYaw = -22 * lean,
            jaw = 20 * Hold(t, 2.05f, 2.2f, 2.4f, 2.7f),
            earLeft = -26 * lean, earRight = -26 * lean,
            tailUp = -20 * lean, tailYaw = 28 * Wave(t, 4) * Hold(t, 2.1f, 2.25f, 2.5f, 2.75f),
            cadence = 3 * lean,
        };
    }

    /// Heaves itself up, hangs there for a moment, and drops like a safe.
    static DogPose WreckingBall(float t)
    {
        var height = 1.0f * Ramp(t, 0.35f, 1.1f) * (1 - Mathf.Pow(Mathf.InverseLerp(1.28f, 1.5f, t), 2));
        return new DogPose
        {
            pivot = Middle,
            offset = new Vector3(0, height + 0.1f * Arc(t, 1.5f, 1.8f), 0),
            roll = 6 * Wave(t, 2.5f) * Hold(t, 0.4f, 0.6f, 1.1f, 1.3f),
            stretch = -0.18f * Hold(t, 0.05f, 0.25f, 0.3f, 0.45f) + 0.12f * Hold(t, 0.4f, 0.6f, 1.2f, 1.45f) - 0.28f * Hold(t, 1.46f, 1.52f, 1.56f, 1.95f),
            headUp = 18 * Hold(t, 0.4f, 0.7f, 1.2f, 1.4f) - 16 * Hold(t, 1.48f, 1.56f, 1.7f, 2.1f),
            jaw = 24 * Hold(t, 1.45f, 1.55f, 2.2f, 2.6f),
            earLeft = 36 * Hold(t, 1.25f, 1.4f, 1.5f, 1.8f), earRight = 36 * Hold(t, 1.25f, 1.4f, 1.5f, 1.8f),
            armLeft = 70 * Hold(t, 2.0f, 2.15f, 2.35f, 2.6f), armRight = 70 * Hold(t, 2.0f, 2.15f, 2.35f, 2.6f),
            cadence = -0.5f * Hold(t, 0.4f, 0.6f, 1.5f, 1.8f),
        };
    }

    /// Stops pedaling, gives a long look over the shoulder, then one scornful spin.
    static DogPose SideEye(float t)
    {
        var look = Hold(t, 0.2f, 0.6f, 1.45f, 1.7f);
        return new DogPose
        {
            pivot = RearWheel,
            yaw = 360 * Ramp(t, 1.65f, 2.3f),
            noseUp = 20 * Hold(t, 1.6f, 1.8f, 2.1f, 2.35f),
            stretch = -0.06f * look - 0.14f * Hold(t, 2.28f, 2.35f, 2.37f, 2.55f),
            headYaw = 25 * look, headRoll = -9 * Hold(t, 0.7f, 0.9f, 1.4f, 1.65f), headUp = 6 * look + 14 * Hold(t, 2.35f, 2.5f, 2.6f, 2.9f),
            earLeft = -30 * Hold(t, 0.75f, 0.85f, 1.4f, 1.6f), earRight = -12 * Hold(t, 0.75f, 0.85f, 1.4f, 1.6f),
            jaw = 14 * Hold(t, 2.4f, 2.5f, 2.6f, 2.85f),
            tailYaw = 20 * Wave(t, 1.2f) * look,
            cadence = -0.95f * look + 3 * Hold(t, 1.6f, 1.8f, 2.1f, 2.4f),
        };
    }

    /// Rears up as tall as it goes, totters, and comes crashing down nose first.
    static DogPose Avalanche(float t)
    {
        var up = Ramp(t, 0.2f, 1.0f) * (1 - Mathf.Pow(Mathf.InverseLerp(1.8f, 2.15f, t), 2));
        var totter = Hold(t, 0.9f, 1.1f, 1.6f, 1.85f);
        return new DogPose
        {
            pivot = RearWheel,
            noseUp = 58 * up + 5 * Wave(t, 1.8f) * totter,
            roll = 7 * Wave(t, 1.4f) * totter,
            offset = new Vector3(0, 0.12f * Arc(t, 2.15f, 2.4f), 0),
            stretch = 0.1f * up - 0.24f * Hold(t, 2.12f, 2.19f, 2.22f, 2.6f),
            headUp = 16 * up - 20 * Hold(t, 2.12f, 2.2f, 2.3f, 2.6f), headRoll = 12 * Wave(t, 4) * Hold(t, 2.5f, 2.6f, 2.8f, 3.1f),
            jaw = 26 * Hold(t, 0.8f, 1.0f, 2.6f, 3.0f),
            earLeft = 34 * Hold(t, 1.85f, 2.0f, 2.2f, 2.5f), earRight = 34 * Hold(t, 1.85f, 2.0f, 2.2f, 2.5f),
            armRight = (85 + 16 * Wave(t, 3)) * Hold(t, 1.0f, 1.15f, 1.6f, 1.85f),
            tailYaw = 24 * Wave(t, 2) * Hold(t, 0.2f, 0.4f, 2.8f, 3.1f),
            cadence = -0.6f * up,
        };
    }
}
