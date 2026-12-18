using UnityEngine;

/// Keeps the rival drawn near the Dog; the HUD shows the true gap.
public static class RivalPlacement
{
    public const float VisibleRange = 40f;
    public static float Clamp(float dogMeters, float rivalMeters) =>
        Mathf.Clamp(rivalMeters, dogMeters - VisibleRange, dogMeters + VisibleRange);

    /// Where to draw the rival on the main road. `dogMain` is the Dog's main-road position, which on a
    /// Shortcut differs from the frame's dogMeters; the frame's rivalMeters is already main-road meters.
    public static float Drawn(RaceFrame f, float dogMain) => Clamp(dogMain, f.rivalMeters);
}
