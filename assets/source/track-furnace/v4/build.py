"""Furnace District v4: an 8 km loop whose Shortcuts peel off the side of the road like exit ramps.

Run: /Applications/Blender.app/Contents/MacOS/Blender --background --python build.py
Writes track.fbx, racing-line.json (Unity) and layout.json (the app) to assets/runtime/track-furnace/v4.
Coordinates are meters, Z up. Nothing here is hand-placed: edit the corner list or constants and re-run.
"""
import bpy, json, math, random
from collections import defaultdict
from pathlib import Path
from mathutils import Vector, kdtree

src = Path(__file__).resolve().parent
out = src.parents[2] / 'runtime' / src.parent.name / src.name
out.mkdir(parents=True, exist_ok=True)
random.seed(11)

ROAD = 6.0          # half width of the main road
DECK = 3.5          # half width of a Shortcut
DOG = 1.4           # the Dog rides this far right of the centre line (RaceDirector.DogLane)
TILE = 120.0        # scenery is split into square tiles so Unity can cull what is off screen
START_TO_FORK = 300 # meters from the start line to the first Shortcut

INK, WALL, BLUE, ROADC = '180F24', '352754', '50447F', '594572'
ORANGE, RED, CYAN, GOLD, GREEN, VIOLET, PINK = 'FFA45E', 'FF786A', '54DDF0', 'FFE595', '98FF38', 'AC8AFF', 'F477DC'

# ---------------------------------------------------------------- main road: corners joined by arcs
U = 480
grid = [(-1, 0), (2, 0), (2, 1), (3, 1), (3, 2), (2, 2), (2, 3), (1, 3), (1, 2), (0, 2), (0, 3), (-1, 3),
        (-1, 2), (-2, 2), (-2, 1), (-1, 1)]
corners = [Vector((x * U + random.uniform(-45, 45), y * U + random.uniform(-45, 45))) for x, y in grid]
n = len(corners)
pieces, cuts = [], []
for i in range(n):
    p, a, b = corners[i - 1], corners[i], corners[(i + 1) % n]
    din, dout = (a - p).normalized(), (b - a).normalized()
    turn = math.atan2(din.x * dout.y - din.y * dout.x, din.dot(dout))
    radius = random.uniform(62, 95)
    tangent = radius * math.tan(abs(turn) / 2)
    reach = min((a - p).length, (b - a).length, 400) / 2 - 22  # a Shortcut leaves and rejoins on the straights
    pieces.append(dict(corner=a, din=din, dout=dout, turn=turn, r=radius, t=tangent, reach=min(reach, 178)))

def arc(c):
    """Points every ~2 m around a corner, ends included."""
    start = c['corner'] - c['din'] * c['t']
    h = math.atan2(c['din'].y, c['din'].x)
    r = math.copysign(c['r'], c['turn'])
    steps = math.ceil(abs(c['turn']) * c['r'] / 2)
    return [start + Vector((r * (math.sin(h + c['turn'] * k / steps) - math.sin(h)),
                            r * (math.cos(h) - math.cos(h + c['turn'] * k / steps)))) for k in range(steps + 1)]

first = pieces[1]  # the first corner after the start straight
origin = first['corner'] - first['din'] * (first['reach'] + START_TO_FORK)
order = pieces[1:] + pieces[:1]
main = [origin]
def straight(to):
    frm = main[-1]
    k = max(1, round((to - frm).length / 2))
    main.extend(frm.lerp(to, j / k) for j in range(1, k + 1))
for c in order:
    pts = arc(c)
    straight(pts[0])
    main.extend(pts[1:])
straight(origin)
main.pop()
main = [Vector((round(p.x, 3), round(p.y, 3))) for p in main]
N = len(main)
station = [0.0]
for i in range(N):
    station.append(station[-1] + (main[(i + 1) % N] - main[i]).length)
LAP = station[-1]

def locate(p):
    best = (1e9, 0)
    for i in range(N):
        a, b = main[i], main[(i + 1) % N]
        d = b - a
        f = max(0, min(1, (p - a).dot(d) / d.length_squared))
        best = min(best, ((a + d * f - p).length, station[i] + f * d.length))
    return best[1]

def right(d): return Vector((d.y, -d.x))
def at(m):
    """Position and heading on the main centre line at m meters."""
    import bisect
    m %= LAP
    i = min(N - 1, bisect.bisect_right(station, m) - 1)
    a, b = main[i], main[(i + 1) % N]
    d = (b - a).normalized()
    return a + d * (m - station[i]), d

kd_main = kdtree.KDTree(N)
for i, p in enumerate(main): kd_main.insert((p.x, p.y, 0), i)
kd_main.balance()
def off_main(p): return kd_main.find((p.x, p.y, 0))[2]

# ---------------------------------------------------------------- Shortcuts
# Each starts and ends exactly on the Dog's own line, heading along the road, so there is no sideways hop.
themes = ['slag-bridge', 'pipe-climb', 'foundry-ramp']
for k, c in enumerate(order):
    a, b, R = c['corner'] - c['din'] * c['reach'], c['corner'] + c['dout'] * c['reach'], 78
    p0, p3 = a + right(c['din']) * DOG, b + right(c['dout']) * DOG
    p1, p2 = p0 + c['din'] * R, p3 - c['dout'] * R
    curve = [p0 * (1 - t) ** 3 + p1 * 3 * t * (1 - t) ** 2 + p2 * 3 * t * t * (1 - t) + p3 * t ** 3 for t in [j / 400 for j in range(401)]]
    d = [0.0]
    for q, w in zip(curve, curve[1:]): d.append(d[-1] + (w - q).length)
    flat, j = [], 0
    m = round(d[-1] / 2)
    for s in range(m + 1):
        x = d[-1] * s / m
        while j < 399 and d[j + 1] < x: j += 1
        flat.append(curve[j].lerp(curve[j + 1], (x - d[j]) / (d[j + 1] - d[j])))
    clear = [i for i, p in enumerate(flat) if off_main(p) > ROAD + DECK + 1.5]
    lo, hi = clear[0], clear[-1]
    peak = [9, 8, 6.5][k % 3]
    z = [peak * math.sin(math.pi * (i - lo) / (hi - lo)) ** 2 if lo < i < hi else 0 for i in range(len(flat))]
    pts = [(round(p.x, 3), round(p.y, 3), round(h, 3)) for p, h in zip(flat, z)]
    length = sum(math.dist(q, w) for q, w in zip(pts, pts[1:]))
    cuts.append(dict(id=f'{themes[k % 3]}-{k + 1}', entryMeters=round(locate(a), 2), exitMeters=round(locate(b), 2),
                     lengthMeters=round(length, 2), gateMeters=round(lo * length / (len(pts) - 1), 2), points=pts,
                     lo=lo, hi=hi, theme=k % 3, side=1 if c['turn'] < 0 else -1))

lane_pts = [(Vector(p[:2]), p[2]) for c in cuts for p in c['points']]
kd_lane = kdtree.KDTree(len(lane_pts))
for i, (p, _) in enumerate(lane_pts): kd_lane.insert((p.x, p.y, 0), i)
kd_lane.balance()
def off_lane(p):
    _, i, dist = kd_lane.find((p.x, p.y, 0))
    return dist, lane_pts[i][1]

# ---------------------------------------------------------------- mesh writing
tiles = defaultdict(lambda: ([], [], [], []))  # verts, faces, colors, lit
def poly(vs, color, lit=False):
    c = sum((Vector(v) for v in vs), Vector((0, 0, 0))) / len(vs)
    v, f, col, slot = tiles[(math.floor(c.x / TILE), math.floor(c.y / TILE))]
    o = len(v)
    v.extend(tuple(p) for p in vs)
    f.append(tuple(range(o, o + len(vs))))
    col.append(color); slot.append(int(lit))
def v3(p, z): return (p.x, p.y, z)
def box(p, d, along, across, z0, z1, color, lit=False):
    """A box centred on p, `along` the direction d; no underside."""
    r = right(d)
    q = [p + d * along / 2 * i + r * across / 2 * j for i, j in [(-1, 1), (1, 1), (1, -1), (-1, -1)]]
    poly([v3(x, z1) for x in q], color, lit)
    for i in range(4):
        a, b = q[i], q[(i + 1) % 4]
        poly([v3(a, z0), v3(b, z0), v3(b, z1), v3(a, z1)], color, lit)
def ribbon(a, da, b, db, lo, hi, za, zb, color, lit=False):
    """One road-like quad between two stations; lo..hi is meters right of the line."""
    ra, rb = right(da), right(db)
    poly([v3(a + ra * hi, za), v3(b + rb * hi, zb), v3(b + rb * lo, zb), v3(a + ra * lo, za)], color, lit)
def tower(p, r, z0, z1, color, lit=False, sides=8):
    ring = [p + Vector((math.cos(2 * math.pi * k / sides), math.sin(2 * math.pi * k / sides))) * r for k in range(sides)]
    for k in range(sides):
        a, b = ring[k], ring[(k + 1) % sides]
        poly([v3(a, z0), v3(b, z0), v3(b, z1), v3(a, z1)], color, lit)
    poly([v3(x, z1) for x in ring], color, lit)
def arrow(p, d, face, z, size, color):
    """A lit chevron standing up, pointing along d, facing the direction `face`."""
    for s in (-1, 1):
        tip, tail, w = p + d * size * .5, p - d * size * .5, size * .38
        q = [v3(tip, z), v3(tip - d * w, z), v3(tail - d * w * .2, z + s * size), v3(tail + d * w * .8, z + s * size)]
        normal = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[1]))
        poly(q if normal.dot(Vector((face.x, face.y, 0))) > 0 else q[::-1], color, True)

# ---------------------------------------------------------------- road
def heading(i): return (main[(i + 1) % N] - main[i - 1]).normalized()
H = [heading(i) for i in range(N)]
for i in range(N):
    j = (i + 1) % N
    a, b, da, db = main[i], main[j], H[i], H[j]
    ribbon(a, da, b, db, -ROAD, ROAD, 0, 0, ROADC)
    for s in (-1, 1):
        dist, z = off_lane((a + b) / 2 + right(da) * s * 5.6)
        if dist < DECK + .2 and z < .6: continue  # the curb opens where a Shortcut leaves or joins
        ribbon(a, da, b, db, *sorted((s * 5.35, s * 5.8)), .04, .04, ORANGE, True)
for m in range(0, int(LAP), 9):
    (a, da), (b, db) = at(m), at(m + 3)
    ribbon(a, da, b, db, -.1, .1, .03, .03, 'B9ACC9')

def clear_of_road(p, margin):
    return off_main(p) > ROAD + margin and off_lane(p)[0] > DECK + margin
# Posts whip past close to the road: the strongest cue for speed.
for m in range(0, int(LAP), 12):
    p, d = at(m)
    for s in (-1, 1):
        q = p + right(d) * s * 7
        if off_lane(q)[0] < DECK + 1: continue
        box(q, d, .3, .3, 0, 1.1, INK)
        box(q, d, .34, .34, 1.1, 1.4, CYAN if s > 0 else PINK, True)

# ---------------------------------------------------------------- Shortcut decks
surface = ['50447F', '675481', '874457']
for c in cuts:
    P = [Vector(p[:2]) for p in c['points']]
    Z = [p[2] for p in c['points']]
    D = [(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized() for i in range(len(P))]
    span = c['hi'] - c['lo']
    h0, h1 = c['lo'] + round(span * .3), c['lo'] + round(span * .7)
    for i in range(len(P) - 1):
        # Just under the road surface, so the road hides the deck until it has peeled off the side.
        za, zb = Z[i] - .05, Z[i + 1] - .05
        args = (P[i], D[i], P[i + 1], D[i + 1])
        ribbon(*args, -DECK, DECK, za, zb, surface[c['theme']])
        if h0 <= i < h1:
            ribbon(*args, -3, 3, za + .05, zb + .05, [GREEN, INK, 'A34662'][c['theme']], c['theme'] == 0)
        for s in (-1, 1):
            edge = P[i] + right(D[i]) * s * DECK
            if off_main(edge) > ROAD + .3:
                ribbon(*args, *sorted((s * 3.15, s * 3.5)), za + .07, zb + .07, CYAN, True)
            if max(Z[i], Z[i + 1]) > .05:
                q0, q1 = edge, P[i + 1] + right(D[i + 1]) * s * DECK
                q = [v3(q0, -.1), v3(q1, -.1), v3(q1, zb), v3(q0, za)]
                poly(q if s > 0 else q[::-1], WALL if i % 4 else INK)
        if c['lo'] + 4 < i < c['hi'] - 4 and i % 2 == 0:
            for s in (-1, 1):
                box(P[i] + right(D[i]) * s * 3.45, D[i], 2.2, .35, Z[i] - .1, Z[i] + .75, ORANGE if i % 4 else INK, bool(i % 4))
        if i in (c['lo'] - 4, c['lo'], c['lo'] + 4, c['lo'] + 8):
            for s in (-1, 1):  # painted chevrons pointing up the ramp
                tip, tail = P[i] + D[i] * 1.6, P[i] + right(D[i]) * s * 1.8 - D[i] * .4
                q = [v3(tip, Z[i + 1] + .05), v3(tail, Z[i] + .05), v3(tail - D[i] * .8, Z[i] + .05), v3(tip - D[i] * .8, Z[i] + .05)]
                poly(q if s < 0 else q[::-1], GOLD, True)
    for _ in range(46):
        i = random.randrange(h0, h1)
        q, r = P[i] + right(D[i]) * random.uniform(-2.7, 2.7), random.uniform(.12, .42)
        if c['theme'] == 1: box(q, D[i], random.uniform(.8, 2.4), .14, Z[i], Z[i] + .06, VIOLET, True)
        else: tower(q, r, Z[i] - .2, Z[i] + r * .7, ['CFFF85', '', random.choice([GOLD, ORANGE, INK])][c['theme']], True, 6)
    # A lit arrow board on the wedge of ground between road and ramp, plus an arch over the ramp.
    g = c['lo']
    toward = right(D[g]) * c['side']
    for off, size in ((-DECK - 1.6, 1.5),):
        q = P[g + 4] - toward * (DECK + 1.5)
        box(q, D[g], .3, .3, 0, 2.2, INK)
        box(q + D[g] * .2, D[g], .2, 4.2, 2.0, 5.2, INK)
        for k in (-1, 1): arrow(q + toward * k * .95, toward, -D[g], 3.6, 1.2, ORANGE)
    for s in (-1, 1):
        box(P[g + 6] + right(D[g + 6]) * s * 4.1, D[g + 6], .7, .7, 0, Z[g + 6] + 6, RED)
    box(P[g + 6], D[g + 6], .8, 9, Z[g + 6] + 5.6, Z[g + 6] + 6.6, [GREEN, VIOLET, RED][c['theme']], True)

# ---------------------------------------------------------------- corner boards on the outside of each bend
for c in order:
    s = 1 if c['turn'] > 0 else -1
    m0 = locate(c['corner'] - c['din'] * c['t'])
    run = abs(c['turn']) * c['r']
    for k in range(int(run // 11) + 1):
        p, d = at(m0 + k * 11)
        q = p + right(d) * s * 9
        if off_lane(q)[0] < 6: continue
        box(q, d, .25, 3.4, .5, 3.1, INK)
        arrow(q - d * .16, right(d) * -s, -d, 1.8, 1.0, RED)

# ---------------------------------------------------------------- scenery
taken = defaultdict(list)
def free(p, r):
    if not clear_of_road(p, r + 3): return False
    gx, gy = int(p.x // 40), int(p.y // 40)
    for x in range(gx - 1, gx + 2):
        for y in range(gy - 1, gy + 2):
            if any((p - q).length < r + w for q, w in taken[(x, y)]): return False
    taken[(gx, gy)].append((p, r))
    return True
zones = [  # wall colors, window colors, height range, chance of chimneys / rail cars / tanks
    dict(walls=[WALL, '3E2A52', '4A2C50'], glow=[ORANGE, RED], h=(9, 22), chimney=.35, train=0, tank=.1),
    dict(walls=['2C2A5E', '352754', '28305F'], glow=[CYAN, PINK, VIOLET], h=(18, 48), chimney=0, train=0, tank=0),
    dict(walls=[WALL, '402C4C'], glow=[GOLD, ORANGE], h=(6, 14), chimney=.08, train=.6, tank=.1),
    dict(walls=['2F3358', '3A2F60'], glow=[GREEN, CYAN], h=(8, 18), chimney=.15, train=0, tank=.5),
    dict(walls=['4A2438', '3B2140'], glow=[RED, GOLD], h=(14, 30), chimney=.5, train=0, tank=.15),
]
def building(p, d, side, zone, depth, height):
    w = random.uniform(10, 17)
    if not free(p, math.hypot(w, depth) / 2 - 1): return
    wall = random.choice(zone['walls'])
    box(p, d, w, depth, -.1, height, wall)
    box(p, d, w + .6, depth + .6, height, height + .6, BLUE)
    face = p - right(d) * side * (depth / 2 + .06)
    out_ = right(d) * -side
    glow = random.choice(zone['glow'])
    def panel(x, z, pw, ph, color):
        a, b = face + d * (x - pw / 2), face + d * (x + pw / 2)
        q = [v3(a, z), v3(b, z), v3(b, z + ph), v3(a, z + ph)]
        nrm = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[1]))
        poly(q if nrm.dot(Vector((out_.x, out_.y, 0))) > 0 else q[::-1], color, True)
    rows = min(6, int((height - 3) // 3.4))
    for r_ in range(rows):
        for x in (-w * .28, 0, w * .28):
            if random.random() < .55: panel(x, 2.4 + r_ * (height - 4) / max(rows, 1), w * .17, 1.1, glow)
    if random.random() < .22: panel(0, height * .55, w * .8, 2.2, random.choice([PINK, CYAN, GOLD]))  # blank neon billboard
for m in range(0, int(LAP), 15):
    p, d = at(m)
    zone = zones[int(m / LAP * 10) % 5]
    for s in (-1, 1):
        r = right(d) * s
        roll = random.random()
        near = p + r * random.uniform(17, 22)
        if roll < zone['train']:
            q = p + r * 14
            if free(q, 6):
                box(q, d, 13, 3.4, .5, 4.2, random.choice([WALL, 'A34662', '6A4A8C'])); box(q, d, 13, 3.6, 4.2, 4.5, ORANGE, True)
                box(q, d, 10, 2.6, 0, .5, INK)
        elif roll < zone['train'] + zone['tank']:
            if free(near, 5):
                h = random.uniform(5, 11); tower(near, 4.6, 0, h, '50447F'); tower(near, 4.75, h * .6, h * .6 + .6, random.choice(zone['glow']), True)
        else: building(near, d, s, zone, random.uniform(8, 13), random.uniform(*zone['h']))
        if random.random() < zone['chimney']:
            q = p + r * random.uniform(30, 44)
            if free(q, 3):
                h = random.uniform(26, 44); tower(q, 2.3, 0, h, WALL); tower(q, 2.5, h - 5, h - 3, RED, True); tower(q, 2.6, h, h + 1, ORANGE, True)
        if random.random() < .5: building(p + r * random.uniform(44, 62), d, s, zone, 14, random.uniform(zone['h'][1] * .8, zone['h'][1] * 1.7))

# Arches, tunnels and the start gantry sit on straights, well away from every fork.
def open_road(m, run):
    return all(off_lane(at(m + x)[0])[0] > 16 and at(m + x)[1].dot(at(m)[1]) > .9999 for x in range(0, int(run) + 1, 4))
def over(m, z, color, lit=True, deep=1.0):
    p, d = at(m)
    for s in (-1, 1): box(p + right(d) * s * 7.6, d, deep, 1, 0, z, INK)
    box(p, d, deep, 16.2, z, z + 1, color, lit)
m, tunnels = 60.0, []
while m < LAP - 60:
    if open_road(m, 130) and (not tunnels or m - tunnels[-1][0] > 600):
        run = 84
        for x in range(0, run, 6):
            (a, da), (b, db) = at(m + x), at(m + x + 6)
            for s in (-1, 1):
                mid = (a + b) / 2 + right(da) * s * 7.2
                box(mid, da, 6.1, 1, 0, 7.6, '291B38')
                box(mid - right(da) * s * .55, da, 6.1, .12, 1.2, 1.5, CYAN, True)
            box((a + b) / 2, da, 6.1, 15.4, 7.6, 8.6, WALL)
            poly([v3(a - right(da) * 6.7, 7.58), v3(b - right(da) * 6.7, 7.58), v3(b + right(da) * 6.7, 7.58), v3(a + right(da) * 6.7, 7.58)], '291B38')
            for s in (-1, 1): box(a + right(da) * s * 6.5, da, .6, .4, 0, 7.5, ORANGE, True)
            p = a
            q = [v3(p - right(da) * 6.6 - da * .3, 6.9), v3(p + right(da) * 6.6 - da * .3, 6.9), v3(p + right(da) * 6.6 - da * .3, 7.5), v3(p - right(da) * 6.6 - da * .3, 7.5)]
            poly(q, ORANGE, True)
        tunnels.append((m, run)); m += run + 60
    elif open_road(m, 8):
        over(m, 8, random.choice([CYAN, PINK, ORANGE, VIOLET])); m += 75
    else: m += 10
over(6, 8.5, RED, True, 2)
p, d = at(4)
for i in range(12):
    for j in range(2):
        if (i + j) % 2: ribbon(p + d * j, d, p + d * (j + 1), d, i - 6, i - 5, .05, .05, 'F5F0FA')

ground = {(math.floor(q.x / TILE) + i, math.floor(q.y / TILE) + j) for q in main[::20] for i in range(-3, 4) for j in range(-3, 4)}
for x, y in ground:
    poly([(x * TILE, y * TILE, -.15), ((x + 1) * TILE, y * TILE, -.15), ((x + 1) * TILE, (y + 1) * TILE, -.15), (x * TILE, (y + 1) * TILE, -.15)], '241B40')

# ---------------------------------------------------------------- export
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
def rgb(c): return tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)
mats = [bpy.data.materials.new(n_) for n_ in ('Base', 'Emissive')]
tris = 0
for (x, y), (v, f, col, slot) in tiles.items():
    me = bpy.data.meshes.new('tile')
    me.from_pydata(v, [], f)
    for mat in mats: me.materials.append(mat)
    me.polygons.foreach_set('material_index', slot)
    layer = me.color_attributes.new(name='Col', type='BYTE_COLOR', domain='CORNER')
    flat = []
    for face, c in zip(f, col): flat.extend(rgb(c) * len(face))
    layer.data.foreach_set('color', flat)
    me.update()
    tris += sum(len(face) - 2 for face in f)
    o = bpy.data.objects.new(f'tile_{x}_{y}', me)
    scene.collection.objects.link(o)
for i in (0, 100, 200):
    o = bpy.data.objects.new(f'rl_check_{i}', None); o.location = v3(main[i], 0); scene.collection.objects.link(o)

keys = ('id', 'entryMeters', 'exitMeters', 'lengthMeters')
layout = dict(lapMeters=round(LAP, 2), shortcuts=[{k: c[k] for k in keys} for c in cuts])
(out / 'layout.json').write_text(json.dumps(layout, indent=2) + '\n')
(out / 'racing-line.json').write_text(json.dumps(dict(closed=True, lengthMeters=LAP, points=[[p.x, p.y, 0] for p in main],
    shortcuts=[{k: c[k] for k in (*keys, 'gateMeters', 'points')} for c in cuts])))
meta = dict(id='track-furnace', revision='v4', role='race environment', triangles=tris, tiles=len(tiles), lapMeters=round(LAP, 2),
            shortcuts=len(cuts), tunnels=len(tunnels), materials=['Base', 'Emissive'], provenance='Generated by build.py; palette and props from v3')
(src / 'meta.json').write_text(json.dumps(meta, indent=2) + '\n')
print('META', meta)
for c in cuts: print('CUT', {k: c[k] for k in (*keys, 'gateMeters')})

# The promises Unity and the app rely on.
assert tris < 260_000
previous = 0
for c in cuts:
    assert c['entryMeters'] >= previous and c['exitMeters'] > c['entryMeters'], c['id']
    previous = c['exitMeters']
    assert c['lengthMeters'] < c['exitMeters'] - c['entryMeters'], c['id']
    for q, m in ((c['points'][0], c['entryMeters']), (c['points'][-1], c['exitMeters'])):
        p, d = at(m)
        assert (p + right(d) * DOG - Vector(q[:2])).length < .1, c['id']

bpy.ops.export_scene.fbx(filepath=str(out / 'track.fbx'), axis_forward='-Z', axis_up='Y', apply_unit_scale=True,
                         apply_scale_options='FBX_SCALE_UNITS', bake_space_transform=True, mesh_smooth_type='FACE', use_mesh_modifiers=True)

# ---------------------------------------------------------------- previews: whole lap, and one fork from above
scene.render.engine = 'BLENDER_WORKBENCH'
scene.view_settings.view_transform = 'Standard'
scene.display.shading.light = 'FLAT'
scene.display.shading.color_type = 'VERTEX'
scene.world = bpy.data.worlds.new('Night')
cam = bpy.data.objects.new('Lens', bpy.data.cameras.new('Lens'))
scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.clip_end = 5000
xs, ys = [p.x for p in main], [p.y for p in main]
fork = Vector(cuts[0]['points'][len(cuts[0]['points']) // 2][:2])
for name, centre, scale, res in (('preview', Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)), max(max(xs) - min(xs), max(ys) - min(ys)) + 200, 2000), ('fork', fork, 330, 1400)):
    cam.location = (centre.x, centre.y, 1000); cam.rotation_euler = (0, 0, 0)
    cam.data.ortho_scale = scale
    scene.render.resolution_x = scene.render.resolution_y = res
    scene.render.filepath = str(src / f'{name}.png')
    bpy.ops.render.render(write_still=True)
print('DONE')
