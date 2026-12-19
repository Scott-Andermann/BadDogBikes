using System;
using System.Collections.Generic;
using UnityEngine;

/// Each Dog's signature move, played on the menu stage when it is picked or tapped.
/// Names and descriptions shown in the app live in src/kennel/signatures.ts.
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
        { "terrier", new Move { seconds = 2.6f, pose = AlleyBackflip, cues = new[] { new Cue(0.4f, Effect.Dust, 0, 0, 0), new Cue(1.45f, Effect.Dust, 0, 0, 0), new Cue(1.5f, Effect.Shards, 0, 1.5f, 0) } } },
        { "greyhound", new Move { seconds = 2.6f, pose = GhostSprint, cues = new[] { new Cue(0.75f, Effect.Dust, 0, 0.1f, -0.7f), new Cue(0.95f, Effect.Shards, 0, 0.6f, -0.9f), new Cue(1.2f, Effect.Shards, 0, 0.6f, -0.9f) } } },
        { "corgi", new Move { seconds = 2.7f, pose = BiscuitHop, cues = new[] { new Cue(0.65f, Effect.Dust, 0, 0, 0), new Cue(1.25f, Effect.Dust, 0, 0, 0), new Cue(1.95f, Effect.Dust, 0, 0, 0), new Cue(1.95f, Effect.Shards, 0, 1.4f, 0) } } },
        { "husky", new Move { seconds = 3.2f, pose = MoonHowl, cues = new[] { new Cue(0.9f, Effect.Ring, 0, 2.2f, -0.1f), new Cue(1.3f, Effect.Ring, 0, 2.2f, -0.1f), new Cue(1.7f, Effect.Ring, 0, 2.2f, -0.1f), new Cue(2.75f, Effect.Dust, 0, 0, 0.6f) } } },
        { "dalmatian", new Move { seconds = 2.8f, pose = SpotSpin, cues = new[] { new Cue(0.8f, Effect.Shards, 0, 1.3f, 0.3f), new Cue(1.4f, Effect.Shards, 0, 1.3f, 0.3f), new Cue(2.35f, Effect.Dust, 0, 0, -0.6f) } } },
        { "whippet", new Move { seconds = 2.5f, pose = LightningDash, cues = new[] { new Cue(0.5f, Effect.Shards, 0, 0.7f, 0), new Cue(0.52f, Effect.Ring, 0, 0.8f, 0), new Cue(1.5f, Effect.Dust, 0, 0, 0.5f), new Cue(1.5f, Effect.Shards, 0, 0.5f, -0.5f) } } },
    };

    public static bool Has(string dog) => dog != null && Moves.ContainsKey(dog);
    public static float Seconds(string dog) => Moves[dog].seconds;
    public static Cue[] Cues(string dog) => Moves[dog].cues;
    /// The pose `t` seconds in. It starts and ends at rest, so the Dog slides back into riding.
    public static DogPose At(string dog, float t) => Moves[dog].pose(t);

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
}
