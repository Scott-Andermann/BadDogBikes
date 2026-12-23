"""Run with Blender --background --python-exit-code 1 --python <this file>."""
import math
from pathlib import Path
import sys
import unittest

try:
    import bpy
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

    def test_every_look_builds_a_model_and_a_sky(self):
        line = clean_line([Planned([Fix(0, .01, 100), Fix(0, .0153899, 102)])])
        for name in LOOKS:
            world = RouteWorld(dict(points=line.points, stations=line.stations, drawn=line.drawn, traps=[], theme=name))
            self.assertTrue(world.triangles() and make_sky(name).triangles(), name)


if __name__ == '__main__':
    unittest.main(argv=[__file__])
