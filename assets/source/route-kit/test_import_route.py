import importlib.util
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[3]


class ImportRoute(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.runtime = self.root / 'assets/runtime'
        self.source = self.root / 'assets/source'
        self.registry = self.runtime / 'routes.json'
        self.generated = self.root / 'src/race/routes.generated.ts'
        self.cli = self.root / 'scripts/import-route.py'
        self.cli.parent.mkdir()
        self.runtime.mkdir(parents=True)
        self.generated.parent.mkdir(parents=True)
        shutil.copytree(ROOT / 'assets/source/route-kit', self.source / 'route-kit',
                        ignore=shutil.ignore_patterns('__pycache__', 'test_*'))
        if (ROOT / 'scripts/import-route.py').exists():
            shutil.copyfile(ROOT / 'scripts/import-route.py', self.cli)
        self.gpx = self.root / 'private.gpx'
        self.blender = self.root / 'blender'
        self.calls = self.root / 'blender.calls'
        self.blender.write_text(f'#!{sys.executable}\n' + """
import os
from pathlib import Path
import sys
source, runtime = map(Path, sys.argv[-2:])
with open(os.environ['BLENDER_CALLS'], 'a') as calls:
    calls.write('build\\n')
for name in ('track.fbx', 'sky.fbx'):
    (runtime / name).write_text('mesh')
for name in ('meta.json', 'preview.png', 'profile.png'):
    (source / name).write_text('preview')
raise SystemExit(int(os.environ['BLENDER_EXIT']))
""")
        self.blender.chmod(0o755)

    def write_route(self, length=1000, rise=30):
        # Sparse planned route on the equator, with longitude proportional to meters.
        self.gpx.write_text(f'<gpx><rte><rtept lat="0" lon="41"><ele>320</ele></rtept>'
                            f'<rtept lat="0" lon="{41 + length / 111319.49}"><ele>{320 + rise}</ele></rtept>'
                            '</rte></gpx>')

    def run_import(self, *args, name='Hill "East"', blender_exit=0):
        return subprocess.run(
            [sys.executable, str(self.cli), str(self.gpx), '--name', name, *args],
            cwd=self.root, text=True, capture_output=True,
            env={**os.environ, 'BLENDER': str(self.blender), 'BLENDER_CALLS': str(self.calls),
                 'BLENDER_EXIT': str(blender_exit)},
        )

    def scenery(self, theme, **more):
        path = self.root / 'assets/scenery/route-hill-east.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({'theme': theme, 'landmarks': [], **more}))
        return path

    def built_route(self):
        return json.loads((self.source / 'route-hill-east/v1/route.json').read_text())

    def assert_look(self, look, farther=None):
        route = self.source / 'route-hill-east/v1/route.json'
        line = self.runtime / 'route-hill-east/v1/racing-line.json'
        for path in (route, line):
            self.assertEqual(json.loads(path.read_text())['theme'], look)
        entry, = json.loads(self.registry.read_text())
        self.assertEqual(entry['theme'], look)
        self.assertEqual(self.built_route().get('farther'), farther)

    def test_the_settings_theme_picks_the_look_the_model_takes(self):
        self.write_route()
        self.assertEqual(self.run_import().returncode, 0)
        self.assert_look('blue-hour')
        for theme, look in (('race-night', 'race-night'), ('woods', 'blue-hour')):
            self.scenery(theme)
            result = self.run_import('--replace')
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assert_look(look)

    def test_settings_that_cannot_be_used_stop_the_import_and_the_check(self):
        self.write_route()
        self.assertEqual(self.run_import().returncode, 0)
        built = (self.registry.read_bytes(), (self.source / 'route-hill-east/v1/route.json').read_bytes())
        settings = self.scenery('woods')
        broken = ('{"theme": "wods"}', '{"theme": "blue-hour"}', '{"theme": ["woods"]}', '{"theme": "woods",}',
                  '{"landmarks": []}', '["woods"]', '')
        for text in broken:
            settings.write_text(text)
            for option in ('--check', '--replace'):
                result = self.run_import(option)
                self.assertEqual(result.returncode, 1, f'{option} took {text!r}')
                self.assertIn('assets/scenery/route-hill-east.json', result.stderr, text)
                self.assertNotIn('Traceback', result.stderr)
        self.assertEqual(self.calls.read_text(), 'build\n')
        self.assertEqual(built, (self.registry.read_bytes(), (self.source / 'route-hill-east/v1/route.json').read_bytes()))
        self.assertEqual(list(self.root.glob('.route-import-*')), [])

    def test_the_side_the_sea_is_on_reaches_the_model(self):
        self.write_route()
        for side in ('left', 'right'):
            self.scenery('low-tide', sea=side)
            result = self.run_import('--replace')
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assert_look('low-tide')
            self.assertEqual(self.built_route()['sea'], side)

    def test_a_missing_misspelled_or_misplaced_sea_stops_the_import_and_the_check(self):
        self.write_route()
        for theme, more in (('low-tide', {}), ('low-tide', {'sea': 'lft'}), ('low-tide', {'sea': None}),
                            ('low-tide', {'sea': ['left']}), ('woods', {'sea': 'left'}), ('drive-in', {'sea': None})):
            self.scenery(theme, **more)
            for option in ((), ('--check',)):
                result = self.run_import(*option)
                self.assertEqual(result.returncode, 1, f'{theme} took {more}')
                self.assertIn('assets/scenery/route-hill-east.json', result.stderr)
                self.assertIn('sea', result.stderr)
                self.assertNotIn('Traceback', result.stderr)
        self.assertFalse(self.calls.exists())
        self.assertFalse(self.registry.exists())

    def test_a_travel_scale_reaches_the_app_and_lengthens_the_painted_braking_zone(self):
        # A hairpin, so the route has a Speed Trap.
        out = [(x, 0) for x in range(0, 401, 10)]
        turn = [(400 + 11 * math.sin(math.radians(a)), 11 - 11 * math.cos(math.radians(a))) for a in range(15, 180, 15)]
        back = [(x, 22) for x in range(400, 99, -10)]  # stops short, so it is no loop
        points = ''.join(f'<trkpt lat="{y / 110574.28}" lon="{41 + x / 111319.49}"><ele>320</ele></trkpt>' for x, y in out + turn + back)
        self.gpx.write_text(f'<gpx><trk><trkseg>{points}</trkseg></trk></gpx>')
        layout = self.runtime / 'route-hill-east/v1/layout.json'
        zones = []
        for scale in (None, 2):
            self.scenery('race-night', **({} if scale is None else {'travelScale': scale}))
            result = self.run_import('--replace')
            self.assertEqual(result.returncode, 0, result.stderr)
            built = json.loads(layout.read_text())
            self.assertEqual(built.get('travelScale'), scale)
            trap, = built['traps']
            zones.append(trap['cornerMeters'] - trap['brakeMeters'])
        self.assertAlmostEqual(zones[1], 2 * zones[0], delta=.3)

    def test_an_unusable_travel_scale_stops_the_import_and_the_check(self):
        self.write_route()
        for bad in (0, -2, 0.5, 5, '2', True, None, float('nan'), float('inf')):
            self.scenery('race-night', travelScale=bad)
            for option in ((), ('--check',)):
                result = self.run_import(*option)
                self.assertEqual(result.returncode, 1, f'took {bad!r}')
                self.assertIn('travelScale', result.stderr)
                self.assertNotIn('Traceback', result.stderr)
        self.assertFalse(self.registry.exists())

    def test_replace_keeps_scenery_settings_and_remove_deletes_them(self):
        self.write_route()
        self.assertEqual(self.run_import().returncode, 0)
        settings = self.scenery('race-night')
        before = settings.read_text()
        self.assertEqual(self.run_import('--replace').returncode, 0)
        self.assertEqual(settings.read_text(), before)
        removed = subprocess.run([sys.executable, str(self.cli), '--remove', 'route-hill-east'],
                                 cwd=self.root, text=True, capture_output=True)
        self.assertEqual(removed.returncode, 0, removed.stderr)
        self.assertFalse(settings.exists())

    def test_oversize_is_rejected_before_building(self):
        self.write_route(20800)
        result = self.run_import()
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn('20 km', result.stderr)
        self.assertIn('--from-km', result.stderr)
        self.assertFalse(self.calls.exists())

    def test_nonfinite_trim_is_rejected_before_building(self):
        self.write_route()
        result = self.run_import('--to-km', 'nan')
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn('--to-km must be a finite number', result.stderr)
        self.assertFalse(self.calls.exists())

    def test_width_reaches_the_mesh_and_unity(self):
        self.write_route()
        result = self.run_import('--width', '3.2')
        self.assertEqual(result.returncode, 0, result.stderr)
        for path in (self.source / 'route-hill-east/v1/route.json', self.runtime / 'route-hill-east/v1/racing-line.json'):
            self.assertEqual(json.loads(path.read_text())['widthMeters'], 3.2)

    def test_unbuildable_width_is_rejected_before_building(self):
        self.write_route()
        for width in ('0.5', '40', 'nan'):
            result = self.run_import('--width', width)
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn('--width has to be between 3 and 12', result.stderr)
        self.assertFalse(self.calls.exists())

    def test_check_reports_route_without_creating_outputs(self):
        self.write_route()
        result = self.run_import('--check')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('1.00 km', result.stdout)
        self.assertIn('climb', result.stdout)
        self.assertNotIn('Warning', result.stdout)
        self.assertFalse(self.calls.exists())
        self.assertFalse(self.registry.exists())
        self.assertFalse(self.generated.exists())
        self.assertEqual(list(self.source.glob('route-*/v1')), [])
        self.assertFalse((self.source / 'route-kit/__pycache__').exists())

    def test_check_warns_about_a_climb_a_trainer_cannot_hold(self):
        self.write_route(rise=120)
        result = self.run_import('--check')
        self.assertEqual(result.returncode, 0, result.stderr)  # a real ride may keep its hills
        self.assertIn('too steep for a trainer: climb averages 12.0% over 300 m', result.stdout)

    def test_replacement_failure_retains_the_previous_build_and_registry(self):
        self.write_route()
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        original_files = (self.registry.read_bytes(), self.generated.read_bytes())
        route = self.runtime / 'route-hill-east/v1'
        original_layout = (route / 'layout.json').read_bytes()
        self.write_route(1400)
        result = self.run_import('--replace', blender_exit=2)
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn('Blender', result.stderr)
        self.assertEqual(original_files, (self.registry.read_bytes(), self.generated.read_bytes()))
        self.assertEqual((route / 'layout.json').read_bytes(), original_layout)
        self.assertEqual(list(self.runtime.glob('route-*')), [route.parent])

    def test_registered_layout_matches_the_exported_open_line_and_escapes_name(self):
        self.write_route()
        name = 'Hill "East"'
        result = self.run_import(name=name)
        self.assertEqual(result.returncode, 0, result.stderr)
        entry, = json.loads(self.registry.read_text())
        route = self.runtime / entry['folder']
        self.assertEqual(entry['id'], 'route-hill-east')
        self.assertEqual(entry['name'], name)
        layout = json.loads((route / 'layout.json').read_text())
        line = json.loads((route / 'racing-line.json').read_text())
        self.assertEqual(layout['name'], name)
        self.assertAlmostEqual(layout['lengthMeters'], line['lengthMeters'])
        self.assertEqual(line['points'][0][:2], [0, 0])
        self.assertFalse(line['closed'])
        self.assertEqual(line['shortcuts'], [])
        self.assertIn(f"../../assets/runtime/{entry['folder']}/layout.json", self.generated.read_text())
        self.assertIn(f"../../assets/runtime/{entry['folder']}/racing-line.json", self.generated.read_text())
        self.assertEqual(self.run_import().returncode, 1)
        self.assertEqual(self.calls.read_text(), 'build\n')


class BuiltRoutes(unittest.TestCase):
    def test_every_model_was_built_with_the_look_its_settings_ask_for(self):
        """Changing a Route's theme or sea without importing it again would put railings and boats on dry land."""
        spec = importlib.util.spec_from_file_location('import_route', ROOT / 'scripts/import-route.py')
        importer = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(importer)
        for entry in importer.read_catalog():
            with self.subTest(entry['id']):
                built = json.loads((ROOT / 'assets/source' / entry['folder'] / 'route.json').read_text(encoding='utf-8'))
                look = {key: built[key] for key in ('theme', 'sea', 'farther') if key in built}
                if built.get('inTown'):  # how older builds say it
                    look['farther'] = 'buildings'
                self.assertEqual(look, importer.look_for(entry['id']))
                layout = json.loads((ROOT / 'assets/runtime' / entry['folder'] / 'layout.json').read_text(encoding='utf-8'))
                self.assertEqual(layout.get('travelScale', 1), importer.travel_scale(entry['id']))


if __name__ == '__main__':
    unittest.main()
