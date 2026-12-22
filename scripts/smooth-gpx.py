#!/usr/bin/env python3
"""Round off the corners of a sparse GPS route before importing it."""
import argparse
import json
import math
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'assets/source/route-kit'))
from route_geometry import LOOP_GAP, MAX_FILE, MAX_KM, Fix, RouteError, _close, clean_line, read_gpx
from speed_traps import find_traps, place_line

STEP = 2.0          # spacing of the points written
NEAR = 1.0          # recorded points closer than this are one
M_PER_DEG = 111320.0


def number(value, limit):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > limit:
        raise RouteError('This file has a point without a valid position and elevation.')
    return float(value)


def read(path):
    """Recorded points as Fix, from a GPX file or a Ride with GPS route or trip JSON."""
    if path.suffix.lower() != '.json':
        points = [p for stretch in read_gpx(path) for p in stretch]
        if any(p.ele is None for p in points):
            raise RouteError('This file has points without elevation, and the hills need it.')
        return [Fix(number(p.lat, 90), number(p.lon, 180), number(p.ele, 9000)) for p in points]
    try:
        if path.stat().st_size > MAX_FILE:
            raise RouteError(f'This file is over {MAX_FILE // 10**6} MB, which is too big for one route.')
        data = json.loads(path.read_bytes())
    except OSError:
        raise RouteError('This file could not be opened.') from None
    except (ValueError, RecursionError):
        raise RouteError('This file is damaged or is not JSON.') from None
    for key in ('route', 'trip'):
        if isinstance(data, dict) and isinstance(data.get(key), dict):
            data = data[key]
    track = data.get('track_points') if isinstance(data, dict) else None
    if not isinstance(track, list) or not track:
        raise RouteError('This file has no track in it.')
    if not all(isinstance(p, dict) for p in track):
        raise RouteError('This file has a point without a valid position and elevation.')
    return [Fix(number(p.get('y'), 90), number(p.get('x'), 180), number(p.get('e'), 9000)) for p in track]


def mix(a, b, t):
    return tuple(i + (j - i) * t for i, j in zip(a, b))


def curve(points, loop):
    """A centripetal Catmull-Rom curve through every point, in roughly STEP pieces. Height is linear between points."""
    if loop:
        ring = points[:-1]
        controls = ring[-1:] + ring + ring[:2]
    else:
        controls = [mix(points[1], points[0], 2)] + points + [mix(points[-2], points[-1], 2)]
    out = []
    for i in range(len(controls) - 3):
        p = controls[i:i + 4]
        knots = [0.0]
        for a, b in zip(p, p[1:]):
            knots.append(knots[-1] + max(math.dist(a[:2], b[:2]), 1e-6) ** .5)
        steps = max(1, math.ceil(math.dist(p[1][:2], p[2][:2]) / STEP))
        for s in range(steps):
            u = knots[1] + (knots[2] - knots[1]) * s / steps
            a = [mix(p[k], p[k + 1], (u - knots[k]) / (knots[k + 1] - knots[k])) for k in range(3)]
            b = [mix(a[k], a[k + 1], (u - knots[k]) / (knots[k + 2] - knots[k])) for k in range(2)]
            x, y, _ = mix(b[0], b[1], (u - knots[1]) / (knots[2] - knots[1]))
            out.append((x, y, p[1][2] + (p[2][2] - p[1][2]) * s / steps))
    return out + [points[0] if loop else points[-1]]


def even(points):
    """The same line with its points evenly spaced."""
    along = [0.0]
    for a, b in zip(points, points[1:]):
        along.append(along[-1] + math.dist(a[:2], b[:2]))
    count, j, out = max(2, round(along[-1] / STEP)), 0, []
    for i in range(count):
        at = along[-1] * i / count
        while along[j + 1] < at:
            j += 1
        out.append(mix(points[j], points[j + 1], (at - along[j]) / ((along[j + 1] - along[j]) or 1)))
    return out + points[-1:]


def average(points, loop, sigma):
    """A Gaussian along the line. An open route's ends stay where they are."""
    if not sigma:
        return points
    ring = points[:-1] if loop else points
    n, reach = len(ring), math.ceil(3 * sigma / STEP)
    out = []
    for i in range(n):
        half = reach if loop else min(reach, i, n - 1 - i)
        weights = [math.exp(-.5 * (k * STEP / sigma) ** 2) for k in range(-half, half + 1)]
        total = sum(weights)
        out.append(tuple(sum(w * ring[(i + k - half) % n][axis] for k, w in enumerate(weights)) / total for axis in range(3)))
    return out + out[:1] if loop else out


def away(point, line):
    """How far `point` is from the line, on the flat."""
    best = math.inf
    for a, b in zip(line, line[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)
        t = min(max(t, 0), 1)
        best = min(best, math.hypot(point[0] - a[0] - dx * t, point[1] - a[1] - dy * t))
    return best


def smooth(fixes, sigma):
    """The smoothed fixes, and how far the road ends up from the farthest recorded point."""
    lat0, lon0 = fixes[0].lat, fixes[0].lon
    east = M_PER_DEG * max(math.cos(math.radians(lat0)), .01)
    points = []
    for f in fixes:
        p = ((f.lon - lon0) * east, (f.lat - lat0) * M_PER_DEG, f.ele)
        if not points or math.dist(p[:2], points[-1][:2]) >= NEAR:
            points.append(p)
    length = sum(math.dist(a[:2], b[:2]) for a, b in zip(points, points[1:]))
    if length > MAX_KM * 1000:
        raise RouteError(f'This route is over {MAX_KM} km. Cut it down to the part you want first.')
    if len(points) < 4:
        raise RouteError('This route has too few points to smooth.')
    closed = _close(points) if math.dist(points[0][:2], points[-1][:2]) <= LOOP_GAP else None
    loop, points = closed is not None, closed or points
    road = average(even(curve(points, loop)), loop, sigma)
    farthest = max(away(p, road) for p in points)
    return [Fix(lat0 + y / M_PER_DEG, lon0 + x / east, z) for x, y, z in road], farthest


def traps(fixes):
    return len(find_traps(place_line(clean_line([fixes]))))


def write(path, fixes):
    for folder in path.resolve().parents:
        if (folder / '.git').exists():
            raise RouteError('Keep the GPX outside the repository: it holds GPS coordinates.')
    body = ''.join(f'<trkpt lat="{f.lat:.8f}" lon="{f.lon:.8f}"><ele>{f.ele:.2f}</ele></trkpt>' for f in fixes)
    try:
        with path.open('x', encoding='utf-8') as out:
            out.write('<?xml version="1.0"?><gpx version="1.1" creator="smooth-gpx" '
                      f'xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>{body}</trkseg></trk></gpx>')
    except FileExistsError:
        raise RouteError('The output file already exists. Choose another name.') from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, help='GPX file, or a Ride with GPS route or trip JSON')
    parser.add_argument('output', type=Path, help='new GPX file, outside the repository')
    parser.add_argument('--sigma', type=float, default=4.0, help='meters of averaging (default %(default)g); 0 only fits the curve')
    args = parser.parse_args()
    try:
        if not 0 <= args.sigma <= 20:
            raise RouteError('--sigma has to be between 0 and 20.')
        recorded = read(args.input)
        road, farthest = smooth(recorded, args.sigma)
        before, after = traps(recorded), traps(road)
        write(args.output, road)
    except (RouteError, OSError) as error:
        print(error if isinstance(error, RouteError) else 'The files could not be read or written.', file=sys.stderr)
        return 1
    print(f'Farthest recorded point is {farthest:.1f} m from the road.')
    print(f'Speed Traps: {before} before, {after} after.')
    if after < before:
        print('Warning: smoothing removed a Speed Trap. Try a smaller --sigma.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
