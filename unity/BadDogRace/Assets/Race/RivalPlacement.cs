using UnityEngine;

/// Keeps the rival drawn near the Dog; the HUD shows the true gap.
public static class RivalPlacement
{
    public const float VisibleRange = 40f;
    /// In a Race, riders show at their true distance until they are this far away.
    public const float RaceRange = 150f;
    public static float Gap(float dogMeters, float rivalMeters, float lap = 0f)
    {
        var gap = rivalMeters - dogMeters;
        return lap > 0f ? gap - Mathf.Round(gap / lap) * lap : gap;
    }

    public static bool InSight(float dogMeters, float rivalMeters, float lap = 0f) =>
        Mathf.Abs(Gap(dogMeters, rivalMeters, lap)) <= RaceRange;
    public static float Clamp(float dogMeters, float rivalMeters) =>
        Mathf.Clamp(rivalMeters, dogMeters - VisibleRange, dogMeters + VisibleRange);
}
