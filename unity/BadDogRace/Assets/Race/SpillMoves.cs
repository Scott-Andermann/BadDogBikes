using UnityEngine;

public static class SpillMoves
{
    public static bool Active(string kind) => kind is "fishtail" or "spinout" or "wipeout" or "flat" or "chain";
    public static bool BikeIssue(string kind) => kind is "flat" or "chain";

    // These ages are in simulation seconds, matching routeTuning.spillSeconds.
    public static float Seconds(string kind) => kind switch
    {
        "fishtail" => 1f,
        "spinout" => 2.4f,
        "wipeout" => 5.5f,
        "flat" or "chain" => 18f,
        _ => 0f,
    };

    static float Ease(float from, float to, float age) => Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(from, to, age));

    public static float TurnDirection(SplinePath road, float corner)
    {
        const float reach = 6f; // Same 12 m window the Route importer uses to find the corner.
        var bend = Cornering.Bend(road.PoseAt(corner - reach).position, road.PoseAt(corner).position, road.PoseAt(corner + reach).position);
        return bend < 0f ? -1f : 1f;
    }

    public static float Roadside(string kind, float age, float repair)
    {
        if (!Active(kind) || kind == "fishtail") return 0f;
        var returning = BikeIssue(kind) ? Ease(0f, 0.75f, repair) : 1f - Ease(Seconds(kind) - 0.6f, Seconds(kind), age);
        return Ease(0f, 1f, age) * returning;
    }

    public static DogPose At(string kind, float age, float repair, bool reducedMotion, float turn = 1f)
    {
        if (!Active(kind)) return default;
        if (kind == "fishtail")
        {
            var u = Mathf.Clamp01(age);
            var swing = Mathf.Sin(2f * Mathf.PI * u) * Mathf.Sin(Mathf.PI * u);
            return new DogPose { yaw = swing * (reducedMotion ? 7f : 28f), roll = -swing * 17f, headYaw = -swing * 18f, pivot = Vector3.forward * 0.65f };
        }
        if (kind == "spinout")
        {
            var u = Ease(0f, 1.8f, age);
            var tilt = Mathf.Sin(Mathf.PI * u);
            return new DogPose
            {
                yaw = turn * (reducedMotion ? tilt * 12f : u * 360f),
                roll = -turn * 30f * tilt,
                jaw = 16f * tilt,
                armLeft = turn > 0f ? 24f * tilt : 0f,
                armRight = turn < 0f ? 24f * tilt : 0f,
            };
        }
        var fall = Ease(0f, 0.65f, age);
        var up = BikeIssue(kind) ? Ease(2.2f, 3f, age) : Ease(4.4f, 5.5f, age);
        var onGround = fall * (1f - up);
        var fixing = BikeIssue(kind) ? up * Ease(0f, 0.75f, repair) : 0f;
        var hands = fixing * (8f + (reducedMotion ? 0f : 9f * Mathf.Sin((15f - repair) * 6f)));
        var leftHand = kind == "chain" ? turn > 0f : turn < 0f;
        return new DogPose
        {
            roll = -turn * (onGround * (reducedMotion ? 27f : 72f) + fixing * 12f),
            yaw = turn * onGround * (reducedMotion ? 8f : 40f),
            offset = Vector3.up * (reducedMotion ? 0f : 0.12f * onGround),
            dogOffset = reducedMotion ? Vector3.zero : new Vector3(turn * (0.62f * onGround + 0.8f * fixing), -0.42f * fixing, 0.12f * onGround),
            headUp = -24f * fixing,
            headYaw = turn * (kind == "chain" ? -20f : 20f) * fixing,
            armLeft = leftHand ? hands : 0f,
            armRight = leftHand ? 0f : hands,
        };
    }
}
