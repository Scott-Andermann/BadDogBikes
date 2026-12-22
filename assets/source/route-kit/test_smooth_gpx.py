import json
import math
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[3] / 'scripts/smooth-gpx.py'
METER = 1 / 111320  # degrees of longitude on the equator


def rounded_square(side=300, corner=60, step=30):
    """A lap with four bends, recorded as sparsely as a planned route."""
    out = []
    centres = ((side, side, 0), (0, side, 90), (0, 0, 180), (side, 0, 270))
    for x, y, start in centres:
        for k in range(5):
            a = math.radians(start + 22.5 * k)
            out.append((x + corner * math.cos(a), y + corner * math.sin(a)))
        a = math.radians(start + 90)
        bx, by = out[-1]
        heading = a + math.pi / 2
        for k in range(1, side // step):
            out.append((bx + k * step * math.cos(heading), by + k * step * math.sin(heading)))
    return out + out[:1]


def gpx(points, ele=True):
    body = ''.join(f'<trkpt lat="{y * METER:.8f}" lon="{41 + x * METER:.8f}">{"<ele>100</ele>" if ele else ""}</trkpt>'
                   for x, y in points)
    return f'<gpx><trk><trkseg>{body}</trkseg></trk></gpx>'


class SmoothGpx(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.dir = Path(work.name)

    def run_smooth(self, text, name='ride.gpx', out='smooth.gpx'):
        source = self.dir / name
        source.write_text(text)
        self.out = self.dir / out
        return subprocess.run([sys.executable, str(SCRIPT), str(source), str(self.out)], text=True, capture_output=True)

    def written(self):
        found = re.findall(r'<trkpt lat="([^"]+)" lon="([^"]+)">', self.out.read_text())
        return [((float(lon) - 41) / METER, float(lat) / METER) for lat, lon in found]

    def test_loop_stays_closed_and_near_the_recorded_points(self):
        recorded = rounded_square()
        result = self.run_smooth(gpx(recorded))
        self.assertEqual(result.returncode, 0, result.stderr)
        road = self.written()
        self.assertLess(math.dist(road[0], road[-1]), .1)
        self.assertLess(max(math.dist(a, b) for a, b in zip(road, road[1:])), 3)
        def away(p):
            def gap(a, b):
                dx, dy = b[0] - a[0], b[1] - a[1]
                t = min(max(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1), 0), 1)
                return math.dist(p, (a[0] + dx * t, a[1] + dy * t))
            return min(map(gap, road, road[1:]))
        self.assertLess(max(map(away, recorded)), 2.0)
        self.assertIn('Speed Traps', result.stdout)

    def test_open_route_keeps_its_ends(self):
        recorded = [(30 * i, 40 * math.sin(i / 3)) for i in range(30)]
        result = self.run_smooth(gpx(recorded))
        self.assertEqual(result.returncode, 0, result.stderr)
        road = self.written()
        self.assertLess(math.dist(road[0], recorded[0]), .1)
        self.assertLess(math.dist(road[-1], recorded[-1]), .1)

    def test_a_ride_with_gps_route_is_read(self):
        data = {'name': 'x', 'track_points': [{'x': 41 + x * METER, 'y': y * METER, 'e': 100} for x, y in rounded_square()]}
        result = self.run_smooth(json.dumps(data), name='route.json')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertGreater(len(self.written()), 500)

    def assert_refused(self, result, words):
        self.assertEqual(result.returncode, 1, result.stdout)
        self.assertIn(words, result.stderr)
        self.assertNotIn('Traceback', result.stderr)
        self.assertFalse(self.out.exists())

    def test_a_file_without_elevation_is_refused(self):
        self.assert_refused(self.run_smooth(gpx(rounded_square(), ele=False)), 'elevation')

    def test_an_impossible_elevation_is_refused(self):
        text = gpx(rounded_square()).replace('<ele>100</ele>', '<ele>1e308</ele>', 1)
        self.assert_refused(self.run_smooth(text), 'point')

    def test_hostile_json_is_refused(self):
        good = {'x': 41, 'y': 0, 'e': 1}
        for bad in ({'x': 'a', 'y': 0, 'e': 1}, {'x': 41, 'y': 91, 'e': 1}, {'x': 41, 'y': 0, 'e': float('nan')},
                    {'x': 41, 'y': 0}, {'x': True, 'y': 0, 'e': 1}, 7):
            with self.subTest(bad=bad):
                self.assert_refused(self.run_smooth(json.dumps({'track_points': [good, bad]}), name='route.json'), 'point')
        self.assert_refused(self.run_smooth('[' * 100_000, name='deep.json'), 'damaged')
        self.assert_refused(self.run_smooth('{"name": "x"}', name='empty.json'), 'track')

    def test_an_overlong_route_is_refused(self):
        self.assert_refused(self.run_smooth(gpx([(i * 1000, 0) for i in range(25)])), '20 km')

    def test_output_inside_a_repository_or_over_a_file_is_refused(self):
        (self.dir / 'repo/.git').mkdir(parents=True)
        (self.dir / 'repo/assets').mkdir()
        self.assert_refused(self.run_smooth(gpx(rounded_square()), out='repo/assets/smooth.gpx'), 'repository')
        (self.dir / 'kept.gpx').write_text('keep')
        result = self.run_smooth(gpx(rounded_square()), out='kept.gpx')
        self.assertEqual(result.returncode, 1)
        self.assertEqual(self.out.read_text(), 'keep')


if __name__ == '__main__':
    unittest.main()
