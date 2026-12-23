using System.Collections.Generic;
using UnityEngine;

/// Where on the road each rider is drawn. Alone, riders use the whole road, each a little differently.
/// In a line, everyone copies the path of whoever leads it, so the line bends through a corner as one.
/// Rider 0 is the Dog.
public class Pack
{
    public struct Spot { public float meters, lateral; public bool hasLateral, wide, present, down; }

    class Rider
    {
        public float[] copies; // how much of each rider's path this one is riding; adds up to 1
        public float company, swing, swingSpeed;
        public Spot spot;
    }

    /// How far a passing rider swings out of the line.
    const float WideSwing = -1.7f;
    /// A rider on the Dog's wheel sits this far to the curb side, so the camera behind still sees the Dog.
    const float WheelOffset = 1.1f;
    /// Riders closer together than this ride as one line.
    const float LineGap = 12f;
    const float SettleSeconds = 2.5f, SwingSeconds = 0.6f;
    const float Wander = 0.45f;

    readonly RaceTrack track;
    readonly RidingLine solo, line, rival;
    readonly Rider[] riders;
    readonly float edge, room;
    readonly List<int> order = new();
    bool inLine;

    /// `before` is the pack this one takes over from: on the same track, the Dog rides on as it was and the lines are kept.
    public Pack(RaceTrack track, int count, Pack before = null)
    {
        this.track = track;
        edge = track.WidthMeters / 2f - 0.45f - 0.05f * track.WidthMeters;
        room = Mathf.Min(-track.OnRoad(WideSwing), track.DogLane - track.RivalLane);
        riders = new Rider[count];
        for (var i = 0; i < count; i++)
        {
            riders[i] = new Rider { copies = new float[count] };
            riders[i].copies[i] = 1f;
        }
        if (before?.track == track)
        {
            (solo, line, rival) = (before.solo, before.line, before.rival);
            var (dog, was) = (riders[0], before.riders[0]);
            (dog.company, dog.swing, dog.swingSpeed) = (was.company, was.swing, was.swingSpeed);
            return;
        }
        // Shortcuts leave and rejoin the road on the Dog's lane.
        var forks = new List<float>(track.ShortcutEntry);
        forks.AddRange(track.ShortcutExit);
        RidingLine Line(float lane, float left, float right) =>
            new RidingLine(track.Main, track.Closed, lane, Mathf.Min(lane, left), Mathf.Max(lane, right), forks);
        solo = Line(track.DogLane, -edge, edge);
        line = Line(track.DogLane, room - edge, edge - WheelOffset);
        rival = Line(track.RivalLane, -edge, edge - room);
    }

    /// Passes the riders' places in this frame. `snap` settles everyone at once, after a jump along the track.
    public void Step(Spot[] spots, bool inLine, float seconds, bool snap)
    {
        this.inLine = inLine;
        order.Clear();
        for (var i = 0; i < riders.Length; i++)
        {
            var rider = riders[i];
            var before = rider.spot;
            rider.spot = spots[i];
            if (spots[i].hasLateral)
            {
                rider.swingSpeed = !snap && before.hasLateral && seconds > 0f
                    ? (spots[i].lateral - before.lateral) / seconds : 0f;
                continue;
            }
            if (spots[i].present && !spots[i].down) order.Add(i);
            else Settle(i, i, false, snap ? 1f : seconds / SettleSeconds);
        }
        if (spots[0].hasLateral) return;
        order.Sort((a, b) => riders[b].spot.meters.CompareTo(riders[a].spot.meters));
        for (var from = 0; from < order.Count;)
        {
            var to = from + 1;
            if (inLine)
                while (to < order.Count && riders[order[to - 1]].spot.meters - riders[order[to]].spot.meters < LineGap) to++;
            var lead = order[from];
            for (var k = to - 1; k >= from; k--) if (!riders[order[k]].spot.wide) lead = order[k];
            for (var k = from; k < to; k++) Settle(order[k], lead, to - from > 1, snap ? 1f : seconds / SettleSeconds);
            from = to;
        }
        for (var i = 0; i < riders.Length; i++)
        {
            var r = riders[i];
            var gap = r.spot.meters - riders[0].spot.meters;
            var goal = !inLine ? 0f : r.spot.wide ? track.OnRoad(WideSwing) : i == 0 ? 0f : track.OnRoad(WheelOffset) * Mathf.InverseLerp(-1f, -3f, gap);
            if (snap) { r.swing = goal; r.swingSpeed = 0f; }
            else if (seconds > 0f) r.swing = Mathf.SmoothDamp(r.swing, goal, ref r.swingSpeed, SwingSeconds, Mathf.Infinity, seconds);
        }
    }

    void Settle(int i, int lead, bool together, float share)
    {
        var r = riders[i];
        if (!inLine) together = i > 0 || BesideRival();
        r.company = Mathf.MoveTowards(r.company, together ? 1f : 0f, share);
        for (var j = 0; j < r.copies.Length; j++) r.copies[j] = Mathf.MoveTowards(r.copies[j], j == lead ? 1f : 0f, share);
        var sum = 0f;
        foreach (var copy in r.copies) sum += copy;
        for (var j = 0; j < r.copies.Length; j++) r.copies[j] /= sum;
    }

    bool BesideRival()
    {
        for (var i = 1; i < riders.Length; i++)
            if (riders[i].spot.present && Mathf.Abs(riders[i].spot.meters - riders[0].spot.meters) < LineGap + 3f) return true;
        return false;
    }

    /// Meters right of the road's centre that rider `i` passes `meters` at.
    public float Side(int i, float meters)
    {
        var r = riders[i];
        if (r.spot.hasLateral) return r.spot.lateral;
        var side = 0f;
        for (var j = 0; j < r.copies.Length; j++)
            if (r.copies[j] > 0f) side += r.copies[j] * Path(j, meters, r.company, !inLine && i > 0 ? rival : line);
        side += r.swing;
        if (!inLine && i == 0) side = Mathf.Max(side, Mathf.Lerp(-edge, room - edge, r.company)); // leaves the Rival a way past
        if (!inLine && i > 0)
        {
            // The Rival gives the Dog room when they are side by side, both here and where the Dog is now.
            var gap = r.spot.meters - riders[0].spot.meters;
            var close = Mathf.InverseLerp(9f, 4f, Mathf.Abs(gap));
            side -= close * Mathf.Max(0f, side - (Mathf.Min(Side(0, meters), Side(0, meters - gap)) - room));
        }
        return Mathf.Clamp(side, -edge, edge);
    }

    /// How fast rider `i` is swinging sideways out of, or back into, the line.
    public float SwingSpeed(int i) => riders[i].swingSpeed;
    public float Swing(int i) => riders[i].swing;

    /// One rider's own way along the road: how far they commit to the line, and how they drift about it.
    float Path(int rider, float meters, float company, RidingLine shared)
    {
        if (!track.Closed) meters = Mathf.Clamp(meters, 0f, track.Main.Length);
        var ideal = shared == rival ? rival.At(meters) : Mathf.Lerp(solo.At(meters), line.At(meters), company);
        var commit = 0.85f + 0.15f * Wave(meters, 530f, rider * 2.1f);
        var drift = Wander * Mathf.Min(1f, edge / 4f) * (0.8f * Wave(meters, 97f, rider * 1.7f) + 0.2f * Wave(meters, 41f, rider * 2.9f));
        return shared.Lane + commit * (ideal - shared.Lane) + drift * shared.Freedom(meters);
    }

    static float Wave(float meters, float length, float phase) => Mathf.Sin(meters / length * 2f * Mathf.PI + phase);
}
