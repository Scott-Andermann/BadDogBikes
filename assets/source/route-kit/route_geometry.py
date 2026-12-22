"""Turns a GPX file into a clean 3D road line. Plain Python, no Blender.

Coordinates are meters from the start point: x east, y north, z up. Nothing here returns a latitude or longitude.
"""
import bisect, math, statistics
import xml.etree.ElementTree as ET
from collections import defaultdict, namedtuple
from dataclasses import dataclass
from pathlib import Path

MAX_FILE = 50_000_000   # bytes
MAX_KM, MIN_KM = 20, .5
MAX_SEGMENT_GAP = 60.0
MAX_HOLE = 200.0        # a longer jump between two recorded points splits the ride
MAX_MISSING = .05       # share of points that may lack elevation
MAX_SLOPE = .25         # steeper than this is bad data
STEP = 2.0              # spacing of the points

# What a trainer can hold
TRAINER_STEP = 10         # meters between grades, as in layout.json
STEEPEST = .15            # `maxSlope` in src/core/trainer-link.ts
STEADY = .08              # a climb may be steeper than this for SHORT_HILL, but not on average over CLIMB
SHORT_HILL, CLIMB = 150, 300  # meters
SAME = .5               # points closer than this are one point
SPIKE, SPIKE_STEPS = 20.0, 5  # a stray point is this far off, and this many times the usual spacing
SPIKE_HEIGHT = 15.0
SMOOTH_XY, SMOOTH_Z = 6.0, 30.0  # standard deviations of the Gaussian

# Roads ridden twice
WIDTH, NARROWEST = 12.0, 3.0  # meters across the road
NEAR_Z = 5.0              # a later stretch closer than the road's width, and this near in height, is the same road
IGNORE = 60.0             # road this recent does not count as earlier
BLEND = 40.0
PARALLEL = math.cos(math.radians(35))
MIN_SHARED = 20.0         # shorter parallel stretches are crossings
MAX_JUMP = 20.0           # the match may slide this far along the earlier road and still be one stretch
LOOP_GAP = 40.0           # a route that ends this close to its start is a loop
AROUND = 250              # points of the neighboring laps that smoothing a loop looks at
OVERLAP = 100.0           # how much of a recording may run on past the start line
CROSSING = 3.0            # the two lines meet when they come this close

Fix = namedtuple('Fix', 'lat lon ele')
Match = namedtuple('Match', 'at away way')  # fractional index on the earlier road, meters to it, 1 along / -1 against / 0 across

class RouteError(Exception):
    """One plain sentence for the user."""

class Planned(list):
    """A stretch from a planned route, whose points may be far apart."""

@dataclass
class Line:
    points: list[tuple[float, float, float]]
    stations: list[float]
    drawn: list[bool]
    warnings: list[str]
    loop: bool = False  # the last point is the first one again
    @property
    def length(self): return self.stations[-1]
    @property
    def climb(self): return sum(max(0, b[2] - a[2]) for a, b in zip(self.points, self.points[1:]))

# ---------------------------------------------------------------- reading
class _NoDoctype(ET.TreeBuilder):
    def doctype(self, *_): raise RouteError('This file contains a DOCTYPE, which a GPX file never needs, so it was not opened.')

def read_gpx(path):
    """One list of Fix per recorded segment, or per planned route when nothing was recorded."""
    path = Path(path)
    if path.suffix.lower() in ('.fit', '.tcx'):
        raise RouteError(f'{path.suffix.lower()} files are not supported, so export the ride as GPX instead.')
    try:
        if path.stat().st_size > MAX_FILE: raise RouteError(f'This file is over {MAX_FILE // 10**6} MB, which is too big for one route.')
        root = ET.fromstring(path.read_bytes(), ET.XMLParser(target=_NoDoctype()))
    except OSError: raise RouteError('This file could not be opened.') from None
    except (ET.ParseError, ValueError, LookupError): raise RouteError('This file is damaged or is not a GPX file.') from None
    for e in root.iter():
        if isinstance(e.tag, str): e.tag = e.tag.rpartition('}')[2]
    if root.tag != 'gpx': raise RouteError('This is not a GPX file.')
    stretches = [[_fix(p) for p in seg.iter('trkpt')] for seg in root.iter('trkseg')]
    if not any(stretches): stretches = [Planned(_fix(p) for p in rte.iter('rtept')) for rte in root.iter('rte')]
    if not any(stretches): raise RouteError('This GPX file has no track or route in it.')
    return [s for s in stretches if s]

def _number(text):
    try: value = float(text)
    except (TypeError, ValueError): return None
    return value if math.isfinite(value) else None

def _fix(point):
    lat, lon = _number(point.get('lat')), _number(point.get('lon'))
    if lat is None or lon is None or abs(lat) > 90 or abs(lon) > 180: raise RouteError('This GPX file has a point without a valid position.')
    return Fix(lat, lon, _number(point.findtext('ele')))

# ---------------------------------------------------------------- small helpers
def _flat(a, b): return math.hypot(b[0] - a[0], b[1] - a[1])
def _mix(a, b, t): return tuple(i + (j - i) * t for i, j in zip(a, b))
def _along(points, distance=math.dist):
    """Distance from the first point to each point."""
    out = [0.0]
    for a, b in zip(points, points[1:]): out.append(out[-1] + distance(a, b))
    return out
def _at(points, stations, s):
    k = min(max(bisect.bisect_right(stations, s), 1), len(points) - 1)
    gap = stations[k] - stations[k - 1]
    return _mix(points[k - 1], points[k], min(max((s - stations[k - 1]) / gap, 0), 1) if gap else 0)
def _on(points, at):
    """The point at a fractional index."""
    k = min(int(at), len(points) - 2)
    return _mix(points[k], points[k + 1], at - k)

# ---------------------------------------------------------------- cleaning
def _project(fixes):
    """Meters on the plane that touches the WGS84 ellipsoid at the first fix."""
    a, e2 = 6378137.0, .00669437999014
    def globe(f):
        lat, lon = math.radians(f.lat), math.radians(f.lon)
        n = a / math.sqrt(1 - e2 * math.sin(lat) ** 2)
        return n * math.cos(lat) * math.cos(lon), n * math.cos(lat) * math.sin(lon), n * (1 - e2) * math.sin(lat)
    ox, oy, oz = globe(fixes[0])
    lat, lon = math.radians(fixes[0].lat), math.radians(fixes[0].lon)
    sa, ca, so, co = math.sin(lat), math.cos(lat), math.sin(lon), math.cos(lon)
    out = []
    for f in fixes:
        x, y, z = globe(f)
        x, y, z = x - ox, y - oy, z - oz
        out.append((y * co - x * so, z * ca - sa * (x * co + y * so), f.ele))
    return out

def _fill_heights(points):
    known = [i for i, p in enumerate(points) if p[2] is not None]
    if len(points) - len(known) > MAX_MISSING * len(points):
        raise RouteError('This file has no elevation for some or all of the route, and the hills need it.')
    s = _along(points, _flat)
    ks, kz = [s[i] for i in known], [(points[i][2],) for i in known]
    return [p if p[2] is not None else (p[0], p[1], _at(kz, ks, s[i])[0] if len(kz) > 1 else kz[0][0]) for i, p in enumerate(points)]

def _tidy(points, planned):
    """Without repeated points, and without single points that jump away and back."""
    pts = points[:1]
    for p in points[1:]:
        if _flat(pts[-1], p) >= SAME: pts.append(p)
    if len(pts) < 3: return pts
    # The turn of a planned out-and-back looks just like a stray point, and a planned route has none.
    far = math.inf if planned else max(SPIKE, SPIKE_STEPS * statistics.median(map(_flat, pts, pts[1:])))
    out = pts[:1]
    for p, after in zip(pts[1:], pts[2:]):
        a, b, across = _flat(out[-1], p), _flat(p, after), _flat(out[-1], after)
        up, down = p[2] - out[-1][2], p[2] - after[2]
        stray = min(a, b) > far and a + b > 3 * across
        dropout = up * down > 0 and abs(up) > max(SPIKE_HEIGHT, a) and abs(down) > max(SPIKE_HEIGHT, b)
        if not (stray or dropout): out.append(p)
    return out + pts[-1:]

def _split(points):
    parts = [points[:1]]
    for a, b in zip(points, points[1:]):
        if _flat(a, b) > MAX_HOLE: parts.append([])
        parts[-1].append(b)
    return parts

def _trim(points, from_km, to_km):
    for flag, value in (('--from-km', from_km), ('--to-km', to_km)):
        if value is not None and not math.isfinite(value):
            raise RouteError(f'{flag} must be a finite number.')
    s = _along(points)
    lo, hi = (from_km or 0) * 1000, s[-1] if to_km is None else min(to_km * 1000, s[-1])
    if not 0 <= lo < s[-1]: raise RouteError(f'--from-km has to be between 0 and {s[-1] / 1000:.2f}, the length of this route.')
    if lo >= hi: raise RouteError('--to-km has to be larger than --from-km.')
    return [_at(points, s, lo)] + [p for p, d in zip(points, s) if lo < d < hi] + [_at(points, s, hi)]

def _resample(points):
    s = _along(points, _flat)
    n = max(2, round(s[-1] / STEP))
    return [_at(points, s, s[-1] * k / n) for k in range(n + 1)]

def _smooth(values, sigma):
    """Gaussian average of evenly spaced values; fits a slope near the ends so they are not pulled inward."""
    half = math.ceil(3 * sigma / STEP)
    kernel = [math.exp(-.5 * (k * STEP / sigma) ** 2) for k in range(-half, half + 1)]
    total, n, out = sum(kernel), len(values), []
    for i in range(n):
        lo, hi = max(0, i - half), min(n, i + half + 1)
        w, v = kernel[lo - i + half:hi - i + half], values[lo:hi]
        t0 = sum(map(float.__mul__, w, v))
        if hi - lo == len(kernel):
            out.append(t0 / total)
            continue
        ks = range(lo - i, hi - i)
        s0, s1, s2 = sum(w), sum(a * k for a, k in zip(w, ks)), sum(a * k * k for a, k in zip(w, ks))
        t1 = sum(a * k * b for a, k, b in zip(w, ks, v))
        out.append((s2 * t0 - s1 * t1) / (s0 * s2 - s1 * s1))
    return out

def _around(values, change):
    """`change` applied to a loop's values (last == first) as if the lap had neighbors, so both ends still meet."""
    lap = values[:-1]
    pad = min(len(lap), AROUND)
    out = change(lap[-pad:] + lap + lap[:pad])[pad:pad + len(lap)]
    return out + out[:1]

def _close(points):
    """A loop that ends exactly where it starts, or None. Riding on past the line is cut off; height drift is spread over the lap."""
    if _flat(points[0], points[-1]) > LOOP_GAP: return None
    s = _along(points, _flat)
    tail = [k for k in range(1, len(points)) if s[-1] - s[k] <= OVERLAP and s[k] > s[-1] / 2]
    if not tail: return None
    end = min(tail, key=lambda k: (_flat(points[0], points[k]), k))
    points, s = points[:end + 1], s[:end + 1]
    if _flat(points[0], points[-1]) >= SAME:
        points, s = points + [points[0][:2] + points[-1][2:]], s + [s[-1] + _flat(points[0], points[-1])]
    drift = points[-1][2] - points[0][2]
    return [(x, y, z - drift * d / s[-1]) for (x, y, z), d in zip(points, s)][:-1] + [points[0]]

def _steepest(z, run): return max(abs(b - a) / d for a, b, d in zip(z, z[1:], run))

def _limit(z, run, slope):
    """Halfway between the lowest road above z and the highest road below it that keep to `slope`."""
    above, below, n = list(z), list(z), len(z)
    for i, j in [(i, i + 1) for i in range(n - 1)] + [(i + 1, i) for i in range(n - 2, -1, -1)]:
        rise = slope * run[min(i, j)]
        above[j] = min(above[j], above[i] + rise)
        below[j] = max(below[j], below[i] - rise)
    return [(a + b) / 2 for a, b in zip(above, below)]

# ---------------------------------------------------------------- roads ridden twice
def _match(pts, near):
    """For each point, the nearest place on earlier road at about the same height, or None."""
    cells, out, back = defaultdict(list), [], math.ceil(IGNORE / STEP) + 1
    last = len(pts) - 1
    way = [(pts[min(i + 2, last)][0] - pts[max(i - 2, 0)][0], pts[min(i + 2, last)][1] - pts[max(i - 2, 0)][1]) for i in range(last + 1)]
    cell = lambda p: (math.floor(p[0] / (near + STEP)), math.floor(p[1] / (near + STEP)))
    def place(p, j):
        """The spot nearest to p on the two pieces of road around point j."""
        best = None
        for k in (j - 1, j):
            if k < 0: continue
            a, b = pts[k], pts[k + 1]
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)
            if k == 0 and t < 0: continue  # before the start there is no road
            t = min(max(t, 0), 1)
            q = _mix(a, b, t)
            d = _flat(p, q)
            if d < near and abs(p[2] - q[2]) < NEAR_Z and (best is None or d < best[0]): best = (d, k + t)
        return best
    for i, p in enumerate(pts):
        newest = i - back
        if newest > 0: cells[cell(pts[newest - 1])].append(newest - 1)
        def closest(js):
            js = [j for j in js if _flat(p, pts[j]) < near + STEP and abs(p[2] - pts[j][2]) < NEAR_Z + STEP]
            return min(filter(None, (place(p, j) for j in js)), default=None)
        found, before = None, out[-1] if out else None
        if before:  # stay on the same earlier road while it is near
            k = round(before.at)
            found = closest(range(max(0, k - 6), min(newest, k + 7)))
        if not found:
            x, y = cell(p)
            found = closest([j for u in (x - 1, x, x + 1) for v in (y - 1, y, y + 1) for j in cells.get((u, v), ())])
        if found:
            u, v = way[i], way[round(found[1])]
            cos = (u[0] * v[0] + u[1] * v[1]) / ((math.hypot(*u) * math.hypot(*v)) or 1)
            found = Match(found[1], found[0], 0 if abs(cos) < PARALLEL else 1 if cos > 0 else -1)
        out.append(found)
    return out

def _shared(pts, match):
    """Stretches [first, last, from, to] that follow earlier road; from and to are places on it."""
    runs, jump, blend = [], MAX_JUMP / STEP, round(BLEND / STEP)
    for i, m in enumerate(match):
        if not m or not m.way: continue
        if runs:
            r = runs[-1]
            gap = i - r[1]
            if r[4] == m.way and gap <= blend and abs(m.at - r[3] - m.way * gap) <= jump:
                r[1], r[3] = i, m.at
                continue
        runs.append([i, i, m.at, m.at, m.way])
    out = []
    def spot(at):
        """Where a place on earlier road ends up once that road has moved too."""
        for first, last, frm, to in reversed(out):
            while first <= at <= last: at = frm + (to - frm) * (at - first) / (last - first)
        return _on(pts, at)
    for first, last, frm, to, way in runs:
        if out:  # moving from one earlier road to another needs room to blend
            end, goal = out[-1][1], spot(out[-1][3])
            gap = first - end
            if gap < blend and _flat(goal, spot(frm)) > STEP * gap:
                # Another lap of the same road: carry on from where the last one left off.
                near = [at for at in (frm + k / 4 for k in range(-4 * blend, 4 * blend + 1)) if 0 <= at <= first - IGNORE / STEP]
                at = min(near, key=lambda at: _flat(goal, spot(at)))
                if _flat(goal, spot(at)) < STEP: frm = max(0, at + way * gap)
            if gap < blend and _flat(goal, spot(frm)) > 2 * STEP * gap:
                first = next((i for i in range(end + blend, last + 1) if match[i] and match[i].way == way), last)
                frm = match[first].at
        if (last - first) * STEP >= MIN_SHARED: out.append((first, last, frm, to))
    return out

def _crossings(match, shared):
    """Pairs (point, place on earlier road) where the line only crosses. Right beside a shared stretch, that sets the height."""
    busy = {i for first, last, *_ in shared for i in range(first - 5, last + 6)}
    out, group = [], []
    for i, m in enumerate(match + [None]):
        if group and (not m or abs(m.at - match[i - 1].at) > MAX_JUMP / STEP):
            k = min(group, key=lambda j: match[j].away)
            if match[k].away < CROSSING and busy.isdisjoint(group): out.append((k, match[k].at))
            group = []
        if m: group.append(i)
    return out

def _blend(points, pins, target):
    """Moves each pin (first, last, from, to) onto target(place), easing the points between pins."""
    room = round(BLEND / STEP)
    ease = lambda away, width: (lambda t: t * t * (3 - 2 * t))(max(0, 1 - away / width))
    still = [0] * len(points[0])
    left, shift = None, still
    for first, last, frm, to in [*pins, (None,) * 4]:
        into = still if first is None else [t - p for t, p in zip(target(frm), points[first])]
        begin, end = -1 if left is None else left, len(points) if first is None else first
        width = room if left is None or first is None else min(room, end - begin)
        for i in range(begin + 1, end):
            a, b = ease(i - begin, width), ease(end - i, width)
            points[i] = tuple(p + a * s + b * t for p, s, t in zip(points[i], shift, into))
        if first is None: return
        old = points[last]
        for i in range(first, last + 1): points[i] = target(frm + (to - frm) * (i - first) / max(1, last - first))
        shift, left = [p - o for p, o in zip(points[last], old)], last

def _join(pts, near):
    """Puts road ridden twice onto its first pass. Returns the points and which of them are new road."""
    match = _match(pts, near)
    shared = _shared(pts, match)
    crossed = [(k, k, at, at) for k, at in _crossings(match, shared)]
    xy, z = [p[:2] for p in pts], [p[2:] for p in pts]
    _blend(xy, shared, lambda at: _on(xy, at))
    _blend(z, sorted(shared + crossed), lambda at: _on(z, at))
    z = [h for h, in z]
    ties = [(i, frm + (to - frm) * (i - a) / max(1, b - a)) for a, b, frm, to in sorted(shared + crossed) for i in range(a, b + 1)]
    run = [max(_flat(a, b), 1e-6) for a, b in zip(xy, xy[1:])]
    for _ in range(300):  # blending may have made a slope too steep; both passes then give way
        if _steepest(z, run) <= MAX_SLOPE: break
        z = _limit(z, run, MAX_SLOPE - .002)
        for i, at in ties:
            k = int(at)
            t, half = at - k, (z[i] - z[k] - (z[k + 1] - z[k]) * (at - k)) / 2
            z[k] += half * (1 - t)
            z[k + 1] += half * t
        for i, at in ties: z[i] = z[int(at)] + (z[int(at) + 1] - z[int(at)]) * (at - int(at))
    drawn = [True] * len(pts)
    for first, last, *_ in shared: drawn[first:last + 1] = [False] * (last + 1 - first)
    return [(*p, h) for p, h in zip(xy, z)], drawn

def _meet(pts, drawn):
    """Brings a loop's ends back together after `_join`, which may have moved one of them."""
    off, room = [a - b for a, b in zip(pts[0], pts[-1])], round(BLEND / STEP)
    road = [(a, b) for a, b, d in zip(pts, pts[1:-room], drawn) if d]
    def onto(p):
        """The nearest spot on road that is already drawn."""
        spots = []
        for a, b in road:
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)
            spots.append(_mix(a, b, min(max(t, 0), 1)))
        return min((q for q in spots if abs(q[2] - p[2]) < NEAR_Z), key=lambda q: _flat(p, q), default=p)
    few = round(MIN_SHARED / STEP)
    if not all(drawn[-few:]): drawn[-few:] = [False] * few  # reused road runs up to the line, so use it to the end
    for k in range(room + 1):
        share = (1 - k / room) ** 2 * (1 + 2 * k / room)
        p = tuple(a + b * share for a, b in zip(pts[-1 - k], off))
        pts[-1 - k] = p if drawn[-1 - k] else onto(p)
    pts[-1] = pts[0]

# ---------------------------------------------------------------- the line
def clean_line(stretches, from_km=None, to_km=None, width=WIDTH):
    flat = [f for s in stretches for f in s]
    if not flat: raise RouteError('This route has no points in it.')
    points, warnings = _fill_heights(_project(flat)), []
    planned = isinstance(stretches[0], Planned)
    rest = iter(points)
    segments = []
    for stretch in stretches:
        segment = [next(rest) for _ in stretch]
        if not segment:
            continue
        if not planned and segments and _flat(segments[-1][-1], segment[0]) <= MAX_SEGMENT_GAP:
            segments[-1].extend(segment)
        else:
            segments.append(segment)
    parts = [_tidy(segment, True) for segment in segments] if planned else [
        part for segment in segments for part in _split(_tidy(segment, False))
    ]
    if len(parts) > 1:
        sizes = [_along(p)[-1] for p in parts]
        points = parts[sizes.index(max(sizes))]
        if planned:
            why = 'The file holds more than one route'
        elif len(segments) > 1:
            why = 'The recording has separate stretches'
        else:
            why = f'The recording has holes of more than {MAX_HOLE:.0f} m'
        warnings.append(f'{why}: kept the longest stretch ({max(sizes) / 1000:.2f} km) and dropped {(sum(sizes) - max(sizes)) / 1000:.2f} km.')
    else: points = parts[0]

    if len(points) > 1 and (from_km is not None or to_km is not None): points = _trim(points, from_km, to_km)
    km, start = _along(points)[-1] / 1000, from_km or 0
    if km > MAX_KM + .001:
        raise RouteError(f'This route is {math.ceil(km * 100) / 100:.2f} km long and the limit is {MAX_KM} km, '
                         f'so choose a part of it, for example --from-km {start:g} --to-km {start + MAX_KM:g}.')
    short = lambda km: RouteError(f'This route is {math.floor(km * 100) / 100:.2f} km long and needs to be at least {MIN_KM} km.')
    if km < MIN_KM - .001: raise short(km)

    closed = _close(points)
    loop = closed is not None
    smooth = (lambda v, sigma: _around(v, lambda w: _smooth(w, sigma))) if loop else _smooth
    pts = _resample(closed or points)
    x, y = (smooth([p[k] for p in pts], SMOOTH_XY) for k in (0, 1))
    pts = _resample([(*p, q[2]) for *p, q in zip(x, y, pts)])
    z, run = smooth([p[2] for p in pts], SMOOTH_Z), list(map(_flat, pts, pts[1:]))
    steep = _steepest(z, run)
    if steep > MAX_SLOPE:
        z = _around(z, lambda w: _limit(w, [STEP] * len(w), MAX_SLOPE)) if loop else _limit(z, run, MAX_SLOPE)
        warnings.append(f'Parts of this route were up to {steep:.0%} steep, which looks like bad data, so they were limited to {MAX_SLOPE:.0%}.')
    pts, drawn = _join([(*p[:2], h) for p, h in zip(pts, z)], width)
    if loop: _meet(pts, drawn)
    (x0, y0, _), low = pts[0], min(p[2] for p in pts)
    pts = [(x - x0, y - y0, z - low) for x, y, z in pts]
    line = Line(pts, _along(pts), drawn, warnings, loop)
    if line.length < .95 * MIN_KM * 1000: raise short(line.length / 1000)  # a parked GPS wanders: long when raw, short when smooth
    return line

def slopes(line, step=10.0):
    """Average rise over 3D run per `step` meters; the last step may be shorter."""
    n = max(1, math.ceil(line.length / step - 1e-6))
    marks = [min(k * step, line.length) for k in range(n + 1)]
    z = [_at(line.points, line.stations, s)[2] for s in marks]
    return [(b - a) / (t - s) for a, b, s, t in zip(z, z[1:], marks, marks[1:])]


def trainer_problems(line):
    """Hills a trainer can't hold, in words. src/race/layouts.test.ts checks the built Routes for the same limits."""
    grades = [slope / math.sqrt(1 - slope ** 2) for slope in slopes(line, TRAINER_STEP)]
    road = grades * 2 if line.loop else grades  # a climb may run over the line
    longest = stretch = 0
    for grade in road:
        stretch = stretch + TRAINER_STEP if grade > STEADY else 0
        longest = max(longest, stretch)
    window = min(CLIMB // TRAINER_STEP, len(grades))
    climb = max(sum(road[i:i + window]) / window for i in range(len(road) - window + 1))
    steepest = max(map(abs, grades))
    problems = []
    if steepest > STEEPEST:
        problems.append(f'steepest grade is {steepest:.1%} (limit {STEEPEST:.0%})')
    if longest > SHORT_HILL:
        problems.append(f'stretch over {STEADY:.0%} lasts {min(longest, line.length):.0f} m (limit {SHORT_HILL} m)')
    if climb > STEADY:
        problems.append(f'climb averages {climb:.1%} over {window * TRAINER_STEP} m (limit {STEADY:.0%})')
    return problems
