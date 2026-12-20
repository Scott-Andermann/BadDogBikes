import math, random, unittest

import route_geometry as rg
import speed_traps as st
import test_route_geometry as helpers

def build(*parts, slope=0.0):
    """A line from ('s', length) straights and ('a', radius, degrees) arcs (negative degrees turn right), a point every 2 m."""
    x = y = h = 0.0
    pts = [(x, y, 0.0)]
    for part in parts:
        if part[0] == 's': n, turn, r = round(part[1] / 2), 0.0, None
        else: r, deg = part[1], part[2]; n, turn = max(1, round(abs(math.radians(deg)) * r / 2)), math.radians(deg) / max(1, round(abs(math.radians(deg)) * r / 2))
        for _ in range(n):
            h += turn / 2
            x, y = x + 2 * math.cos(h), y + 2 * math.sin(h)
            h += turn / 2
            pts.append((x, y, 0.0))
    pts = [(x, y, slope * s) for (x, y, _), s in zip(pts, rg._along(pts))]
    return rg.Line(pts, rg._along(pts), [True] * len(pts), [])

def zone(target, approach=45):
    v = approach / 3.6
    return (v * v - (target / 3.6) ** 2) / 2 + 1.5 * v

class SpeedTraps(unittest.TestCase):
    def test_a_90_degree_corner_gets_its_trap(self):
        [t] = st.find_traps(build(('s', 200), ('a', 20, 90), ('s', 200)))
        self.assertEqual((t['id'], t['side']), ('trap-1', 1))
        self.assertTrue(28 <= t['targetKmh'] <= 31)
        self.assertAlmostEqual(t['cornerMeters'], 200, delta=8)
        self.assertAlmostEqual(t['exitMeters'], 231.4, delta=8)
        self.assertAlmostEqual(t['cornerMeters'] - t['brakeMeters'], zone(t['targetKmh']), delta=.05 * zone(t['targetKmh']))

    def test_side_is_where_the_outside_of_the_corner_is(self):
        [t] = st.find_traps(build(('s', 200), ('a', 20, -90), ('s', 100)))
        self.assertEqual(t['side'], -1)

    def test_gentle_or_shallow_corners_get_none(self):
        self.assertEqual(st.find_traps(build(('s', 200), ('a', 100, 90), ('s', 200))), [])
        self.assertEqual(st.find_traps(build(('s', 200), ('a', 20, 30), ('s', 200))), [])

    def test_an_s_bend_is_not_cancelled_by_its_other_half(self):
        for turn in (50, 60, 90):
            with self.subTest(turn=turn):
                [t] = st.find_traps(build(('s', 200), ('a', 20, turn), ('a', 20, -turn), ('s', 200)))
                self.assertAlmostEqual(t['cornerMeters'], 200, delta=8)
                self.assertAlmostEqual(t['exitMeters'], 200 + 2 * math.radians(turn) * 20, delta=8)

    def test_a_turnaround_in_one_step_is_a_trap_at_the_floor_speed(self):
        pts = [(float(x), 0.0, 0.0) for x in range(0, 301, 2)]
        pts += [(298.0 - x, 0.0, 0.0) for x in range(0, 300, 2)]
        [t] = st.find_traps(rg.Line(pts, rg._along(pts), [True] * len(pts), []))
        self.assertEqual(t['targetKmh'], 12)
        self.assertAlmostEqual(t['cornerMeters'], 300, delta=8)

    def test_two_hairpins_close_together_become_one_trap_at_the_lower_speed(self):
        [t] = st.find_traps(build(('s', 200), ('a', 20, 180), ('s', 20), ('a', 10, -180), ('s', 200)))
        self.assertTrue(20 <= t['targetKmh'] <= 22)  # radius 10 is 21 km/h, radius 20 is 29

    def test_a_corner_too_close_to_slow_for_merges_and_a_distant_one_does_not(self):
        def traps(gap): return st.find_traps(build(('s', 200), ('a', 36, 90), ('s', gap), ('a', 5, 180), ('s', 200)))
        [t] = traps(50)   # 30 m or more apart, but 14 km/h takes about 50 m to reach from 39
        self.assertEqual(t['targetKmh'], 14)
        a, b = traps(200)
        self.assertEqual((a['targetKmh'], b['targetKmh']), (39, 14))
        self.assertGreaterEqual(b['brakeMeters'], a['exitMeters'])

    def test_a_climb_gets_no_trap_and_a_descent_a_longer_zone(self):
        up = st.find_traps(build(('s', 300), ('a', 20, 90), ('s', 100), slope=.08))
        self.assertEqual(up, [])
        flat, = st.find_traps(build(('s', 300), ('a', 20, 90), ('s', 100)))
        down, = st.find_traps(build(('s', 300), ('a', 20, 90), ('s', 100), slope=-.08))
        self.assertGreater(down['cornerMeters'] - down['brakeMeters'], 1.4 * (flat['cornerMeters'] - flat['brakeMeters']))

    def test_a_corner_near_the_start_has_its_zone_begin_at_zero(self):
        [t] = st.find_traps(build(('s', 10), ('a', 20, 90), ('s', 100)))
        self.assertEqual(t['brakeMeters'], 0)

    def test_a_loop_gets_one_trap_for_a_corner_across_the_line_and_zones_that_reach_into_the_lap_before(self):
        # A stadium: 200 m straights and 20 m hairpins. Starting 20 m before a hairpin, then halfway round one.
        before = build(('s', 20), ('a', 20, 180), ('s', 200), ('a', 20, 180), ('s', 180))
        before.loop = True
        first, second = st.find_traps(before)
        self.assertAlmostEqual(first['cornerMeters'], 20, delta=8)
        self.assertLess(first['brakeMeters'], -20)
        self.assertAlmostEqual(second['cornerMeters'], 283, delta=8)
        within = build(('a', 20, 90), ('s', 200), ('a', 20, 180), ('s', 200), ('a', 20, 90))
        within.loop = True
        _, across = st.find_traps(within)
        self.assertAlmostEqual(across['cornerMeters'], 494, delta=8)
        self.assertGreater(across['exitMeters'], within.length + 20)
        # The line moves out of that hairpin, and the lap stays the same road.
        moved = st.place_line(within)
        self.assertAlmostEqual(moved.length, within.length, delta=2)
        self.assertEqual(moved.points[0], moved.points[-1])
        self.assertEqual(moved.points[0][:2], (0, 0))
        first, _ = st.find_traps(moved)
        self.assertAlmostEqual(first['cornerMeters'], 15, delta=3)
        self.assertTrue(all(t['exitMeters'] <= moved.length for t in st.find_traps(moved)))
        self.assertIs(st.place_line(before), before)

    def test_noisy_gps_hairpins_get_traps_and_the_straights_between_none(self):
        random.seed(3)
        x = y = h = 0.0
        pts, hairpins = [], []
        for k in range(6):
            for _ in range(100):   # 500 m straight, 5 m steps
                pts.append((x, y)); x, y = x + 5 * math.cos(h), y + 5 * math.sin(h)
            r = random.choice((10, 12, 15))
            for _ in range(round(math.pi * r / 5)):
                pts.append((x, y)); h += 5 / r; x, y = x + 5 * math.cos(h), y + 5 * math.sin(h)
            hairpins.append(pts[len(pts) - round(math.pi * r / 5)])  # where the hairpin begins
            h = round(h / math.pi) * math.pi
        noisy = [(px + random.gauss(0, 1.5), py + random.gauss(0, 1.5), 100.0 + random.gauss(0, .3)) for px, py in pts]
        line = rg.clean_line([[rg.Fix(*helpers.to_degrees(*p[:2]), p[2]) for p in noisy]])
        traps = st.find_traps(line)
        self.assertEqual(len(traps), len(hairpins))
        for t, (hx, hy) in zip(traps, hairpins):   # the cleaned line starts at its own first point, and its stations differ a little from the raw ones
            x0, y0 = pts[0]
            cx, cy, _ = rg._at(line.points, line.stations, t['cornerMeters'])
            self.assertLess(math.hypot(cx - (hx - x0), cy - (hy - y0)), 25, t)
            self.assertLessEqual(t['targetKmh'], 27)

if __name__ == '__main__': unittest.main()
