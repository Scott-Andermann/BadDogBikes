import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

KIT = Path(__file__).resolve().parent
sys.path.insert(0, str(KIT))
from make_demo_route import make_gpx
from route_geometry import clean_line, read_gpx, trainer_problems
from speed_traps import find_traps, place_line

EXPECTED = {  # width, km, climb in m, Speed Traps, loop
    'route-barricade': (4.5, 4.51, 104, 0, True),
    'route-tailspin': (12, 3.77, 59, 4, True),
    'route-rattlesnake': (10, 9.16, 219, 5, False),
    'route-dog-bone': (10, 3.24, 14, 7, True),
    'route-lighthouse-road': (10, 19.99, 400, 0, False),
    'route-caldera': (9, 6.53, 298, 4, False),
    'route-overdrive': (12, 1.61, 0, 1, True),
}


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
                    self.assertEqual(trainer_problems(line), [])

    def test_hairpin_hill_suits_a_trainer(self):
        with tempfile.TemporaryDirectory() as work:
            path = Path(work) / 'hairpin-hill.gpx'
            make_gpx(path)
            line = place_line(clean_line(read_gpx(path)))
            self.assertEqual(len(find_traps(line)), 3)
            self.assertEqual(trainer_problems(line), [])


if __name__ == '__main__':
    unittest.main()
