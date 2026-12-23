using System;
using System.Collections.Generic;
using UnityEngine;

/// A fixed pool of small things drifting along beside the road near the rider: tumbleweeds, dust, fireflies, embers. They belong to the
/// rider's surroundings, not to places on the Route, so however far the ride goes there are never more of them.
/// Nothing shows over the road, in the camera's path or among the landmarks. Near any of those, and far up the road,
/// they are scaled down to nothing, so none pops in or out of sight.
public class SceneryDrift
{
    public class Kind
    {
        public string name;
        public int count;
        /// Builds one of them around the origin.
        public Action<SceneryMesh, System.Random> shape;
        /// How far beyond the road's edge it drifts, how high its middle is, and how much room it takes, in meters.
        public Vector2 beyond, height;
        public float radius;
        /// Meters a second along the road; negative comes toward the rider. `hop` is how high it bounces, `spin` degrees a second.
        public float speed, hop, spin;
        /// Meters a second upward, through `climb` meters, before starting again from the bottom. 0 for things that don't rise.
        public float rise, climb;
        /// The time in seconds that moves them; `Time.time` when not given.
        public Func<float> clock;
    }

    /// How far behind and ahead of the rider one lasts before it starts again up the road.
    const float Behind = 12f, Ahead = 80f;
    /// Over this much of the far end of the view they grow from nothing to full size.
    const float Fade = 24f;
    /// How finely a mote's path is checked for places it can't be shown, and how far to either side.
    const float Sample = 0.75f, Reach = 4f;

    class Mote { public Transform body; public float home, born, across, height, phase; public readonly Dictionary<int, bool> free = new(); }

    readonly RouteScenery scenery;
    readonly RoadsideRoom room;
    readonly Kind kind;
    readonly Mote[] motes;
    readonly List<(float from, float to)> taken;
    readonly System.Random random = new(41);
    bool placed;

    public SceneryDrift(RouteScenery scenery, RoadsideRoom room, Kind kind, Transform parent, Material material)
    {
        (this.scenery, this.room, this.kind) = (scenery, room, kind);
        taken = RoadsideRoom.Taken(scenery.Landmarks);
        // A Route without a roadside has nothing drifting beside it either.
        motes = new Mote[scenery.Joints.Length > 0 ? kind.count : 0];
        for (var i = 0; i < motes.Length; i++)
        {
            var body = scenery.Group(kind.name + " " + i, parent: parent).transform;
            var mesh = new SceneryMesh();
            kind.shape(mesh, random);
            scenery.Add(mesh, kind.name, body, material);
            motes[i] = new Mote { body = body, phase = Between(0f, 10f) };
        }
    }

    float Between(float low, float high) => Mathf.Lerp(low, high, (float)random.NextDouble());

    float OnRoad(float meters) => scenery.Track.Closed
        ? Mathf.Repeat(meters, scenery.Track.Main.Length) : Mathf.Clamp(meters, 0f, scenery.Track.Main.Length);

    Vector3 Place(Mote mote, float at, out Pose road)
    {
        road = RouteScenery.Upright(scenery.Track, OnRoad(at));
        return RaceTrack.Offset(road, mote.across).position;
    }

    /// Whether `mote` can be shown `at` meters along the road.
    bool Free(Mote mote, int sample)
    {
        if (mote.free.TryGetValue(sample, out var free)) return free;
        var track = scenery.Track;
        var at = sample * Sample;
        var meters = OnRoad(at);
        var lap = track.Main.Length;
        free = track.Closed || (at >= 0f && at <= lap);
        foreach (var (from, to) in taken) // on a loop, a stretch by the line reaches round it
            free &= !(meters > from && meters < to) && !(track.Closed && (meters + lap < to || meters - lap > from));
        free = free && room.For(SceneryStretches.Flat(Place(mote, at, out _)), kind.radius);
        return mote.free[sample] = free;
    }

    /// From 0, unseen, to 1: smaller toward anywhere it can't be shown, and at the far end of the view.
    float Size(Mote mote, float at, float lead)
    {
        var blocked = Reach;
        for (var i = Mathf.FloorToInt((at - Reach) / Sample); i <= Mathf.CeilToInt((at + Reach) / Sample); i++)
            if (!Free(mote, i)) blocked = Mathf.Min(blocked, Mathf.Abs(at - i * Sample));
        return Mathf.Clamp01((blocked - 1f) / (Reach - 1f)) * Mathf.Clamp01((Ahead - lead) / Fade);
    }

    /// Moves them all. `meters` is where the rider is.
    public void Step(float meters)
    {
        var track = scenery.Track;
        var length = track.Main.Length;
        var rider = OnRoad(meters);
        var now = kind.clock?.Invoke() ?? Time.time;
        foreach (var mote in motes)
        {
            var at = mote.home + kind.speed * (now - mote.born);
            var lead = track.Closed ? Mathf.Repeat(at - rider + length / 2f, length) - length / 2f : at - rider;
            if (!placed || lead < -Behind || lead > Ahead)
            {
                // At first, and after a jump, spread over the whole view; otherwise at the far end, where it starts from nothing.
                var fresh = placed && lead > -Behind - 20f && lead < Ahead + 20f;
                lead = fresh ? Between(Ahead - 3f, Ahead) : Between(0f, Ahead);
                (mote.home, mote.born, at) = (rider + lead, now, rider + lead);
                var side = random.Next(2) == 0 ? -1f : 1f;
                mote.across = side * (track.WidthMeters / 2f + kind.radius + Between(kind.beyond.x, kind.beyond.y));
                mote.height = Between(kind.height.x, kind.height.y);
                mote.free.Clear();
            }
            var size = Size(mote, at, lead);
            var up = 0f;
            if (kind.rise > 0f)
            {
                // Grows from nothing at the bottom and dies away at the top, so starting again isn't seen.
                up = Mathf.Repeat(kind.rise * now + mote.phase, kind.climb);
                size *= Mathf.Clamp01(Mathf.Min(up, kind.climb - up) / (kind.climb * 0.3f));
            }
            mote.body.gameObject.SetActive(size > 0f);
            if (size <= 0f) continue;
            mote.body.localScale = Vector3.one * size;
            var place = Place(mote, at, out var road);
            var bounce = kind.hop * Mathf.Abs(Mathf.Sin(now * 3f + mote.phase));
            mote.body.SetPositionAndRotation(place + Vector3.up * (mote.height + bounce + up),
                road.rotation * Quaternion.Euler(kind.spin * Mathf.Sign(kind.speed) * now + mote.phase * 36f, 0f, 0f));
        }
        placed = true;
    }
}
