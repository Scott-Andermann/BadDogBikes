using UnityEngine;

/// Keeps the rival drawn near the Dog; the HUD shows the true gap.
public static class RivalPlacement
{
    public const float VisibleRange = 40f;
    /// In a Race, riders show at their true distance until they are this far away.
    public const float RaceRange = 150f;
    public static bool InSight(float dogMeters, float rivalMeters) => Mathf.Abs(rivalMeters - dogMeters) <= RaceRange;
    public static float Clamp(float dogMeters, float rivalMeters) =>
        Mathf.Clamp(rivalMeters, dogMeters - VisibleRange, dogMeters + VisibleRange);
}
