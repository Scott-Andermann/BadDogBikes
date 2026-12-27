"""Finds the sharp corners of a route line and sets a target speed and braking zone for each. Plain Python, no Blender."""
import math
from route_geometry import Line, _along, _at

WINDOW, STEP = 12.0, 2.0   # the radius is measured over this much road, every STEP meters
TIGHT = 60.0               # a corner is road with a radius of at most this
MIN_TURN = math.radians(45)
SAFE_LIMIT = 40            # km/h; faster corners get no trap
GRIP, FLOOR = 3.4, 12      # m/s^2 sideways, and the slowest target in km/h
RUN_IN = 15.0              # meters from the line to the corner it was moved out of
APART = 30.0               # corners closer than this are one trap
FAST, PER_DESCENT, FASTEST = 45, 5, 80   # km/h: usual approach, extra per 1% of descent, cap
BRAKING, REACTION = 1.0, 1.5             # m/s^2, and seconds at full speed
CLIMB, CLIMB_LOOK, DESCENT_LOOK = .04, 60.0, 150.0

def _wrap(a): return (a + math.pi) % (2 * math.pi) - math.pi
def _heading(a, b): return math.atan2(b[1] - a[1], b[0] - a[0])
def _slope(line, a, b):
    a = max(a, 0.0)
    return (_at(line.points, line.stations, b)[2] - _at(line.points, line.stations, a)[2]) / (b - a) if b > a else 0.0

def _corners(line):
    """Unbroken stretches of tight road: dicts with start, end, radius (tightest) and turn (signed, counter-clockwise positive)."""
    marks = [k * STEP for k in range(int(line.length / STEP) + 1)] + [line.length]
    marks = sorted({round(m, 6) for m in marks})
    pos = [_at(line.points, line.stations, m) for m in marks]
    way = [_heading(a, b) for a, b in zip(pos, pos[1:])]
    turn = [0.0] + [_wrap(b - a) for a, b in zip(way, way[1:])] + [0.0]   # at each mark
    half, tight, bend = WINDOW / 2, [], []  # bend: which way the road turns, 1 is left
    for m in marks:
        a, b, c = (_at(line.points, line.stations, s) for s in (m - half, m, m + half))
        angle = _wrap(_heading(b, c) - _heading(a, b)) if half <= m <= line.length - half else 0.0
        bend.append(1 if angle > 0 else -1)
        tight.append(half / abs(angle) if angle else math.inf)  # the chords' midpoints are `half` apart
    out, i = [], 0
    while i < len(marks):
        if tight[i] > TIGHT: i += 1; continue
        j = i
        while j + 1 < len(marks) and tight[j + 1] <= TIGHT and bend[j + 1] == bend[i]: j += 1  # an S-bend is two corners
        near = round(half / STEP)
        out.append(dict(start=marks[i], end=marks[j], radius=min(tight[i:j + 1]), turn=sum(t for t in turn[max(0, i - near):j + near + 1] if t * bend[i] > 0)))
        i = j + 1
    return [c for c in out if abs(c['turn']) >= MIN_TURN]

def _target(radius): return max(FLOOR, math.floor(math.sqrt(GRIP * radius) * 3.6))
def _slow(fast, slow): return max(0.0, ((fast / 3.6) ** 2 - (slow / 3.6) ** 2) / (2 * BRAKING))

def place_line(line, scale=1):
    """A loop whose start is in a corner starts on the road just before it instead, so riders meet the banner head on."""
    if not line.loop: return line
    across = [t for t in find_traps(line, scale) if t['exitMeters'] > line.length]
    if not across: return line
    k = max(1, min(range(len(line.points)), key=lambda i: abs(line.stations[i] - across[0]['cornerMeters'] + RUN_IN)))
    points = line.points[k:-1] + line.points[:k + 1]
    x, y, _ = points[0]
    points = [(a - x, b - y, z) for a, b, z in points]
    return Line(points, _along(points), line.drawn[k:-1] + line.drawn[:k + 1], line.warnings, True)

def find_traps(line, scale=1):
    """Speed Traps in riding order. On a loop, a zone may begin before the line (negative meters) and a corner may end past it."""
    if not line.loop: return _find(line, scale)
    lap = line.length
    laps = Line(line.points + 2 * line.points[1:], line.stations + [s + lap * k for k in (1, 2) for s in line.stations[1:]],
                line.drawn + 2 * line.drawn[1:], [])
    found = [t for t in _find(laps, scale) if lap <= t['cornerMeters'] < 2 * lap]
    return [{**t, 'id': f'trap-{n}', **{k: round(t[k] - lap, 1) for k in ('brakeMeters', 'cornerMeters', 'exitMeters')}}
            for n, t in enumerate(found, 1)]

def _find(line, scale):
    """Traps of one pass over the line: {id, brakeMeters, cornerMeters, exitMeters, targetKmh, side}. side 1 is the outside on the rider's right."""
    groups = []
    for c in _corners(line):
        c['target'] = _target(c['radius'])
        if c['target'] > SAFE_LIMIT or _slope(line, c['start'] - CLIMB_LOOK, c['start']) > CLIMB: continue
        last = groups[-1][-1] if groups else None
        if last and (c['start'] - last['end'] < APART or c['start'] - last['end'] < _slow(last['target'], c['target'])): groups[-1].append(c)
        else: groups.append([c])
    traps, done = [], 0.0
    for g in groups:
        first, slowest = g[0], min(g, key=lambda c: c['target'])
        target = slowest['target']
        approach = min(FASTEST, FAST + PER_DESCENT * max(0.0, -_slope(line, first['start'] - DESCENT_LOOK, first['start'])) * 100)
        brake = max(done, first['start'] - (_slow(approach, target) + REACTION * approach / 3.6) * scale, 0.0)
        done = g[-1]['end']
        traps.append(dict(id=f'trap-{len(traps) + 1}', brakeMeters=round(brake, 1), cornerMeters=round(first['start'], 1), exitMeters=round(done, 1),
                          targetKmh=target, side=1 if slowest['turn'] > 0 else -1))
    return traps
