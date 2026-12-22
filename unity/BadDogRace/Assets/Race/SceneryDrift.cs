using System;
using UnityEngine;

/// A fixed pool of small things drifting along beside the road near the rider: tumbleweeds, dust. They belong to the
/// rider's surroundings, not to places on the Route, so however far the ride goes there are never more of them.
/// Nothing shows over the road or in the camera's path.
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
    }

    /// How far behind and ahead of the rider one lasts before it starts again up the road.
    const float Behind = 12f, Ahead = 80f;

    class Mote { public Transform body; public float home, born, across, height, phase; }

    readonly RouteScenery scenery;
    readonly RoadsideRoom room;
    readonly Kind kind;
    readonly Mote[] motes;
    readonly System.Random random = new(41);
    bool placed;

    public SceneryDrift(RouteScenery scenery, RoadsideRoom room, Kind kind, Transform parent, Material material)
    {
        (this.scenery, this.room, this.kind) = (scenery, room, kind);
        motes = new Mote[kind.count];
        for (var i = 0; i < kind.count; i++)
        {
            var body = scenery.Group(kind.name + " " + i, parent: parent).transform;
            var mesh = new SceneryMesh();
            kind.shape(mesh, random);
            scenery.Add(mesh, kind.name, body, material);
            motes[i] = new Mote { body = body, phase = Between(0f, 10f) };
        }
    }

    float Between(float low, float high) => Mathf.Lerp(low, high, (float)random.NextDouble());

    /// Moves them all. `meters` is where the rider is.
    public void Step(float meters)
    {
        var track = scenery.Track;
        var length = track.Main.Length;
        float OnRoad(float m) => track.Closed ? Mathf.Repeat(m, length) : Mathf.Clamp(m, 0f, length);
        var rider = OnRoad(meters);
        var now = Time.time;
        foreach (var mote in motes)
        {
            var at = mote.home + kind.speed * (now - mote.born);
            var lead = track.Closed ? Mathf.Repeat(at - rider + length / 2f, length) - length / 2f : at - rider;
            if (!placed || lead < -Behind || lead > Ahead)
            {
                // At first, and after a jump, spread over the whole view; otherwise far enough up the road not to pop into sight.
                var fresh = placed && lead < -Behind && lead > -Behind - 20f;
                lead = fresh ? Between(45f, Ahead) : Between(0f, Ahead);
                (mote.home, mote.born, at) = (rider + lead, now, rider + lead);
                var side = random.Next(2) == 0 ? -1f : 1f;
                mote.across = side * (track.WidthMeters / 2f + kind.radius + Between(kind.beyond.x, kind.beyond.y));
                mote.height = Between(kind.height.x, kind.height.y);
            }
            var road = RouteScenery.Upright(track, OnRoad(at));
            var place = RaceTrack.Offset(road, mote.across).position;
            var shown = (track.Closed || (at >= 0f && at <= length)) && room.For(SceneryStretches.Flat(place), kind.radius);
            mote.body.gameObject.SetActive(shown);
            if (!shown) continue;
            var bounce = kind.hop * Mathf.Abs(Mathf.Sin(now * 3f + mote.phase));
            mote.body.SetPositionAndRotation(place + Vector3.up * (mote.height + bounce),
                road.rotation * Quaternion.Euler(kind.spin * Mathf.Sign(kind.speed) * now + mote.phase * 36f, 0f, 0f));
        }
        placed = true;
    }
}
