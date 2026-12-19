"""Violet Heights v1: an 8 km skyway over the rooftops, between angular towers, with the streets far below.

Run: /Applications/Blender.app/Contents/MacOS/Blender --background --python build.py
Follows DESIGN_SYSTEM.md (violet #AC8AFF, rooftops and angular towers) and the skyline in
assets/source/neon-alley-v1/scene-neon.png: dark slabs, lit edges, few but bright signs.
"""
import math, random, sys
from collections import defaultdict
from pathlib import Path
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'track-kit'))
from kit import DECK, ROAD, TILE, Sky, Track, right, v3

random.seed(37)
ROADC, SEAM, CURB, INK = '3A2468', '7C5CFF', 'AC8AFF', '1B1036'
VIOLET, PINK, CYAN, WHITE, GOLD, ICE = 'AC8AFF', 'F477DC', '54DDF0', 'F5F0FA', 'FFE595', 'CDB8FF'
WALLS, ROOFS = ['2E1E5C', '38246E', '281B52', '412A78'], ['56409A', '4A378A', '634AA8']
STREET = -46.0  # the city floor
UP = (0, 0, 1)

corners = []
for k in range(14):  # a jagged crown: sharper points than Blue Hour's harbor
    a = 2 * math.pi * k / 14 + random.uniform(-.04, .04)
    r = (1230 if k % 2 == 0 else 885) + random.uniform(-40, 40)
    corners.append(Vector((math.cos(a) * 1.12, math.sin(a) * .92)) * r)
t = Track(__file__, corners, radii=(60, 85), themes=['skybridge', 'rooftop-run', 'crane-ramp'], peaks=[5, 3.5, 11], start_to_fork=60)

# ---------------------------------------------------------------- skyway: slab, glass wall, lit seams
for a, da, b, db in t.segments():
    t.ribbon(a, da, b, db, -ROAD, ROAD, 0, 0, ROADC)
    for s in (-1, 1):
        t.ribbon(a, da, b, db, *sorted((s * ROAD, s * 7.2)), -.07, -.07, '4E3888')
        e0, e1, n = a + right(da) * s * 7.2, b + right(db) * s * 7.2, right(da) * s
        t.facing([v3(e0, -2.2), v3(e1, -2.2), v3(e1, -.07), v3(e0, -.07)], n, INK)
t.curb(5.3, 5.75, CURB)
for m in range(0, int(t.lap), 12):  # chevron seams point down the road: the cue for speed
    (p, d), (q, e) = t.at(m), t.at(m + 2.6)
    for s in (-1, 1):
        w = right(d) * s
        t.facing([v3(q, .03), v3(q - d * .28, .03), v3(p + w * 5.2 - d * .28, .03), v3(p + w * 5.2, .03)], UP, SEAM, True)
for m in range(0, int(t.lap), 9): t.ribbon(*t.at(m + 4), *t.at(m + 6.5), -.1, .1, .04, .04, 'CDB8FF')
def near_fork(p, gap=1.5): return t.off_lane(p)[0] < DECK + gap
for k in range(int(t.lap / 6)):
    (a, da), (b, db) = t.at(k * 6), t.at(k * 6 + 6)
    for s in (-1, 1):
        qa, qb = a + right(da) * s * 6.9, b + right(db) * s * 6.9
        if near_fork(qa) or near_fork(qb): continue
        t.facing([v3(qa, .95), v3(qb, .95), v3(qb, 1.07), v3(qa, 1.07)], -right(da) * s, VIOLET if s > 0 else CYAN, True)
        t.box(qa, da, .16, .16, 0, 1.1, INK)
for m in range(0, int(t.lap), 70):  # pylons down to the street
    p, d = t.at(m)
    t.box(p, d, 2.4, 5, STREET, -2.2, INK)

# ---------------------------------------------------------------- Shortcuts
surface = ['3B5AA8', '5A4398', '6B3A86']
for c in t.cuts:
    P, Z, D, theme = c['P'], c['Z'], c['D'], c['theme']
    beat = [CYAN, GOLD, PINK][theme]
    for i in range(len(P) - 1):
        za, zb, seg = Z[i] - .05, Z[i + 1] - .05, (P[i], D[i], P[i + 1], D[i + 1])
        t.ribbon(*seg, -DECK, DECK, za, zb, surface[theme])
        clear = c['lo'] < i < c['hi']
        if clear and i % 3 == 0:
            n = P[i] + D[i] * .35
            t.ribbon(P[i], D[i], n, D[i], -3, 3, Z[i] + .03, Z[i] + .03, beat, True)
        for s in (-1, 1):
            r = right(D[i]) * s
            e0, e1 = P[i] + r * DECK, P[i + 1] + right(D[i + 1]) * s * DECK
            if t.outside_road(c, i, s): t.ribbon(*seg, *sorted((s * 3.2, s * 3.5)), za + .07, zb + .07, CURB, True)
            if t.off_main(e0) > 7.2: t.facing([v3(e0, za - .9), v3(e1, zb - .9), v3(e1, zb), v3(e0, za)], r, INK)
            if c['lo'] + 3 < i < c['hi'] - 3:
                t.facing([v3(e0, Z[i] + .95), v3(e1, Z[i + 1] + .95), v3(e1, Z[i + 1] + 1.07), v3(e0, Z[i] + 1.07)], -r, beat, True)
                if i % 3 == 0: t.box(e0, D[i], .16, .16, Z[i], Z[i] + 1.1, INK)
        if clear and i % 22 == 0: t.box(P[i], D[i], 1.6, 2.6, STREET, Z[i] - .95, INK)
        if theme == 0 and c['lo'] + 8 < i < c['hi'] - 8 and i % 9 == 0:  # skybridge ribs
            for s in (-1, 1): t.box(P[i] + right(D[i]) * s * 4, D[i], .35, .35, Z[i] - 1, Z[i] + 5.2, INK)
            t.box(P[i], D[i], .35, 8.4, Z[i] + 5.2, Z[i] + 5.5, CYAN, True)
    if theme == 2:  # the crane that gives the ramp its name
        i = (c['lo'] + c['hi']) // 2
        q = P[i] + right(D[i]) * c['side'] * 8.5
        if t.off_main(q) > 12:
            t.box(q, D[i], 1.6, 1.6, STREET, Z[i] + 17, GOLD); t.box(q - right(D[i]) * c['side'] * 6, D[i], 1.2, 22, Z[i] + 17, Z[i] + 18.2, GOLD)
            t.box(q - right(D[i]) * c['side'] * 16.6, D[i], .7, .7, Z[i] + 16.2, Z[i] + 17, PINK, True)
    t.ramp_chevrons(c, GOLD)
    t.fork_sign(c, INK, PINK, base=-2)
    g = c['lo'] + 6
    for s in (-1, 1):  # an angular gate: two leaning posts under a beam
        t.box(P[g] + right(D[g]) * s * 4.2, D[g], .6, .6, -2, Z[g] + 6, '5E3FA8')
    t.box(P[g], D[g], .7, 9.4, Z[g] + 5.8, Z[g] + 6.3, beat, True)
    t.box(P[g], D[g], .7, 6, Z[g] + 6.8, Z[g] + 7.2, beat, True)

# ---------------------------------------------------------------- bend boards
for c in t.corners:
    s = 1 if c['turn'] > 0 else -1
    m0, run = t.locate(c['corner'] - c['din'] * c['t']), abs(c['turn']) * c['r']
    for k in range(int(run // 12) + 1):
        p, d = t.at(m0 + k * 12)
        q = p + right(d) * s * 8
        if t.off_lane(q)[0] < 6: continue
        t.box(q, d, .2, 2.8, 1.4, 3.8, INK)
        t.arrow(q - d * .14, right(d) * -s, -d, 2.6, .85, PINK)

# ---------------------------------------------------------------- buildings
taken = defaultdict(list)
def free(p, r, margin=2):
    if not t.clear(p, r + margin): return False
    gx, gy = int(p.x // 40), int(p.y // 40)
    for x in range(gx - 1, gx + 2):
        for y in range(gy - 1, gy + 2):
            if any((p - q).length < r + w for q, w in taken[(x, y)]): return False
    taken[(gx, gy)].append((p, r))
    return True

def face(p, d, out, half, x, z, w, h, color):
    """A lit panel on the wall of a block, seen from `out`."""
    o = p + out * (half + .07)
    t.facing([v3(o + d * (x - w / 2), z), v3(o + d * (x + w / 2), z), v3(o + d * (x + w / 2), z + h), v3(o + d * (x - w / 2), z + h)], out, color, True)

def slanted(p, d, out, w, depth, z0, low, high, color, edge):
    """A tower cut off at an angle, highest on one side, with its edges lit."""
    q = [(p + d * i * w / 2 + out * j * depth / 2, low if i < 0 else high) for i, j in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    t.facing([v3(x, z) for x, z in q], UP, '6B4FB8')
    for k in range(4):
        (a, za), (b, zb) = q[k], q[(k + 1) % 4]
        t.facing([v3(a, z0), v3(b, z0), v3(b, zb), v3(a, za)], (a + b) / 2 - p, color)
    o = out * .08
    (a, za), (b, zb) = q[0], q[1]
    t.facing([v3(a + o, za - .5), v3(b + o, zb - .5), v3(b + o, zb), v3(a + o, za)], out, edge, True)  # roof line
    for (x, z), s in ((q[0], 1), (q[1], -1)):                                                            # corners
        t.facing([v3(x + o, -3), v3(x + o + d * s * .4, -3), v3(x + o + d * s * .4, z), v3(x + o, z)], out, edge, True)

def roof(p, d, out, w, depth, z):
    """A rooftop just below the road: ledge, and something a Dog would notice."""
    wall, top = random.choice(WALLS), random.choice(ROOFS)
    t.box(p, d, w, depth, STREET, z, wall)
    t.box(p, d, w - 1, depth - 1, z, z + .05, top)
    for s in (-1, 1): t.box(p + d * s * (w / 2 - .2), d, .4, depth, z, z + .7, '7A5CC4')
    for s in (-1, 1): t.box(p + out * s * (depth / 2 - .2), d, w, .4, z, z + .7, '7A5CC4')
    kind = random.choice(['tank', 'helipad', 'units', 'garden', 'sign', 'sign', 'units'])
    if kind == 'tank':
        for i in (-1, 1):
            for j in (-1, 1): t.box(p + d * i * 1.2 + out * j * 1.2, d, .25, .25, z, z + 2.2, INK)
        t.tower(p, 2.1, z + 2.2, z + 5, '8A5A86'); t.tower(p, 2.4, z + 5, z + 6.6, '5B3A72', top=.2)
        t.tower(p, 2.16, z + 3.3, z + 3.6, PINK, True)
    elif kind == 'helipad':
        r = min(w, depth) * .36
        for k in range(14):
            a, b = 2 * math.pi * k / 14, 2 * math.pi * (k + 1) / 14
            ring = lambda x, y: v3(p + Vector((math.cos(x), math.sin(x))) * y, z + .09)
            t.facing([ring(a, r), ring(b, r), ring(b, r - .35), ring(a, r - .35)], UP, CYAN, True)
        for s in (-1, 1): t.ribbon(p - d * 1.3 + right(d) * s, d, p + d * 1.3 + right(d) * s, d, -.2, .2, z + .09, z + .09, WHITE, True)
        t.ribbon(p - d * .2, d, p + d * .2, d, -1, 1, z + .09, z + .09, WHITE, True)
    elif kind == 'units':
        for _ in range(3):
            q = p + d * random.uniform(-.3, .3) * w + out * random.uniform(-.3, .3) * depth
            t.box(q, d, 2, 1.6, z, z + 1.5, '8A86B5'); t.tower(q, .55, z + 1.5, z + 1.6, INK, sides=8)
    elif kind == 'garden':
        for _ in range(4):
            q, s = p + d * random.uniform(-.32, .32) * w + out * random.uniform(-.32, .32) * depth, random.uniform(.8, 1.3)
            t.tower(q, .2, z, z + 1.5 * s, '3A2350', sides=5); t.tower(q, 1.3 * s, z + 1.3 * s, z + 3.2 * s, '2A6F7A', sides=6, top=.5 * s)
    else:  # a blank neon billboard on legs
        color, h = random.choice([PINK, CYAN, VIOLET, GOLD]), random.uniform(3, 5)
        q = p - out * (depth * .25)
        for s in (-1, 1): t.box(q + d * s * w * .28, d, .25, .25, z, z + 2, INK)
        t.box(q, d, w * .72, .3, z + 2, z + 2 + h, INK)
        for dz in (0, h - .25): face(q, d, out, .15, 0, z + 2 + dz, w * .72, .25, color)
        for dx in (-1, 1): face(q, d, out, .15, dx * (w * .36 - .13), z + 2, .25, h, color)
        sides = random.choice([3, 4, 6])
        for k in range(sides):  # an abstract badge: pictures, not words
            a, b = 2 * math.pi * k / sides + .5, 2 * math.pi * (k + 1) / sides + .5
            at = lambda x, y: v3(q + out * .24 + d * math.cos(x) * y, z + 2 + h / 2 + math.sin(x) * y)
            t.facing([at(a, h * .33), at(b, h * .33), at(b, h * .2), at(a, h * .2)], out, color, True)

def tower(p, d, out, w, depth, high):
    edge, lit = random.choice([VIOLET, VIOLET, CYAN, PINK]), random.choice([ICE, VIOLET, 'FFC872'])
    low = high * random.uniform(.68, .88)
    slanted(p, d, out, w, depth, STREET, low, high, random.choice(WALLS), edge)
    if random.random() < .35:  # one bright stripe up the front
        face(p, d, out, depth / 2, 0, -3, .7, low - 2, edge)
    else:
        for z in range(-4, int(low) - 4, 4):
            for x in (-.28, 0, .28):
                if random.random() < .45: face(p, d, out, depth / 2, x * w, z, w * .18, 1.4, lit)
    # The side the rider sees coming: a lit roof line and corner, and windows or a tall sign.
    face(p, out, -d, w / 2, 0, low - .5, depth, .5, edge)
    face(p, out, -d, w / 2, depth / 2 - .2, -3, .4, low + 3, edge)
    if random.random() < .25:
        sign = random.choice([PINK, CYAN, VIOLET])
        for dx in (-1.6, 1.6): face(p, out, -d, w / 2, dx, low * .25, .35, low * .55, sign)
        for dz in (.25, .4, .55, .8): face(p, out, -d, w / 2, 0, low * dz, 3.5, .35, sign)
    else:
        for z in range(-2, int(low) - 3, 4):
            for x in (-.28, 0, .28):
                if random.random() < .5: face(p, out, -d, w / 2, x * depth, z, depth * .18, 1.4, lit)
    if random.random() < .3:
        q = p + d * w * .42
        t.box(q, d, .3, .3, high - 1.5, high + 9, INK); t.box(q, d, .6, .6, high + 9, high + 9.6, PINK, True)

for s in (-1, 1):
    m = 0.0
    while m < t.lap:
        p, d = t.at(m)
        r = right(d) * s
        w, depth = random.uniform(13, 20), random.uniform(13, 18)
        if random.random() < .68:
            q = p + r * (9.5 + depth / 2 + random.uniform(0, 4))
            if free(q, math.hypot(w, depth) / 2 - 2.5, margin=.8): roof(q, d, -r, w, depth, random.uniform(-7, -2.2))
        else:
            q = p + r * (10 + depth / 2)
            if free(q, math.hypot(w, depth) / 2 - 2, margin=1): tower(q, d, -r, w * .75, depth * .8, random.uniform(16, 44))
        if random.random() < .62:
            q = p + r * random.uniform(40, 72)
            if free(q, 10): tower(q, d, -r, random.uniform(13, 20), 14, random.uniform(22, 74))
        m += w + random.uniform(2, 9)

# ---------------------------------------------------------------- over the road: angular arches and the start gate
def arch(m, color, high=8.5):
    p, d = t.at(m)
    r = right(d)
    for s in (-1, 1):
        a, b = p + r * s * 8.2, p + r * s * 5
        t.box(a, d, .8, .8, -2.2, high * .62, INK)
        for n in (d, -d):  # the slanted shoulder
            o = n * .3
            t.facing([v3(a + o, high * .62), v3(b + o, high), v3(b + o, high + .55), v3(a + o, high * .62 + .75)], n, color, True)
    t.box(p, d, .6, 10, high, high + .55, color, True)
m = 60.0
while m < t.lap - 60:
    if t.open_road(m, 8): arch(m, random.choice([VIOLET, VIOLET, CYAN, PINK])); m += 72
    else: m += 9
arch(6, WHITE, 9.5)
p, d = t.at(5)
for i in range(12):
    for j in range(2):
        if (i + j) % 2: t.ribbon(p + d * j, d, p + d * (j + 1), d, i - 6, i - 5, .05, .05, WHITE)

# ---------------------------------------------------------------- the street grid, far below
for x, y in {(math.floor(q.x / TILE) + i, math.floor(q.y / TILE) + j) for q in t.main[::20] for i in range(-3, 4) for j in range(-3, 4)}:
    x0, y0 = x * TILE, y * TILE
    t.poly([(x0, y0, STREET), (x0 + TILE, y0, STREET), (x0 + TILE, y0 + TILE, STREET), (x0, y0 + TILE, STREET)], '1C1142')
    for k in range(2):
        u, color = k * 60 + 30, [PINK, '7C5CFF', 'FFB066', '7C5CFF', PINK][(x * 2 + k) % 5]  # one color per street
        t.poly([(x0 + u - .8, y0, STREET + .1), (x0 + u + .8, y0, STREET + .1), (x0 + u + .8, y0 + TILE, STREET + .1), (x0 + u - .8, y0 + TILE, STREET + .1)], color, True)
        t.poly([(x0, y0 + u - .8, STREET + .2), (x0 + TILE, y0 + u - .8, STREET + .2), (x0 + TILE, y0 + u + .8, STREET + .2), (x0, y0 + u + .8, STREET + .2)], '7C5CFF', True)

# ---------------------------------------------------------------- sky: slanted towers, a big moon, stars
sky = Sky([(-30, '2A1A5E'), (-4, '4A2F9A'), (1, '5233A6'), (5, '462C98'), (10, '382484'), (18, '2A1C6C'), (30, '1F1556'), (50, '160F42'), (90, '160F42')])
moon = (150, 24)
sky.disc(*moon, 7.4, '6B4BC8', .962, 32); sky.disc(*moon, 5.6, 'E9DDFF', .958, 32)
for dx, dy, r in ((-1.8, 1.4, 1.1), (1.9, -.8, 1.5), (.2, -2.8, .8), (2.2, 2.4, .6)): sky.disc(moon[0] + dx, moon[1] + dy, r, 'C9B4F5', .954, 14)
for layer, (body, edge, top) in enumerate((('47309A', '7C5CE0', 13), ('35237C', 'AC8AFF', 19))):
    az = 0.0
    while az < 360:
        w, h = random.uniform(1.8, 5.5), random.uniform(2, top) * random.uniform(.45, 1)
        cut, depth = h * random.uniform(.62, .95), .985 - layer * .012
        a, b = (cut, h) if random.random() < .5 else (h, cut)
        sky.inward([(az, -8), (az + w, -8), (az + w, b), (az, a)], body, depth)
        if h > 5: sky.inward([(az, a - .22), (az + w, b - .22), (az + w, b), (az, a)], edge, depth - .004)
        if layer:
            for z in range(0, int(cut)):
                if random.random() < .4: sky.inward([(az + w * .25, z), (az + w * .7, z), (az + w * .7, z + .2), (az + w * .25, z + .2)], '9B7BF0', depth - .004)
        az += w + random.uniform(.1, 2.2)
for _ in range(220): sky.disc(random.uniform(0, 360), random.uniform(14, 78), random.uniform(.06, .18), random.choice(['B9A4F5', 'F5F0FA', 'F4B8EC']), sides=4)

t.save(sky, 'Generated by build.py from DESIGN_SYSTEM.md (VO2 Max, Violet Heights)')
