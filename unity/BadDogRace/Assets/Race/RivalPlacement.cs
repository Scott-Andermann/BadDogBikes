using UnityEngine;

/// Keeps the rival drawn near the Dog; the HUD shows the true gap.
public static class RivalPlacement
{
    public const float VisibleRange = 40f;
    public static float Clamp(float dogMeters, float rivalMeters) =>
        Mathf.Clamp(rivalMeters, dogMeters - VisibleRange, dogMeters + VisibleRange);
}
