using System.Collections.Generic;
using System.Linq;
using UnityEngine;

/// Overgrowth's look: trunks far thicker than a rider, with their crowns out of view overhead, over ferns and broad leaves. It keeps the woods' posts,
/// tunnel, arch and crowd, and stands giants at the ends of the tunnel and arch.
public class RainforestTheme : WoodsTheme
{
    static readonly Color32 Bark = Hex(0x653E51), BarkDark = Hex(0x43293E), LeafDark = Hex(0x16513F), Leaf = Hex(0x287448),
        Lantern = Hex(0xFFD69D);

    /// A giant beside the road. `trunk` is its radius, and `foot` how far its roots reach.
    public struct Giant { public Pose pose; public float meters, side, trunk, foot, height; }

    /// Something low on the verge. `reach` is how far its leaves spread.
    public struct Plant { public Pose pose; public float meters, reach, height; }

    const float RootSpread = 1.5f;
    const float BoardHalf = 2.15f;

    Transform plants;
    Material trunksPaint, plantsPaint, rocksPaint, vinesPaint;
    System.Random pictures;
    Giant[] longGiants;
    Plant[] longPlants;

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
        var near = room.Beside(joints, 0, joints.Length, landmarks, traps, random, new Vector2(2.3f, 4.1f), new Vector2(0.5f, 1.8f))
            .Where(place => !HidesBoard(track, traps, place)).Select(Grown).ToList();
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
                var radius = Between(random, 1.9f, 3.1f);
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
                    var radius = Between(random, 1.9f, 3.1f);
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
        for (var i = 0; i < traps.Length; i++)
        {
            if (track.BoardPositions.Length == traps.Length)
            {
                if (Hides(track.BoardPositions[i], traps[i])) return true;
            }
            else
            {
                var corner = RouteScenery.Upright(track, traps[i]);
                var offset = track.WidthMeters / 2f + 4f;
                if (Hides(RaceTrack.Offset(corner, offset).position, traps[i])
                    || Hides(RaceTrack.Offset(corner, -offset).position, traps[i])) return true;
            }
        }
        return false;

        bool Hides(Vector3 position, float trap)
        {
            var board = SceneryStretches.Flat(position);
            if ((at - board).sqrMagnitude > 60f * 60f) return false;
            for (var back = 0f; back <= RouteScenery.TrapSight + 10f; back += 1f)
            {
                var eye = SceneryStretches.Flat(track.Main.PoseAt(trap - back).position);
                var line = board - eye;
                var along = Mathf.Clamp01(Vector2.Dot(at - eye, line) / Mathf.Max(.001f, line.sqrMagnitude));
                if (Vector2.Distance(at, eye + line * along) < place.radius + BoardHalf * along + .4f) return true;
            }
            return false;
        }
    }

    /// Ferns and broad leaves on both verges, close in and farther back. They are low enough to see over.
    public static Plant[] PlantPlaces(RaceTrack track, RouteScenery.Landmark[] landmarks)
    {
        var random = new System.Random(76);
        var room = new RoadsideRoom(track);
        var half = track.WidthMeters / 2f;
        var taken = RoadsideRoom.Taken(landmarks.Where(m => m.type is "tunnel" or "crowd").ToArray());
        var places = new List<Plant>();
        var joints = RouteScenery.JointMeters(track, 2.1f);
        for (var i = 0; i < joints.Length; i++)
        {
            var meters = joints[i];
            if (taken.Any(t => meters > t.from && meters < t.to)) continue;
            foreach (var side in new[] { -1f, 1f })
                foreach (var (from, to) in new[] { (0.32f, 0.94f), (1.6f, 2.8f) })
                {
                    if (from > 1f && i % 2 == 1) continue; // half as many farther back
                    var reach = Between(random, 0.85f, 1.65f);
                    var along = meters + Between(random, -1.2f, 1.2f);
                    var pose = RaceTrack.Offset(RouteScenery.Upright(track, along), side * (half + reach + Between(random, from, to)));
                    var height = Mathf.Min(2.55f, reach * Between(random, 1.35f, 2.1f));
                    if (room.For(SceneryStretches.Flat(pose.position), reach))
                        places.Add(new Plant { pose = pose, meters = meters, reach = reach, height = height });
                }
        }
        return places.ToArray();
    }

    protected override void AddRoadside(RouteScenery s, float spacing)
    {
        s.Solid.EnableKeyword("RAINFOREST_LIGHT");
        pictures = new System.Random(77);
        trunksPaint = RainforestMesh.Paint(s, "Rainforest/trunks", BarkDark);
        plantsPaint = RainforestMesh.Paint(s, "Rainforest/plants");
        rocksPaint = RainforestMesh.Paint(s, "Rainforest/rocks", Hex(0x442D46));
        vinesPaint = RainforestMesh.Paint(s, "Rainforest/vines");
        posts = s.Group("posts", hiddenByReducedMotion: true).transform;
        trees = s.Group("trees", hiddenByReducedMotion: true).transform;
        plants = s.Group("plants", hiddenByReducedMotion: true).transform;
        if (s.Long)
        {
            // Keep placements for the full lap, and build their meshes only while nearby.
            longPlants = PlantPlaces(s.Track, s.Landmarks);
            longGiants = TreePlaces(s.Track, s.Traps, s.Track.Main.Length / s.Joints.Length, s.Landmarks);
            AddGates(s);
            return;
        }
        if (spacing <= 0f) return;
        foreach (var stretch in PlantPlaces(s.Track, s.Landmarks).GroupBy(p => (int)(p.meters / RouteScenery.ChunkMeters)))
            AddPlants(s, stretch);
        // In stretches, so the camera skips the ones it can't see.
        foreach (var stretch in TreePlaces(s.Track, s.Traps, spacing, s.Landmarks).GroupBy(t => (int)(t.meters / RouteScenery.ChunkMeters)))
            AddGiants(s, stretch, "trees", trees);
        foreach (var stretch in PostPlaces(s.Track, spacing * 2f).Select((pose, i) => (pose, i)).GroupBy(p => (int)(p.i * spacing / RouteScenery.ChunkMeters)))
            AddPosts(s, stretch.Select(p => p.pose));
        AddGates(s);
    }

    public override void DressStretch(RouteScenery s, Stretch stretch)
    {
        var joints = s.Joints[stretch.FirstJoint..stretch.EndJoint];
        var from = joints[0];
        var to = stretch.EndJoint < s.Joints.Length ? s.Joints[stretch.EndJoint] : s.Track.Main.Length;
        bool InStretch(float meters) => meters >= from && meters < to;

        pictures = new System.Random(77 + stretch.Index);
        AddPlants(s, longPlants.Where(p => InStretch(p.meters)));
        var giants = longGiants.Where(g => InStretch(g.meters)).ToArray();
        if (giants.Length > 0) AddGiants(s, giants, "trees", trees);
        AddPosts(s, PostPlaces(s.Track, joints));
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
                    const float foot = 2.8f;
                    var pose = RaceTrack.Offset(RouteScenery.Upright(s.Track, meters), side * (3.7f + Widening(s) + foot));
                    if (RoadsideRoom.TrapInSight(s.Traps, meters, s.Track.Main.Length)
                        || !room.For(SceneryStretches.Flat(pose.position), foot)) continue;
                    giants.Add(new Giant { pose = pose, meters = meters, side = side, foot = foot, trunk = foot / RootSpread, height = 30f });
                }
        if (giants.Count > 0) AddGiants(s, giants, "gate trees", s.LandmarkGroup);
    }

    void AddGiants(RouteScenery s, IEnumerable<Giant> places, string name, Transform parent)
    {
        var branches = new SceneryMesh();
        var trunks = new RainforestMesh();
        var vines = new RainforestMesh();
        Giant? previous = null;
        foreach (var giant in places)
        {
            var pose = giant.pose;
            var radius = giant.foot;
            var side = giant.side;
            trunks.Tree(pictures.Next(6), pose.position, pose.rotation * Vector3.right, radius, giant.height);
            branches.Clump(pose, new Vector3(0f, giant.height, 0f), radius * 2.3f, giant.meters, LeafDark);
            var rise = Between(pictures, 10.6f, 13.5f);
            var reach = Between(pictures, 4.2f, 7.8f);
            var elbow = new Vector3(-side * reach * .55f, rise - .65f, 0f);
            var end = new Vector3(-side * reach, rise, 1.2f);
            branches.Bar(pose, Vector3.up * (rise - 2.6f), elbow, .86f, Bark);
            branches.Bar(pose, elbow, end, .56f, BarkDark);
            branches.Clump(pose, end + Vector3.up * 1.2f, 3.4f, giant.meters, Leaf);
            if (previous is Giant last && last.side != side && Vector3.Distance(last.pose.position, pose.position) < 18f)
            {
                var span = pose.position - last.pose.position;
                var height = Mathf.Max(pose.position.y, last.pose.position.y) + 10.8f;
                var a = last.pose.position + .04f * span;
                var b = pose.position - .04f * span;
                a.y = b.y = height;
                vines.Vine(pictures.Next(6), a, b, Between(pictures, 3.2f, 4.9f));
                previous = null;
            }
            else previous = giant;
            if (pictures.Next(4) != 0)
                vines.Vine(pictures.Next(6), pose.position + Vector3.up * (rise - 1.6f),
                    pose.position + pose.rotation * end, Between(pictures, 2.1f, 3.4f));
        }
        s.Add(branches, name, parent, s.Solid);
        trunks.Build(s, "giant trunks", parent, trunksPaint);
        vines.Build(s, "branch vines", parent, vinesPaint);
    }

    void AddPlants(RouteScenery s, IEnumerable<Plant> places)
    {
        var foliage = new RainforestMesh();
        var rocks = new RainforestMesh();
        foreach (var plant in places)
        {
            var right = plant.pose.rotation * Quaternion.Euler(0f, Between(pictures, -40f, 40f), 0f) * Vector3.right;
            var root = plant.pose.position - Vector3.up * .23f;
            if (plant.reach > 1.1f && pictures.Next(4) == 0)
            {
                var cell = pictures.Next(6);
                var height = plant.height * (cell == 2 ? .58f : .93f);
                rocks.Boulder(cell, root, right, plant.reach, height);
                if (cell == 0)
                    foliage.Plant(5, root + Vector3.up * height * .9f, right, .52f, .7f);
            }
            else
            {
                var cell = pictures.Next(6);
                foliage.Plant(cell, root, right, plant.reach, plant.height);
            }
        }
        foliage.Build(s, "tropical plants", plants, plantsPaint);
        rocks.Build(s, "mossy rocks", plants, rocksPaint);
    }

    /// Giants along both sides whose boughs meet high over the road, with a string of lanterns under them.
    protected override void AddCanopy(RouteScenery s, RouteScenery.Landmark mark)
    {
        SceneryMesh boughs = new(), lanterns = new();
        RainforestMesh trunks = new(), vines = new();
        var room = new RoadsideRoom(s.Track);
        var by = Widening(s);
        var n = 0;
        for (var m = mark.fromMeters; m <= mark.toMeters; m += 6f, n++)
        {
            var pose = RouteScenery.Upright(s.Track, m);
            var side = n % 2 == 0 ? -1f : 1f;
            var turn = n * 1.7f;
            const float foot = 2.6f;
            var at = RaceTrack.Offset(pose, side * (5.1f + by));
            if (room.For(SceneryStretches.Flat(at.position), foot))
            {
                trunks.Tree(pictures.Next(6), at.position, at.rotation * Vector3.right, foot, 28f);
                boughs.Bar(pose, new Vector3(side * (5.1f + by), 8.5f, 0f), new Vector3(side * 0.8f, 11.5f, 0f), 0.5f, BarkDark);
            }
            boughs.Clump(pose, new Vector3(side * 1.4f, 12f, 1.4f), 3.2f, turn + 1f, Leaf);
            boughs.Clump(pose, new Vector3(-side * 1.6f, 13f, -1.2f), 3f, turn + 2f, LeafDark);
            if (n % 2 == 0)
            {
                var centre = pose.position + Vector3.up * 10.5f;
                var span = pose.rotation * Vector3.right * (5.8f + by);
                vines.Vine(n / 2 % 6, centre - span, centre + span, 4.6f);
            }
            for (var x = -2; x <= 2; x++)
                lanterns.Box(pose, new Vector3(x * (0.8f + by / 2f), 5.75f + 0.09f * x * x, 0f), new Vector3(0.13f, 0.17f, 0.13f), Lantern);
        }
        s.Add(boughs, "canopy", s.LandmarkGroup, s.Solid);
        s.Add(lanterns, "lanterns", s.LandmarkGroup, s.Glow);
        trunks.Build(s, "canopy roots", s.LandmarkGroup, trunksPaint);
        vines.Build(s, "hanging vines", s.Group("vines", hiddenByReducedMotion: true, parent: s.LandmarkGroup).transform, vinesPaint);
    }
}
