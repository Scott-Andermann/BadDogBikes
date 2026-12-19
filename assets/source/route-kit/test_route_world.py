"""Run with Blender --background --python-exit-code 1 --python <this file>."""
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
    from route_geometry import Fix, Planned, clean_line
    from route_world import ASPHALT, RouteWorld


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


if __name__ == '__main__':
    unittest.main(argv=[__file__])
