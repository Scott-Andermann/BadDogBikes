"""Run with Blender --background --python-exit-code 1 --python <this file>."""
import json
import math
from pathlib import Path
import sys
import unittest

try:
    import bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
except ModuleNotFoundError:
    bpy = None

if bpy:
    kit = Path(__file__).resolve().parent
    sys.path[:0] = [str(kit), str(kit.parent / 'track-kit')]
    from looks import LOOKS
    from route_geometry import Fix, Planned, clean_line
    from route_world import ASPHALT, RouteWorld, make_sky


@unittest.skipUnless(bpy, 'requires Blender')
class RouteWorldTests(unittest.TestCase):
    def test_pavement_is_not_crossed_where_the_route_reverses_on_the_same_road(self):
        start = Fix(0, .01, 100)
        turn = Fix(0, .0153899, 102)
        line = clean_line([Planned([start, turn, start])])
        world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[]))

        def signed_turn(a, b, c):
            return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])

        for vertices, faces, colors, _ in world.tiles.values():
            for face, color in zip(faces, colors):
                if color != ASPHALT:
                    continue
                a, b, c, d = [vertices[i] for i in face]
                self.assertGreater(min(signed_turn(a, b, c), signed_turn(b, c, d),
                                       signed_turn(c, d, a), signed_turn(d, a, b)), 0)

    def test_pavement_is_as_wide_as_the_route_asks(self):
        line = clean_line([Planned([Fix(0, .01, 100), Fix(0, .0153899, 102)])])
        for extra, half in (({}, 6), ({'widthMeters': 3.2}, 1.6)):
            world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[], **extra))
            across = [vertices[i][1] for vertices, faces, colors, _ in world.tiles.values()
                      for face, color in zip(faces, colors) if color == ASPHALT for i in face]
            self.assertAlmostEqual(max(across), half, 2)
            self.assertAlmostEqual(min(across), -half, 2)


    def test_a_lap_leaves_no_gap_or_kink_in_the_road_at_the_line(self):
        ring = [Fix(.002 * math.sin(a / 20 * math.tau), .002 * math.cos(a / 20 * math.tau), 100) for a in range(21)]
        line = clean_line([Planned(ring)])
        self.assertTrue(line.loop)
        world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[], loop=True))
        for across in (-6, 6):
            end, start = world.surface(line.length, across), world.surface(0, across)
            self.assertLess(math.dist(end, start), .01)
            self.assertLess(math.dist(world.surface(-3, across), world.surface(line.length - 3, across)), .01)

    def test_a_route_gets_the_trees_or_buildings_it_asks_for(self):
        line = clean_line([Planned([Fix(0, .01, 100), Fix(0, .0153899, 102)])])

        def colors(**extra):
            world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[], **extra))
            return {color for _, _, painted, _ in world.tiles.values() for color in painted}

        trunk, roof = '413452', '555477'
        self.assertIn(trunk, colors(theme='blue-hour'))
        town = colors(theme='blue-hour', farther='buildings')
        self.assertIn(roof, town)
        self.assertNotIn(trunk, town)

    def test_giants_come_with_a_treeline_far_out_on_every_side_standing_on_the_ground(self):
        ring = [Fix(.001 * math.sin(a / 20 * math.tau), .001 * math.cos(a / 20 * math.tau), 100) for a in range(21)]
        line = clean_line([Planned(ring)])

        def far_out(**extra):
            world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[], loop=True,
                                    theme='blue-hour', **extra))
            tops = [v for vertices, _, colors, _ in world.tiles.values() for v in vertices
                    if v[2] > max(world.heights) + 15 and side_of(world, Vector((v[0], v[1])))[1] > 45]
            return world, tops

        world, tops = far_out(farther='giants')
        middle = sum(world.positions, Vector((0, 0))) / len(world.positions)
        radius = max((p - middle).length for p in world.positions)
        outside = {math.floor(math.atan2(v[1] - middle.y, v[0] - middle.x) / math.tau * 12) for v in tops
                   if math.dist(v[:2], middle) > radius}
        self.assertEqual(len(outside), 12, 'a gap in the treeline')
        self.assertLess(max(side_of(world, Vector((v[0], v[1])))[1] for v in tops), 82, 'beyond the end of the ground')
        self.assertEqual(far_out()[1], [], 'only the giants have a treeline')

    def test_every_look_builds_a_model_and_a_sky(self):
        line = clean_line([Planned([Fix(0, .01, 100), Fix(0, .0153899, 102)])])
        for name in LOOKS:
            world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[], theme=name))
            self.assertTrue(world.triangles() and make_sky(name).triangles(), name)


@unittest.skipUnless(bpy, 'requires Blender')
class LapGroundTests(unittest.TestCase):
    """A spiral's laps lie tens of meters apart in height, which the nearest road's height turns into sheer steps."""

    def test_ground_between_laps_slopes_from_one_to_the_other_and_stays_close_under_the_road(self):
        # Out, up and back 155 m to one side, climbing all the way.
        line = clean_line([Planned([Fix(0, 0, 100), Fix(0, .0054, 160), Fix(.0014, .0054, 180), Fix(.0014, 0, 240)])])
        world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[],
                                theme='hothouse', widthMeters=9))
        ground, grid = world.terrain.heights, world.terrain.grid
        steepest = max(abs(ground[x, y] - ground[near]) / grid for x, y in ground
                       for near in ((x + 1, y), (x, y + 1)) if near in ground)
        self.assertLess(steepest, 1.4)
        for meters in range(20, int(line.length) - 20, 10):
            for across in (-world.half - 2, world.half + 2):
                x, y, z = world.surface(meters, across)
                if side_of(world, Vector((x, y)))[1] < abs(across) - .5:
                    continue  # inside a bend, where another part of the road is nearer
                self.assertGreater(world.terrain.at(Vector((x, y))), z - 1.8, f'the road stands on a ledge at {meters} m')
                self.assertLess(world.terrain.at(Vector((x, y))), z, f'ground over the road at {meters} m')
        world.check_ground()


def side_of(world, point):
    """1 when `point` is to the right of its nearest road, -1 to the left, and how far from it."""
    _, index, distance = world.road.find((point.x, point.y, 0))
    heading, road = world.headings[index], world.positions[index]
    return (1 if heading.y * (point.x - road.x) - heading.x * (point.y - road.y) > 0 else -1), distance


@unittest.skipUnless(bpy, 'requires Blender')
class SeaTests(unittest.TestCase):
    def underfoot(self, world):
        """Everything the model draws, to drop a line onto."""
        vertices, faces = [], []
        for points, painted, _, _ in world.tiles.values():
            faces += [[len(vertices) + i for i in face] for face in painted]
            vertices += points
        return BVHTree.FromPolygons(vertices, faces)

    def assert_coast(self, world):
        sea = world.sea
        level = world.terrain.sea_level
        self.assertLess(level, min(world.heights) - 1)
        wet = dry = 0
        drawn = self.underfoot(world)
        for meters in range(2, int(world.stations[-1]) - 1, 40):
            for right_of in (-1, 1):
                for across in (world.half + .3, 45, 70):
                    x, y, z = world.surface(meters, right_of * across)
                    side, distance = side_of(world, Vector((x, y)))
                    if distance < across - 2 or not world.terrain.has(Vector((x, y))):
                        continue  # another stretch of road is nearer, or this is beyond the small squares
                    ground = world.terrain.at(Vector((x, y)))
                    where = f'{across} m out at {meters} m'
                    if across < world.half + 1:
                        # Something lies close under the road's edge, so there is no gap to look through.
                        hit = drawn.ray_cast(Vector((x, y, z - .1)), Vector((0, 0, -1)))[0]
                        self.assertTrue(hit and hit.z > z - 1.6, f'gap beside the road, {where}')
                    elif side == (1 if sea == 'right' else -1):
                        if across > 40:
                            self.assertLess(ground, level, f'no sea {where}')
                            wet += 1
                    else:
                        self.assertGreater(ground, level + 1, f'water on the land side, {where}')
                        dry += 1
        self.assertGreater(wet, 0)
        self.assertGreater(dry, 0)
        world.check_ground()

    def test_the_seaside_routes_have_sea_on_one_side_and_land_on_the_other(self):
        for route, side in (('route-dog-bone', 'left'), ('route-lighthouse-road', 'right')):
            data = json.loads((kit.parent / route / 'v1/route.json').read_text())
            self.assertEqual(data['sea'], side)
            self.assert_coast(RouteWorld(data))

    def test_the_road_stays_dry_and_supported_round_a_hairpin(self):
        start, turn, back = Fix(0, .01, 100), Fix(0, .0143899, 130), Fix(.0002, .0143899, 130)
        line = clean_line([Planned([start, turn, back, Fix(.0002, .01, 101)])])
        for side in ('left', 'right'):
            world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[],
                                    theme='low-tide', sea=side))
            world.check_ground()
            drawn = self.underfoot(world)
            for meters in range(3, int(line.length) - 3, 3):
                for across in (-world.half - .3, -world.half, 0, world.half, world.half + .3):
                    x, y, z = world.surface(meters, across)
                    hit = drawn.ray_cast(Vector((x, y, z + 1)), Vector((0, 0, -1)))[0]
                    self.assertTrue(hit and hit.z > world.terrain.sea_level + 1, f'water or a gap at the road, {meters} m')
                    self.assertLessEqual(hit.z, z + .1, f'something lies over the road, {meters} m')


if __name__ == '__main__':
    unittest.main(argv=[__file__])
