using UnityEngine;

/// How much harder than FTP the rider is pushing, from 0 at FTP to 1 at 130% of it.
/// It eases in and out, so uneven power readings don't make the Dog twitch.
public class EffortSurge
{
    const float Full = 1.3f, RiseSeconds = 0.5f, FallSeconds = 0.9f;

    public float Amount { get; private set; }

    /// `effort` is power as a share of FTP. `off` clears the surge at once.
    public void Step(float effort, bool off, float seconds)
    {
        if (off) { Amount = 0f; return; }
        var goal = Mathf.InverseLerp(1f, Full, effort);
        Amount = Mathf.Lerp(Amount, goal, 1f - Mathf.Exp(-seconds / (goal > Amount ? RiseSeconds : FallSeconds)));
        if (goal == 0f && Amount < 0.01f) Amount = 0f;
    }
}
