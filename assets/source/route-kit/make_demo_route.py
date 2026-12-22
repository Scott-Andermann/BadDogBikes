"""Write and import Hairpin Hill, a made-up GPS track."""
import argparse
import math
from pathlib import Path
import random
import subprocess
import sys
from tempfile import TemporaryDirectory
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[3]


def make_gpx(path, name='Hairpin Hill'):
    rng = random.Random(842)
    x, y, z, heading = 0.0, 0.0, 45.0, 0.0
    samples = [(x, y, z)]

    def ride(length, slope, turn=0):
        nonlocal x, y, z, heading
        steps = math.ceil(length / 4)
        step = length / steps
        angle = math.radians(turn) / steps
        for _ in range(steps):
            x += math.cos(heading + angle / 2) * step
            y += math.sin(heading + angle / 2) * step
            z += step * slope
            heading += angle
            samples.append((x, y, z))

    ride(400, .045)
    for length, slope in [(440, .073), (160, .02), (140, .135), (100, .015), (200, .073)]:  # one short, steep hill in a steady climb
        ride(length, slope)
    ride(210, .017, 70)
    for radius, sense, slope in [(30, 1, -.09), (23, -1, -.095), (35, 1, -.10)]:
        ride(540, slope)
        ride(radius * math.pi, slope / 2, 180 * sense)
    ride(430, -.02)
    rows = []
    for x, y, z in samples:
        lon = (x + rng.uniform(-2, 2)) / 111319.49
        lat = (y + rng.uniform(-2, 2)) / 110574.28
        rows.append(f'<trkpt lat="{lat:.8f}" lon="{lon:.8f}"><ele>{z + rng.uniform(-1, 1):.3f}</ele></trkpt>')
    path.write_text(f'<gpx version="1.1" creator="Bad Dog Bikes"><trk><name>{escape(name)}</name>'
                    '<trkseg>\n' + '\n'.join(rows) + '\n</trkseg></trk></gpx>\n', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--gpx', type=Path, help='write a synthetic test file without running the importer')
    parser.add_argument('--name', default='Hairpin Hill')
    parser.add_argument('--replace', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.gpx:
        make_gpx(args.gpx, args.name)
        return 0
    with TemporaryDirectory() as directory:
        path = Path(directory) / 'synthetic.gpx'
        make_gpx(path, args.name)
        cmd = [sys.executable, str(ROOT / 'scripts/import-route.py'), str(path), '--name', args.name]
        if args.replace:
            cmd.append('--replace')
        if args.check:
            cmd.append('--check')
        return subprocess.call(cmd)


if __name__ == '__main__':
    sys.exit(main())
