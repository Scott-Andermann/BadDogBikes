using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Sizzle's look: trunks far thicker than a rider, with their crowns out of view overhead, over ferns and broad leaves. It keeps the woods' posts,
/// tunnel, arch and crowd, and stands giants at the ends of the tunnel and arch.
public class RainforestTheme : WoodsTheme
{
    static readonly Color32 Bark = Hex(0x5A4668), BarkDark = Hex(0x43334F), LeafDark = Hex(0x24505E), Leaf = Hex(0x2D6974), Fern = Hex(0x2F7A66),
        Lantern = Hex(0xFFD69D);

    /// A giant beside the road. `trunk` is its radius, and `foot` how far its roots reach.
    public struct Giant { public Pose pose; public float meters, side, trunk, foot, height; }

    /// Something low on the verge. `reach` is how far its leaves spread.
    public struct Plant { public Pose pose; public float meters, reach, height; }

    const float RootSpread = 1.5f, RootHeight = 2.6f;
    /// How far off the road's centre a Speed Trap board stands beyond the edge, and half its width.
    const float BoardOut = 4f, BoardHalf = 2.15f;

    Transform plants;

    public override bool ByStretch => false;

    /// One giant at every other joint, the sides taking turns, wherever it fits. Before a Speed Trap, where those are
    /// left out, giants stand well back instead, clear of the view to its board.
    public new static Giant[] TreePlaces(RaceTrack track, float[] traps, float spacing, RouteScenery.Landmark[] landmarks)
    {
        var joints = RouteScenery.JointMeters(track, spacing * 2f);
        var random = new System.Random(75); // the same forest every ride
        var room = new RoadsideRoom(track);
        Giant Grown(RoadsideRoom.Place place) => new Giant
        {
            pose = place.pose, meters = place.meters, side = place.side,
            foot = place.radius, trunk = place.radius / RootSpread, height = Between(random, 22f, 32f),
        };
        var near = room.Beside(joints, 0, joints.Length, landmarks, traps, random, new Vector2(1.1f, 2.1f), new Vector2(0.6f, 2.2f))
            .Select(Grown).ToList();
        near.AddRange(SetBack(track, traps, spacing, landmarks, room, random, Grown).ToList());
        near.AddRange(Beyond(track, traps, room, random, near.Select(g => g.pose.position).ToList(), Grown).ToList());
        return near.ToArray();
    }

    /// The giants before Speed Traps: at each joint and side, the nearest of a few distances that has room.
    static IEnumerable<Giant> SetBack(RaceTrack track, float[] traps, float spacing, RouteScenery.Landmark[] landmarks,
        RoadsideRoom room, System.Random random, System.Func<RoadsideRoom.Place, Giant> grown)
    {
        var taken = RoadsideRoom.Taken(landmarks);
        var stood = new List<Vector3>();
        foreach (var meters in RouteScenery.JointMeters(track, spacing * 2f))
        {
            if (!RoadsideRoom.TrapInSight(traps, meters, track.Main.Length) || taken.Any(t => meters > t.from && meters < t.to)) continue;
            foreach (var side in new[] { -1f, 1f })
            {
                var radius = Between(random, 1.1f, 2.1f);
                foreach (var gap in new[] { 5f, 7f, 10f, 14f, 19f })
                {
                    var pose = RaceTrack.Offset(RouteScenery.Upright(track, meters), side * (track.WidthMeters / 2f + radius + gap));
                    var place = new RoadsideRoom.Place { pose = pose, meters = meters, side = side, radius = radius };
                    // 4 m clear of every bend of the road, not only the one it stands beside.
                    if (!room.For(SceneryStretches.Flat(pose.position), radius + 3.9f) || HidesBoard(track, traps, place)
                        || stood.Any(other => Vector3.Distance(other, pose.position) < 5f)) continue;
                    stood.Add(pose.position);
                    yield return grown(place);
                    break;
                }
            }
        }
    }

    /// Giants past each Speed Trap corner, straight on from the way in, where a rider looks while slowing.
    static IEnumerable<Giant> Beyond(RaceTrack track, float[] traps, RoadsideRoom room, System.Random random,
        List<Vector3> stood, System.Func<RoadsideRoom.Place, Giant> grown)
    {
        foreach (var trap in traps)
        {
            var corner = RouteScenery.Upright(track, trap);
            var onward = RouteScenery.Upright(track, trap - 8f).rotation;
            for (var ahead = 9f; ahead <= 45f; ahead += 9f)
                for (var across = -16f; across <= 16f; across += 8f)
                {
                    var radius = Between(random, 1.1f, 2.1f);
                    var offset = new Vector3(across + Between(random, -3f, 3f), 0f, ahead + Between(random, -3f, 3f));
                    var pose = new Pose(corner.position + onward * offset, onward);
                    var place = new RoadsideRoom.Place { pose = pose, meters = Mathf.Repeat(trap - 1f, track.Main.Length), side = Mathf.Sign(offset.x), radius = radius };
                    if (!room.For(SceneryStretches.Flat(pose.position), radius + 3.9f) || HidesBoard(track, traps, place)
                        || stood.Any(other => Vector3.Distance(other, pose.position) < 7f)) continue;
                    stood.Add(pose.position);
                    yield return grown(place);
                }
        }
    }

    /// Whether a giant there would come between a rider nearing a Speed Trap and its board, on whichever side it is.
    static bool HidesBoard(RaceTrack track, float[] traps, RoadsideRoom.Place place)
    {
        var at = SceneryStretches.Flat(place.pose.position);
        foreach (var trap in traps)
            foreach (var side in new[] { -1f, 1f })
            {
                var board = SceneryStretches.Flat(RaceTrack.Offset(RouteScenery.Upright(track, trap), side * (track.WidthMeters / 2f + BoardOut)).position);
                for (var back = 0f; back <= RouteScenery.TrapSight + 4f; back += 2f)
                {
                    var eye = SceneryStretches.Flat(track.Main.PoseAt(trap - back).position);
                    var along = Mathf.Clamp01(Vector2.Dot(at - eye, board - eye) / (board - eye).sqrMagnitude);
                    // The whole board, not only its middle.
                    if (Vector2.Distance(at, Vector2.Lerp(eye, board, along)) < place.radius + BoardHalf * along) return true;
                }
            }
        return false;
    }

    /// Ferns and broad leaves on both verges, close in and farther back. They are low enough to see over.
    public static Plant[] PlantPlaces(RaceTrack track, RouteScenery.Landmark[] landmarks)
    {
        var random = new System.Random(76);
        var room = new RoadsideRoom(track);
        var half = track.WidthMeters / 2f;
        var taken = RoadsideRoom.Taken(landmarks.Where(m => m.type is "tunnel" or "crowd").ToArray());
        var places = new List<Plant>();
        var joints = RouteScenery.JointMeters(track, 3f);
        for (var i = 0; i < joints.Length; i++)
        {
            var meters = joints[i];
            if (taken.Any(t => meters > t.from && meters < t.to)) continue;
            foreach (var side in new[] { -1f, 1f })
                foreach (var (from, to) in new[] { (0.3f, 1.6f), (2.5f, 7f) })
                {
                    if (from > 1f && i % 2 == 1) continue; // half as many farther back
                    var reach = Between(random, 0.5f, 1.2f);
                    var along = meters + Between(random, -1.2f, 1.2f);
                    var pose = RaceTrack.Offset(RouteScenery.Upright(track, along), side * (half + reach + Between(random, from, to)));
                    var height = reach * Between(random, 0.8f, 1.8f);
                    if (room.For(SceneryStretches.Flat(pose.position), reach))
                        places.Add(new Plant { pose = pose, meters = meters, reach = reach, height = height });
                }
        }
        return places.ToArray();
    }

    protected override void AddRoadside(RouteScenery s, float spacing)
    {
        posts = s.Group("posts", hiddenByReducedMotion: true).transform;
        trees = s.Group("trees", hiddenByReducedMotion: true).transform;
        plants = s.Group("plants", hiddenByReducedMotion: true).transform;
        if (spacing <= 0f) return;
        foreach (var stretch in PlantPlaces(s.Track, s.Landmarks).GroupBy(p => (int)(p.meters / RouteScenery.ChunkMeters)))
            AddPlants(s, stretch);
        // In stretches, so the camera skips the ones it can't see.
        foreach (var stretch in TreePlaces(s.Track, s.Traps, spacing, s.Landmarks).GroupBy(t => (int)(t.meters / RouteScenery.ChunkMeters)))
            AddGiants(s, stretch, "trees", trees);
        foreach (var stretch in PostPlaces(s.Track, spacing).Select((pose, i) => (pose, i)).GroupBy(p => (int)(p.i * spacing / 2f / RouteScenery.ChunkMeters)))
            AddPosts(s, stretch.Select(p => p.pose));
        AddGates(s);
    }

    /// A giant on each side at both ends of the tunnel, and beside the arch, so they stand in the forest.
    void AddGates(RouteScenery s)
    {
        var room = new RoadsideRoom(s.Track);
        var giants = new List<Giant>();
        foreach (var mark in s.Landmarks.Where(m => m.type is "tunnel" or "arch"))
            foreach (var meters in new[] { mark.fromMeters - 3f, mark.toMeters + 3f })
                foreach (var side in new[] { -1f, 1f })
                {
                    const float foot = 1.9f;
                    var pose = RaceTrack.Offset(RouteScenery.Upright(s.Track, meters), side * (3.7f + Widening(s) + foot));
                    if (RoadsideRoom.TrapInSight(s.Traps, meters, s.Track.Main.Length)
                        || !room.For(SceneryStretches.Flat(pose.position), foot)) continue;
                    giants.Add(new Giant { pose = pose, meters = meters, side = side, foot = foot, trunk = foot / RootSpread, height = 30f });
                }
        if (giants.Count > 0) AddGiants(s, giants, "gate trees", s.LandmarkGroup);
    }

    void AddGiants(RouteScenery s, IEnumerable<Giant> places, string name, Transform parent)
    {
        var mesh = new SceneryMesh();
        foreach (var giant in places)
        {
            var turn = giant.meters;
            float h = giant.height, r = giant.trunk;
            AddTrunk(mesh, giant.pose, r, giant.foot, h, turn);
            mesh.Clump(giant.pose, new Vector3(0f, h, 0f), r * 4.5f, turn, LeafDark);
            mesh.Clump(giant.pose, new Vector3(r * 2f, h * 0.86f, r), r * 3f, turn + 1f, Leaf);
            mesh.Clump(giant.pose, new Vector3(-r * 2f, h * 0.76f, -r), r * 2.4f, turn + 2f, LeafDark);
        }
        s.Add(mesh, name, parent, s.Solid);
    }

    void AddPlants(RouteScenery s, IEnumerable<Plant> places)
    {
        var mesh = new SceneryMesh();
        foreach (var plant in places)
        {
            var turn = plant.meters * 2.3f + plant.reach * 7f;
            var color = plant.height > 1.3f ? Leaf : ((int)(turn * 3f) % 2 == 0 ? Fern : LeafDark);
            Vector3 P(Vector3 local) => plant.pose.position + plant.pose.rotation * local;
            // Fronds that rise from one stem, arch over and droop to a point. Only their tops: nothing looks from below.
            for (var i = 0; i < 5; i++)
            {
                var angle = turn + i * 2f * Mathf.PI / 5f;
                var way = new Vector3(Mathf.Cos(angle), 0f, Mathf.Sin(angle)) * plant.reach;
                var side = new Vector3(-way.z, 0f, way.x) * 0.2f;
                var lift = Vector3.up * (plant.height * (i % 2 == 0 ? 1f : 0.7f));
                var root = P(Vector3.down * 0.2f);
                Vector3 rise = way * 0.3f + lift * 0.85f, bend = way * 0.7f + lift;
                Vector3 nearLeft = P(rise - side * 0.6f), nearRight = P(rise + side * 0.6f), farLeft = P(bend - side), farRight = P(bend + side);
                mesh.Facing(root, nearLeft, nearRight, Vector3.up, color);
                mesh.Facing(nearLeft, farLeft, farRight, nearRight, Vector3.up, color);
                mesh.Facing(farLeft, P(way + lift * 0.45f), farRight, Vector3.up, color);
            }
        }
        s.Add(mesh, "plants", plants, s.Solid);
    }

    static void AddTrunk(SceneryMesh mesh, Pose at, float radius, float foot, float height, float turn)
    {
        mesh.Prism(at, new Vector3(0f, -RouteScenery.Deep, 0f), new Vector3(0f, height, 0f), radius, radius * 0.7f, 8, turn, Bark, BarkDark);
        // Buttress roots: thin fins from the trunk down to the ground.
        for (var i = 0; i < 5; i++)
        {
            var angle = turn + i * 2f * Mathf.PI / 5f;
            var reach = new Vector3(Mathf.Cos(angle), 0f, Mathf.Sin(angle));
            var side = new Vector3(-reach.z, 0f, reach.x);
            Vector3 P(Vector3 local) => at.position + at.rotation * local;
            var top = P(reach * radius * 0.8f + Vector3.up * RootHeight);
            var tip = P(reach * foot + Vector3.down * 0.8f);
            foreach (var flank in new[] { -1f, 1f })
            {
                var seat = P(reach * radius * 0.8f + side * (flank * radius * 0.4f) + Vector3.down * 0.8f);
                mesh.Facing(top, tip, seat, at.rotation * (side * flank + reach * 0.3f), flank > 0f ? Bark : BarkDark);
            }
        }
    }

    /// Giants along both sides whose boughs meet high over the road, with a string of lanterns under them.
    protected override void AddCanopy(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh boughs = new(), lanterns = new();
        var room = new RoadsideRoom(s.Track);
        var by = Widening(s);
        var n = 0;
        for (var m = mark.fromMeters; m <= mark.toMeters; m += 6f, n++)
        {
            var pose = RouteScenery.Upright(s.Track, m);
            var side = n % 2 == 0 ? -1f : 1f;
            var turn = n * 1.7f;
            const float foot = 1.7f;
            var at = RaceTrack.Offset(pose, side * (4.3f + by));
            if (room.For(SceneryStretches.Flat(at.position), foot))
            {
                AddTrunk(boughs, at, foot / RootSpread, foot, 28f, turn);
                boughs.Bar(pose, new Vector3(side * (4.3f + by), 8.5f, 0f), new Vector3(side * 0.8f, 11.5f, 0f), 0.5f, BarkDark);
            }
            boughs.Clump(pose, new Vector3(side * 1.4f, 12f, 1.4f), 3.2f, turn + 1f, Leaf);
            boughs.Clump(pose, new Vector3(-side * 1.6f, 13f, -1.2f), 3f, turn + 2f, LeafDark);
            for (var x = -2; x <= 2; x++)
                lanterns.Box(pose, new Vector3(x * (0.8f + by / 2f), 5.75f + 0.09f * x * x, 0f), new Vector3(0.13f, 0.17f, 0.13f), Lantern);
        }
        s.Add(boughs, "canopy", s.LandmarkGroup, s.Solid);
        s.Add(lanterns, "lanterns", s.LandmarkGroup, s.Glow);
    }
}
