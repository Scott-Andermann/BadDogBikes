import math, random, tempfile, time, unittest
from pathlib import Path

import route_geometry as rg

LAT, LON = 47.3, 8.5

def to_degrees(x, y):
    """Meters east and north of LAT, LON, on the WGS84 ellipsoid."""
    a, e2 = 6378137.0, .00669437999014
    k = 1 - e2 * math.sin(math.radians(LAT)) ** 2
    lat = LAT + math.degrees(y * k ** 1.5 / (a * (1 - e2)))
    n = a / math.sqrt(1 - e2 * math.sin(math.radians(lat)) ** 2)
    return lat, LON + math.degrees(x / (n * math.cos(math.radians(lat))))

def gpx(*stretches, kind='trk'):
    """GPX text from lists of (x, y, z) in meters; z None leaves the elevation out."""
    tag = 'trkpt' if kind == 'trk' else 'rtept'
    def point(x, y, z):
        lat, lon = to_degrees(x, y)
        return f'<{tag} lat="{lat:.7f}" lon="{lon:.7f}">' + ('' if z is None else f'<ele>{z:.2f}</ele>') + f'</{tag}>'
    body = [''.join(point(*p) for p in s) for s in stretches]
    inner = ''.join(f'<trkseg>{b}</trkseg>' for b in body) if kind == 'trk' else ''.join(body)
    return f'<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><{kind}>{inner}</{kind}></gpx>'

def road(length, step=5.0, bend=.9, hill=30.0):
    """A winding road over 1.5 km hills: 1 m steps of truth, thinned to one point per `step`."""
    x = y = 0.0
    out = []
    for s in range(int(length) + 1):
        if s % step == 0: out.append((x, y, 400 + hill * (1 - math.cos(2 * math.pi * s / 1500))))
        h = bend * math.sin(s / 150)
        x, y = x + math.cos(h), y + math.sin(h)
    return out

def straight(length, z=lambda s: 100.0, step=5):
    return [(float(s), 0.0, z(s)) for s in range(0, int(length) + 1, step)]

def shifted(line, true):
    """The line moved back onto the true road's coordinates, start on start."""
    low = min(p[2] for p in true)
    return [(x + true[0][0], y + true[0][1], z + low) for x, y, z in line.points]

def nearest(p, path):
    """The closest point to p on a path, seen from above, and how far away it is."""
    best = (math.inf, None)
    for a, b in zip(path, path[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        q = tuple(i + (j - i) * t for i, j in zip(a, b))
        best = min(best, (math.dist(p[:2], q[:2]), q))
    return best

def steepest(line):
    return max(abs(b[2] - a[2]) / math.dist(a[:2], b[:2]) for a, b in zip(line.points, line.points[1:]))

class RouteGeometry(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def read(self, text, name='ride.gpx'):
        path = self.folder / name
        path.write_bytes(text if isinstance(text, bytes) else text.encode())
        return rg.read_gpx(path)

    def line(self, *stretches, kind='trk', **trim):
        return rg.clean_line(self.read(gpx(*stretches, kind=kind)), **trim)

    def test_lanes_side_by_side_are_one_road_only_when_the_road_is_wide_enough_to_cover_both(self):
        # Out, round a bend, and back 8 m to the side.
        bend = [(300 + 4 * math.sin(a), 4 - 4 * math.cos(a), 100.0) for a in (.5, 1.1, 1.6, 2.1, 2.6)]
        lanes = straight(300) + bend + [(x, 8.0, z) for x, _, z in reversed(straight(300)) if x >= 60]
        self.assertIn(False, self.line(lanes).drawn)
        narrow = self.line(lanes, width=3.2)
        self.assertTrue(all(narrow.drawn))
        self.assertClose(narrow, lanes, 3)

    def assertClose(self, line, true, meters=5):
        self.assertLess(max(nearest(p, true)[0] for p in shifted(line, true)), meters)

    def assertNoTurnsBack(self, line):
        for a, b, c in zip(line.points, line.points[1:], line.points[2:]):
            self.assertGreater((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]), 0)

    # ---------------------------------------------------------------- a clean line
    def test_noisy_ride_matches_the_real_road(self):
        rng, true = random.Random(4), [(y, x, z) for x, y, z in road(3000)]  # mostly north, where a round Earth is 9 m off
        noisy = [tuple(c + rng.uniform(-2, 2) for c in p) for p in true]
        line = self.line(noisy)
        length = sum(math.dist(a, b) for a, b in zip(true, true[1:]))
        self.assertAlmostEqual(line.length, length, delta=.02 * length)
        self.assertAlmostEqual(line.climb, 120, delta=18)
        self.assertClose(line, true)
        self.assertLess(math.dist(line.points[-1][:2], true[-1][:2]), 5)
        self.assertEqual(line.points[0][:2], (0, 0))
        self.assertEqual(min(p[2] for p in line.points), 0)
        self.assertEqual(line.stations[0], 0)
        for a, b, s, t in zip(line.points, line.points[1:], line.stations, line.stations[1:]):
            self.assertAlmostEqual(t - s, math.dist(a, b), places=6)
            self.assertAlmostEqual(t - s, 2, delta=.3)
        self.assertTrue(all(line.drawn))
        self.assertEqual(line.warnings, [])

    def test_one_stray_point_is_ignored(self):
        true = road(1500)
        ride = list(true)
        ride[150] = (ride[150][0], ride[150][1] + 500, ride[150][2])
        line = self.line(ride)
        self.assertClose(line, true)
        self.assertEqual(line.warnings, [])

    def test_one_height_dropout_is_ignored(self):
        ride = straight(1000, lambda s: 400.0)
        ride[100] = (*ride[100][:2], 0.0)
        line = self.line(ride)
        self.assertLess(line.climb, .1)
        self.assertEqual(line.warnings, [])

    def test_too_steep_data_is_limited_and_reported(self):
        ramp = straight(1000, lambda s: 100 + .6 * min(max(s - 500, 0), 100))
        line = self.line(ramp)
        self.assertLessEqual(steepest(line), .25)
        self.assertAlmostEqual(line.climb, 60, delta=1)  # the road still reaches the top
        self.assertEqual(len(line.warnings), 1)
        self.assertIn('25%', line.warnings[0])

    def test_slopes_per_step(self):
        line = rg.Line([(0, 0, 0), (16, 0, 12), (21, 0, 12)], [0, 20, 25], [True] * 3, [])
        got = rg.slopes(line)
        self.assertEqual(len(got), 3)
        for slope, want in zip(got, [.6, .6, 0]): self.assertAlmostEqual(slope, want)

    def test_hills_too_steep_for_a_trainer_are_reported(self):
        def problems(*hills, loop=False):  # hills: (meters along the ground, grade)
            points = [(0, 0, 0)]
            for meters, grade in hills:
                for _ in range(meters // 10):
                    x, _y, z = points[-1]
                    points.append((x + 10, 0, z + 10 * grade))
            stations = rg._along(points)
            return [p.split(' ')[0] for p in rg.trainer_problems(rg.Line(points, stations, [True] * len(points), [], loop))]
        self.assertEqual(problems((400, .01), (130, .14), (400, .01)), [])
        self.assertEqual(problems((400, .01), (30, .18), (400, .01)), ['steepest'])
        self.assertEqual(problems((400, .01), (30, -.18), (400, .01)), ['steepest'])
        self.assertEqual(problems((400, .01), (200, .09), (400, .01)), ['stretch'])
        self.assertEqual(problems((400, 0), (140, .12), (20, .07), (140, .12), (400, 0)), ['climb'])
        # Two halves of one hill, on either side of the line.
        hill = (100, .09), (600, 0), (100, .09)
        self.assertEqual(problems(*hill), [])
        self.assertEqual(problems(*hill, loop=True), ['stretch'])

    # ---------------------------------------------------------------- length and trimming
    def test_explicit_track_segments_do_not_build_a_road_across_a_pause(self):
        before = straight(600)
        after = [(x + 700, y, z) for x, y, z in straight(800)]
        line = self.line(before, after)
        self.assertAlmostEqual(line.length, 800, delta=2)
        self.assertIn('dropped 0.60 km', line.warnings[0])

    def test_too_long_names_the_limit_and_a_trim_that_works(self):
        ride = straight(20500, step=20)
        with self.assertRaisesRegex(rg.RouteError, r'20\.50 km.* 20 km.*--from-km 0 --to-km 20'): self.line(ride)
        self.assertAlmostEqual(self.line(ride, to_km=10).length, 10000, delta=20)
        self.assertAlmostEqual(self.line(ride, from_km=0, to_km=20).length, 20000, delta=40)

    def test_trim_keeps_the_part_between_the_marks(self):
        line = self.line(straight(3000, lambda s: 100 + .05 * max(s - 1500, 0)), from_km=1, to_km=2)
        self.assertAlmostEqual(line.length, 1000, delta=5)
        self.assertAlmostEqual(line.climb, 25, delta=2)

    def test_trim_outside_the_route_is_refused(self):
        for trim in (dict(from_km=4), dict(from_km=2, to_km=1), dict(from_km=-1)):
            with self.subTest(trim), self.assertRaises(rg.RouteError): self.line(straight(3000), **trim)

    def test_too_short(self):
        with self.assertRaisesRegex(rg.RouteError, r'0\.5 km'): self.line(straight(300))

    def test_a_huge_file_fails_fast(self):
        stretches = self.read(gpx(straight(2_000_000, step=20)))
        began = time.perf_counter()
        with self.assertRaisesRegex(rg.RouteError, '20 km'): rg.clean_line(stretches)
        self.assertLess(time.perf_counter() - began, 3)

    def test_20_km_out_and_back_is_quick(self):
        out = road(9900)
        stretches = self.read(gpx(out + [(x, y + 4, z) for x, y, z in out[::-1]]))
        began = time.perf_counter()
        line = rg.clean_line(stretches)
        self.assertLess(time.perf_counter() - began, 30)
        self.assertAlmostEqual(line.drawn.count(False) / len(line.drawn), .5, delta=.02)

    # ---------------------------------------------------------------- bad files
    def test_files_that_are_not_safe_gpx(self):
        good = gpx(straight(1000))
        doctype = '<!DOCTYPE gpx [<!ENTITY a "b">]>' + good
        for name, text, words in (
            ('ride.fit', b'\x0e\x10', 'GPX'), ('ride.tcx', '<TrainingCenterDatabase/>', 'GPX'),
            ('page.gpx', '<html></html>', 'GPX'), ('cut.gpx', good[:-20], 'GPX'), ('empty.gpx', '<gpx></gpx>', 'no track'),
            ('entity.gpx', doctype, 'DOCTYPE'),
            ('utf16.gpx', ('<?xml version="1.0" encoding="utf-16"?>' + doctype).encode('utf-16'), 'DOCTYPE'),
            ('nowhere.gpx', good.replace('lat="47', 'lat="947', 1), 'position'),
        ):
            with self.subTest(name), self.assertRaisesRegex(rg.RouteError, words): self.read(text, name)
        with self.assertRaises(rg.RouteError): rg.read_gpx(self.folder / 'missing.gpx')

    def test_over_50_mb_is_refused(self):
        path = self.folder / 'big.gpx'
        with path.open('wb') as f: f.truncate(50_000_001)
        with self.assertRaisesRegex(rg.RouteError, '50 MB'): rg.read_gpx(path)

    # ---------------------------------------------------------------- missing heights
    def without_heights(self, share):
        ride = straight(2000, lambda s: 100 + .05 * s)
        gone = range(100, 100 + round(len(ride) * share))
        return [(x, y, None if i in gone else z) for i, (x, y, z) in enumerate(ride)]

    def test_missing_heights(self):
        for share in (1, .08):
            with self.subTest(share), self.assertRaisesRegex(rg.RouteError, 'elevation'): self.line(self.without_heights(share))
        line = self.line(self.without_heights(.02))
        for s in rg.slopes(line): self.assertAlmostEqual(s, .05, delta=.002)

    # ---------------------------------------------------------------- holes
    def test_hole_in_a_recording_keeps_the_longest_stretch(self):
        ride = [p for p in straight(2000) if not 600 < p[0] < 1000]
        line = self.line(ride)
        self.assertAlmostEqual(line.length, 1000, delta=5)
        self.assertEqual(len(line.warnings), 1)
        self.assertIn('dropped 0.60 km', line.warnings[0])

    def test_hole_in_a_planned_route_is_fine(self):
        line = self.line([p for p in straight(2000) if not 600 < p[0] < 1000], kind='rte')
        self.assertAlmostEqual(line.length, 2000, delta=5)
        self.assertEqual(line.warnings, [])

    def test_a_pause_does_not_split_the_ride(self):
        ride = straight(2000)
        line = self.line(ride[:200], ride[210:])
        self.assertAlmostEqual(line.length, 2000, delta=5)
        self.assertEqual(line.warnings, [])

    # ---------------------------------------------------------------- loops
    def ring(self, start, stop):
        """Part of a 600 m circle, climbing 6 m of height drift per lap."""
        r = 600 / math.tau
        return [(r * math.sin(a / r), r - r * math.cos(a / r), 100 + a / 100) for a in range(start, stop, 5)]

    def test_a_route_that_ends_near_its_start_is_joined_into_a_smooth_lap(self):
        for name, stop in (('stops 25 m short', 576), ('rides 30 m past the line', 631)):
            with self.subTest(name):
                line = self.line(self.ring(0, stop))
                self.assertTrue(line.loop)
                self.assertLess(math.dist(line.points[0], line.points[-1]), 1e-6)
                self.assertAlmostEqual(line.length, 600, delta=12)
                self.assertNoTurnsBack(line)
                # The next lap leaves the line the way this one arrives, with no corner or step in the road.
                (ax, ay, _), (bx, by, _), (cx, cy, _) = line.points[-2], line.points[0], line.points[1]
                turn = math.atan2(cy - by, cx - bx) - math.atan2(by - ay, bx - ax)
                self.assertLess(abs(math.remainder(turn, math.tau)), .1)
                self.assertLess(steepest(line), .03)

    def test_a_route_that_ends_well_away_from_its_start_is_ridden_once(self):
        line = self.line(self.ring(0, 540))
        self.assertFalse(line.loop)
        self.assertGreater(math.dist(line.points[0], line.points[-1]), 40)

    # ---------------------------------------------------------------- roads ridden twice
    def test_out_and_back_shares_one_road(self):
        out = road(1200)
        back = []
        for a, b in zip(out[::-1], out[-2::-1]):
            d = math.dist(a[:2], b[:2])
            back.append((a[0] + (b[1] - a[1]) / d * 5, a[1] - (b[0] - a[0]) / d * 5, a[2] + 2))
        line = self.line(out + back)
        turn = line.length / 2
        outward = [p for p, s in zip(line.points, line.stations) if s < turn]
        checked = 0
        for p, s, drawn in zip(line.points, line.stations, line.drawn):
            if s < turn: self.assertTrue(drawn)
            elif s > turn + 80:
                self.assertFalse(drawn)
                d, q = nearest(p, outward)
                self.assertLess(max(d, abs(p[2] - q[2])), .1)
                checked += 1
        self.assertGreater(checked, 500)
        self.assertLessEqual(steepest(line), .25)
        self.assertLess(max(math.dist(a, b) for a, b in zip(line.points, line.points[1:])), 3)

    def test_laps_share_the_first_lap(self):
        def lap(r, dz): return [(r * math.sin(a / 60), r - r * math.cos(a / 60), 100 + dz + 8 * math.sin(a / 60)) for a in range(377)]
        line = self.line(lap(150, 0) + lap(154, 1.5) + lap(147, -1.5))
        first = line.points[:line.drawn.index(False) + 1]
        self.assertAlmostEqual(line.drawn.count(True) / len(line.drawn), 1 / 3, delta=.06)
        for p, d in zip(line.points, line.drawn):
            if not d:
                gap, q = nearest(p, first)
                self.assertLess(max(gap, abs(p[2] - q[2])), .1)
        self.assertNoTurnsBack(line)

    def crossing(self, height):
        """Straight east, a wide loop, then north over the first road at x = 300, `height` above it."""
        ride = straight(600)
        ride += [(600 + 300 * math.sin(a / 60), -300 + 300 * math.cos(a / 60), 100 + height * a / 283) for a in range(1, 283)]
        ride += [(300.0, y, 100.0 + height) for y in range(-300, 301, 5)]
        line = self.line(ride)
        k = min((i for i, s in enumerate(line.stations) if s > 1200), key=lambda i: abs(line.points[i][1]))
        self.assertAlmostEqual(line.points[k][0], 300, delta=1)
        self.assertTrue(all(line.drawn))
        under = nearest(line.points[k], [p for p, s in zip(line.points, line.stations) if s < 580])[1]
        return line, line.points[k][2] - under[2]

    def test_level_crossing_meets_and_bridge_stays_apart(self):
        line, gap = self.crossing(2)
        self.assertLess(abs(gap), .3)
        self.assertLessEqual(steepest(line), .25)
        self.assertAlmostEqual(self.crossing(8)[1], 8, delta=.3)

if __name__ == '__main__': unittest.main()
