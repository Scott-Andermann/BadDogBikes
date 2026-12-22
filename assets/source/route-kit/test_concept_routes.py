import math
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

KIT = Path(__file__).resolve().parent
sys.path.insert(0, str(KIT))
from make_demo_route import make_gpx
from route_geometry import clean_line, read_gpx, slopes
from speed_traps import find_traps, place_line

EXPECTED = {  # width, km, climb in m, Speed Traps, loop
    'route-barricade': (4.5, 4.51, 104, 0, True),
    'route-tailspin': (12, 3.78, 59, 2, True),
    'route-rattlesnake': (10, 9.16, 219, 5, False),
    'route-dog-bone': (10, 3.15, 9, 6, True),
    'route-lighthouse-road': (10, 19.99, 400, 0, False),
    'route-caldera': (9, 6.53, 298, 4, False),
}

STEP = 10  # meters between grades


def climbing(line):
    """The steepest grade either way, meters of the longest stretch over 8%, and the steepest 300 m on average."""
    grades = [slope / math.sqrt(1 - slope ** 2) for slope in slopes(line, STEP)]
    road = grades * 2 if line.loop else grades  # a climb may run over the line
    longest = stretch = 0
    for grade in road:
        stretch = stretch + STEP if grade > .08 else 0
        longest = max(longest, stretch)
    window = 300 // STEP
    return max(map(abs, grades)), longest, max(sum(road[i:i + window]) / window for i in range(len(road) - window + 1))


class ConceptRoutes(unittest.TestCase):
    def test_every_track_still_imports_as_approved(self):
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work) / 'gpx'
            subprocess.run([sys.executable, str(KIT / 'make_concept_routes.py'), str(folder)], check=True)
            for name, (width, km, climb, traps, loop) in EXPECTED.items():
                with self.subTest(name):
                    line = place_line(clean_line(read_gpx(folder / f'{name}.gpx'), width=width))
                    self.assertAlmostEqual(line.length / 1000, km, delta=.01)
                    self.assertAlmostEqual(line.climb, climb, delta=1)
                    self.assertEqual((len(find_traps(line)), line.loop, line.warnings), (traps, loop, []))
                    self.assert_rideable(line)

    def test_hairpin_hill_suits_a_trainer(self):
        with tempfile.TemporaryDirectory() as work:
            path = Path(work) / 'hairpin-hill.gpx'
            make_gpx(path)
            line = place_line(clean_line(read_gpx(path)))
            self.assertEqual(len(find_traps(line)), 3)
            self.assert_rideable(line)

    def assert_rideable(self, line):
        """What a trainer can hold: 15% on a short hill of about 150 m, and 8% on a steady climb."""
        steepest, longest, steady = climbing(line)
        self.assertLessEqual(steepest, .15)
        self.assertLessEqual(longest, 150)
        self.assertLessEqual(steady, .08)


if __name__ == '__main__':
    unittest.main()
