"""Blue Hour v1: an 8 km road around a harbor. Water on the left, shops on the right, the city far across the bay.

Run: /Applications/Blender.app/Contents/MacOS/Blender --background --python build.py
Follows the approved scene in assets/source/neon-alley-v1/scene-canal.png: bright signs close by, a soft blue
skyline, and reflections only under the lights that make them.
"""
import math, random, sys
from collections import defaultdict
from pathlib import Path
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'track-kit'))
from kit import DECK, ROAD, TILE, Sky, Track, right, v3

random.seed(23)
ROADC, GRID, CURB, RAIL, LAMP = '371A56', '3F7BFF', '54DDF0', '1E1238', 'FFC872'
WATER, RIPPLE, LAND, QUAY = '161A66', '26329A', '24184A', '4A3578'
PINK, CYAN, WARM, GOLD, LEAF = 'FF5FD2', '54DDF0', 'FFB066', 'FFE595', '1F5568'
SEA = -1.4

corners = []
for k in range(16):  # a rounded star: headlands (even) reach out, coves (odd) come back in
    a = 2 * math.pi * k / 16 + random.uniform(-.035, .035)
    r = (1250 if k % 2 == 0 else 955) + random.uniform(-45, 45)
    corners.append(Vector((math.cos(a), math.sin(a))) * r)
t = Track(__file__, corners, radii=(88, 120), themes=['boardwalk', 'fish-market', 'footbridge'], peaks=[3.5, 3, 9], start_to_fork=110)

# ---------------------------------------------------------------- road, quay and railing
for a, da, b, db in t.segments():
    t.ribbon(a, da, b, db, -ROAD, ROAD, 0, 0, ROADC)
    t.ribbon(a, da, b, db, -7.6, -ROAD, -.07, -.07, QUAY)
    t.ribbon(a, da, b, db, ROAD, 9.5, -.07, -.07, QUAY)
    t.ribbon(a, da, b, db, 9.5, 85, -.1, -.1, LAND)
    q0, q1 = a - right(da) * 7.6, b - right(db) * 7.6
    t.facing([v3(q0, SEA), v3(q1, SEA), v3(q1, -.07), v3(q0, -.07)], -right(da), '2C1D55')
t.curb(5.4, 5.75, CURB)
for m in range(0, int(t.lap), 10):  # the glowing street grid from the reference, and the best cue for speed
    t.ribbon(*t.at(m), *t.at(m + .22), -5.4, 5.4, .03, .03, GRID, True)
for m in range(0, int(t.lap), 9):
    t.ribbon(*t.at(m + 3), *t.at(m + 6), -.1, .1, .035, .035, 'B9ACC9')
def near_fork(p, gap=1.5): return t.off_lane(p)[0] < DECK + gap
for k in range(int(t.lap / 7.5)):
    (a, da), (b, db) = t.at(k * 7.5), t.at(k * 7.5 + 7.5)
    qa, qb = a - right(da) * 7.1, b - right(db) * 7.1
    if near_fork(qa) or near_fork(qb): continue
    for z in (.55, 1.0):
        t.facing([v3(qa, z), v3(qb, z), v3(qb, z + .1), v3(qa, z + .1)], right(da), RAIL)
        t.facing([v3(qa, z + .1), v3(qb, z + .1), v3(qb - right(db) * .12, z + .1), v3(qa - right(da) * .12, z + .1)], (0, 0, 1), '4A3578')
    lamp = k % 2 == 0
    t.box(qa, da, .5 if lamp else .18, .5 if lamp else .18, 0, 1.45 if lamp else 1.1, RAIL)
    if lamp: t.box(qa, da, .54, .54, .85, 1.2, LAMP, True)

# ---------------------------------------------------------------- Shortcuts: boardwalks on piles over the water
deck_color = ['6A4A63', '473A78', '54407F']
for c in t.cuts:
    P, Z, D = c['P'], c['Z'], c['D']
    for i in range(len(P) - 1):
        za, zb = Z[i] - .05, Z[i + 1] - .05
        seg = (P[i], D[i], P[i + 1], D[i + 1])
        plank = deck_color[c['theme']] if i % 2 else {'6A4A63': '5C3F59', '473A78': '3F336D', '54407F': '4B3873'}[deck_color[c['theme']]]
        t.ribbon(*seg, -DECK, DECK, za, zb, plank)
        clear = c['lo'] < i < c['hi']
        if clear and i % 3 == 0:  # lit slats: a beat to pedal to
            n = P[i] + D[i] * .35
            t.ribbon(P[i], D[i], n, D[i], -3, 3, Z[i] + .03, Z[i] + .03, [GOLD, PINK, CYAN][c['theme']], True)
        for s in (-1, 1):
            r = right(D[i]) * s
            if t.outside_road(c, i, s): t.ribbon(*seg, *sorted((s * 3.2, s * 3.5)), za + .07, zb + .07, CURB, True)
            e0, e1 = P[i] + r * DECK, P[i + 1] + right(D[i + 1]) * s * DECK
            if t.off_main(e0) > 7.4:
                t.facing([v3(e0, za - .5), v3(e1, zb - .5), v3(e1, zb), v3(e0, za)], r, '2C1D55')
                if i % 5 == 0: t.box(P[i] + r * 3.1, D[i], .45, .45, SEA, za - .05, RAIL)
            if clear and c['lo'] + 3 < i < c['hi'] - 3:
                t.facing([v3(e0, Z[i] + .95), v3(e1, Z[i + 1] + .95), v3(e1, Z[i + 1] + 1.07), v3(e0, Z[i] + 1.07)], -r, RAIL)
                if i % 4 == 0:
                    t.box(e0, D[i], .2, .2, Z[i], Z[i] + 2.6 if i % 8 == 0 else Z[i] + 1.05, RAIL)
                    if i % 8 == 0: t.box(e0, D[i], .5, .5, Z[i] + 2.6, Z[i] + 3.1, [WARM, PINK, CYAN][c['theme']], True)
    t.ramp_chevrons(c, GOLD)
    t.fork_sign(c, RAIL, CYAN, base=SEA)
    g = c['lo'] + 6
    for s in (-1, 1): t.box(P[g] + right(D[g]) * s * 4.1, D[g], .6, .6, SEA, Z[g] + 5.6, '5B2C7A')
    t.box(P[g], D[g], .7, 10, Z[g] + 5.6, Z[g] + 6.1, PINK, True)  # a gate with a second, wider beam on top
    t.box(P[g], D[g], .8, 11.5, Z[g] + 6.6, Z[g] + 7.1, PINK, True)

# ---------------------------------------------------------------- bend boards
for c in t.corners:
    s = 1 if c['turn'] > 0 else -1
    m0, run = t.locate(c['corner'] - c['din'] * c['t']), abs(c['turn']) * c['r']
    for k in range(int(run // 14) + 1):
        p, d = t.at(m0 + k * 14)
        q = p + right(d) * s * 8.4
        if t.off_lane(q)[0] < 6: continue
        t.box(q, d, .2, 2.8, 1.5, 3.7, RAIL)
        t.arrow(q - d * .14, right(d) * -s, -d, 2.6, .8, PINK)

# ---------------------------------------------------------------- shops
taken = defaultdict(list)
def free(p, r, margin=3):
    if not t.clear(p, r + margin): return False
    gx, gy = int(p.x // 40), int(p.y // 40)
    for x in range(gx - 1, gx + 2):
        for y in range(gy - 1, gy + 2):
            if any((p - q).length < r + w for q, w in taken[(x, y)]): return False
    taken[(gx, gy)].append((p, r))
    return True

class Front:
    """A wall to draw on: x runs along it, z up, seen from `out`."""
    def __init__(self, origin, along, out): self.o, self.a, self.n = origin, along, out
    def pt(self, x, z, off=.08): return v3(self.o + self.a * x + self.n * off, z)
    def rect(self, x, z, w, h, color, lit=True, off=.08):
        t.facing([self.pt(x - w / 2, z, off), self.pt(x + w / 2, z, off), self.pt(x + w / 2, z + h, off), self.pt(x - w / 2, z + h, off)], self.n, color, lit)
    def blob(self, x, z, w, h, color, sides=10, off=.16):
        t.facing([self.pt(x + w * math.cos(2 * math.pi * k / sides), z + h * math.sin(2 * math.pi * k / sides), off) for k in range(sides)], self.n, color, True)
    def shape(self, x, z, pts, color, off=.16): t.facing([self.pt(x + a, z + b, off) for a, b in pts], self.n, color, True)

def sign(f, x, z, kind):
    """Pictures, not words: fish, coffee, paw, ice cream, bone."""
    if kind == 'fish':
        f.blob(x + .3, z, 1.3, .62, CYAN); f.shape(x - 1.35, z, [(.5, 0), (-.5, .6), (-.5, -.6)], CYAN); f.blob(x + .9, z + .15, .13, .13, RAIL, 6, .2)
    elif kind == 'coffee':
        f.rect(x, z - .7, 1.5, 1.1, PINK, off=.16); f.rect(x + .95, z - .45, .5, .2, PINK, off=.16); f.rect(x + 1.1, z - .45, .2, .65, PINK, off=.16)
        for k in (-.4, 0, .4): f.rect(x + k, z + .6, .13, .5, PINK, off=.16)
    elif kind == 'paw':
        f.blob(x, z - .25, .62, .5, CYAN)
        for a, b in ((-.75, .3), (-.28, .75), (.28, .75), (.75, .3)): f.blob(x + a, z + b, .22, .28, CYAN, 7)
    elif kind == 'ice':
        f.shape(x, z - .5, [(-.5, .3), (0, -1), (.5, .3)], GOLD); f.blob(x, z + .25, .62, .55, PINK); f.blob(x, z + .95, .42, .38, PINK)
    else:
        f.rect(x, z - .18, 1.6, .36, GOLD, off=.16)
        for a in (-.8, .8):
            for b in (-.22, .22): f.blob(x + a, z + b, .32, .3, GOLD, 8)

def shop(p, d, facing, w, depth, h, base=0.0):
    out = facing
    along = right(out) * -1
    wall = random.choice(['5A3B85', '4A3378', '6A3F86', '43367F'])
    t.box(p, along, w, depth, base, h, wall)
    t.box(p, along, w + .8, depth + .8, h, h + .45, random.choice(['7A4A9E', '5B55B0']))
    if random.random() < .5: t.box(p + along * w * random.uniform(-.25, .25), along, 2, 1.8, h + .45, h + 1.7, '8A86B5')
    f = Front(p + out * depth / 2, along, out)
    trim = random.choice([PINK, CYAN])
    f.rect(0, base + .5, w * .84, 2.2, WARM)                       # lit shop window
    for x in (-w * .2, w * .06, w * .3): f.rect(x, base + .5, .16, 2.2, wall, False, .12)
    f.rect(-w * .05, base + .5, w * .5, .7, 'C9634F', False, .12)  # goods on the sill
    stripes = max(5, int(w / 1.6))
    for k in range(stripes):                                       # striped awning
        x0, x1 = (k / stripes - .5) * w * .94, ((k + 1) / stripes - .5) * w * .94
        t.facing([f.pt(x0, base + 3.7, .1), f.pt(x1, base + 3.7, .1), f.pt(x1, base + 2.9, 1.7), f.pt(x0, base + 2.9, 1.7)], (*out, 1.2),
                 (trim if k % 2 else 'E9DDF5'), False)
    t.facing([f.pt(-w * .47, base + 2.72, 1.72), f.pt(w * .47, base + 2.72, 1.72), f.pt(w * .47, base + 2.92, 1.72), f.pt(-w * .47, base + 2.92, 1.72)], out, trim, True)
    f.rect(0, base + 4.0, w * .5, 2.1, '2A1A4C', False)
    sign(f, 0, base + 5.0, random.choice(['fish', 'coffee', 'paw', 'ice', 'bone']))
    for z in range(int(base + 7), int(h - 1), 3):
        for x in (-w * .3, 0, w * .3):
            if random.random() < .6: f.rect(x, z, 1.7, 1.3, WARM)
    return trim

def reflections(p, out, w, colors, reach):
    """Broken streaks on the water, directly in front of the lights that cast them."""
    along = right(out) * -1
    for k in range(int(w * 1.1)):
        x, color, y = random.uniform(-w / 2, w / 2), random.choice(colors), .5
        while y < reach * random.uniform(.5, 1):
            l = random.uniform(.5, 1.6)
            a = p + along * x + out * y
            t.facing([v3(a - along * .35, SEA + .04), v3(a + along * .35, SEA + .04), v3(a + along * .3 + out * l, SEA + .04), v3(a - along * .3 + out * l, SEA + .04)], (0, 0, 1), color, True)
            y += l + random.uniform(.4, 1.5)

def tree(p, base, s):
    t.tower(p, .28 * s, base, base + 2.6 * s, '3A2350', sides=5)
    for dx, dy, dz, r in ((0, 0, 2.5, 2.3), (1.3, .6, 2.1, 1.6), (-1.2, -.7, 2.2, 1.7)):
        q = p + Vector((dx, dy)) * s
        t.tower(q, r * s * .75, base + dz * s, base + (dz + .7) * s, LEAF, sides=7, top=r * s)
        t.tower(q, r * s, base + (dz + .7) * s, base + (dz + 1.5) * s, '2A6F7A', sides=7, top=r * s * .45)

m = 0.0
while m < t.lap:  # town side
    p, d = t.at(m)
    w, depth, h = random.uniform(9, 15), random.uniform(8, 11), random.choice([7.5, 8, 10.5, 11.5, 14])
    q = p + right(d) * (11.5 + depth / 2)
    if random.random() < .8 and free(q, w / 2 + .3, margin=1.5): shop(q, d, -right(d), w, depth, h)
    elif free(p + right(d) * 13, 2.4): tree(p + right(d) * 13, 0, random.uniform(.9, 1.4))
    if random.random() < .6:
        q, h2, w2 = p + right(d) * random.uniform(36, 60), random.uniform(13, 30), random.uniform(11, 17)
        if free(q, 10):
            t.box(q, d, w2, 12, -.04, h2, random.choice(['33307A', '3B2F78', '2C2F72'])); t.box(q, d, w2 + .5, 12.5, h2, h2 + .5, '5B55B0')
            f = Front(q - right(d) * 6, d, -right(d))
            for z in range(4, int(h2) - 2, 4):
                for x in (-w2 * .3, 0, w2 * .3):
                    if random.random() < .5: f.rect(x, z, 1.8, 1.3, random.choice([WARM, '7FB2FF']))
    m += w + random.uniform(2, 7)

for m in range(0, int(t.lap), 10):  # water side: shops on stilts, boats and far ripples
    p, d = t.at(m)
    out = -right(d)
    if m % 60 == 0:
        q = p + out * random.uniform(34, 48)
        if free(q, 9, margin=6) and min(t.off_main(q + out * y) for y in (0, 12)) > 30:
            w = random.uniform(10, 15)
            t.box(q, d, w + 5, 13, -.6, -.1, QUAY)
            for i in (-1, 1):
                for j in (-1, 1): t.box(q + d * i * w * .5 + out * j * 5, d, .6, .6, SEA, -.6, RAIL)
            trim = shop(q + out * 1.5, d, -out, w, 8, random.choice([7.5, 8, 10.5]), base=-.1)
            t.box(q + d * (w / 2 + 2) - out * 5.8, d, .4, .4, -.1, 1.1, LAMP, True)
            reflections(q - out * 6.6, -out, w, [trim, WARM, WARM, PINK, CYAN], 16)
            tree(q + d * (w / 2 + 1.4) + out * 3, -.1, .8)
    elif m % 90 == 50:
        q = p + out * random.uniform(16, 26)
        if free(q, 3, margin=5):
            hull, n = random.choice(['7A3E86', '2F6FA8', 'B24A6B']), d
            t.box(q, n, 5.2, 1.9, SEA, SEA + .8, hull); t.box(q - n * .8, n, 1.8, 1.4, SEA + .8, SEA + 2.1, '8A86B5')
            t.box(q + n * 1.9, n, .12, .12, SEA + .8, SEA + 3.2, RAIL); t.box(q + n * 1.9, n, .4, .4, SEA + 3.2, SEA + 3.6, LAMP, True)
            reflections(q - out * 1, -out, 2.2, [LAMP], 6)
    for _ in range(2):
        q = p + out * random.uniform(11, 85)
        if t.clear(q, 3):
            l = random.uniform(2, 7)
            t.ribbon(q, d, q + d * l, d, -.09, .09, SEA + .03, SEA + .03, RIPPLE)

# ---------------------------------------------------------------- utility poles and sagging wires on the town side
previous = None
for m in range(0, int(t.lap), 34):
    p, d = t.at(m)
    q = p + right(d) * 9
    if near_fork(q, 2): previous = None; continue
    t.box(q, d, .3, .3, 0, 9, RAIL); t.box(q, d, .22, 2.4, 8.1, 8.35, RAIL); t.box(q + right(d) * .3, d, .6, .6, 6.2, 7.2, '4A3578')
    if previous:
        for off in (-1, 1):
            a, b = previous[0] + right(previous[1]) * off, q + right(d) * off
            pts = [(a.lerp(b, k / 5), 8.35 - 4.4 * (k / 5) * (1 - k / 5)) for k in range(6)]
            for (u, zu), (w, zw) in zip(pts, pts[1:]):
                for n in (right(d), -right(d)): t.facing([v3(u, zu), v3(w, zw), v3(w, zw + .07), v3(u, zu + .07)], n, '2C3F94')
    previous = (q, d)

# Lantern strings across the straights, and the start gate.
m = 40.0
while m < t.lap - 40:
    if not t.open_road(m, 6): m += 8; continue
    p, d = t.at(m)
    for s in (-1, 1): t.box(p + right(d) * s * 7.3, d, .28, .28, 0, 7.4, RAIL)
    pts = [(p + right(d) * 7.3 * (1 - k / 5), 7.3 - 1.7 * (1 - (1 - k / 5) ** 2)) for k in range(11)]
    for k, ((u, zu), (w, zw)) in enumerate(zip(pts, pts[1:])):
        for n in (d, -d): t.facing([v3(u, zu), v3(w, zw), v3(w, zw + .07), v3(u, zu + .07)], n, RAIL)
        if k: t.tower(u, .3, zu - .75, zu - .1, [LAMP, PINK, CYAN][k % 3], True, 6)
    m += 62
p, d = t.at(5)
for s in (-1, 1): t.box(p + right(d) * s * 7.2, d, 1, 1, 0, 8, '5B2C7A')
t.box(p, d, 1, 16, 8, 9, CYAN, True)
for i in range(12):
    for j in range(2):
        if (i + j) % 2: t.ribbon(p + d * j, d, p + d * (j + 1), d, i - 6, i - 5, .05, .05, 'F5F0FA')

sea = {(math.floor(q.x / TILE) + i, math.floor(q.y / TILE) + j) for q in t.main[::20] for i in range(-3, 4) for j in range(-3, 4)}
for x, y in sea:
    t.poly([(x * TILE, y * TILE, SEA), ((x + 1) * TILE, y * TILE, SEA), ((x + 1) * TILE, (y + 1) * TILE, SEA), (x * TILE, (y + 1) * TILE, SEA)], WATER)

# ---------------------------------------------------------------- sky: the soft city across the bay, clouds and a crescent moon
sky = Sky([(-30, WATER), (-.4, '3B55C8'), (3, '3048B8'), (7, '273AA4'), (12, '1E2C90'), (20, '17207A'), (34, '111863'), (55, '0D1250'), (90, '0D1250')])
for layer, (body, edge, top) in enumerate((('3650BC', '4C6AD6', 9), ('2B409F', '5C86EE', 14))):
    az = 0.0
    while az < 360:
        w, h, depth = random.uniform(1.6, 5), random.uniform(2, top) * random.uniform(.5, 1), .985 - layer * .012
        sky.inward([(az, -2), (az + w, -2), (az + w, h), (az, h)], body, depth)
        if h > 5:
            sky.inward([(az + w * .4, h), (az + w * .6, h), (az + w * .52, h + 2.4), (az + w * .48, h + 2.4)], body, depth)
            sky.inward([(az, 0), (az + .13, 0), (az + .13, h), (az, h)], edge, depth - .004)
        if layer:
            for z in range(1, int(h), 1):
                if random.random() < .5: sky.inward([(az + w * .25, z), (az + w * .7, z), (az + w * .7, z + .18), (az + w * .25, z + .18)], '6E95F0', depth - .004)
        if h > 8 and layer:  # saucer decks on the tallest towers
            sky.inward([(az - 1.4, h * .7), (az + w + 1.4, h * .7), (az + w + .6, h * .7 + .5), (az - .6, h * .7 + .5)], edge, depth - .006)
        az += w + random.uniform(.2, 2.4)
for _ in range(14):
    az, el, w = random.uniform(0, 360), random.uniform(16, 32), random.uniform(9, 20)
    sky.inward([(az, el), (az + w, el), (az + w * .8, el + .7), (az + w * .5, el + 1.5), (az + w * .2, el + .8)], '3A35A8', .965)
outer = [(205 + 3.4 * math.cos(math.radians(a)), 30 + 3.1 * math.sin(math.radians(a))) for a in range(-110, 111, 20)]
inner = [(203.6 + 2.5 * math.cos(math.radians(a)), 30.5 + 2.7 * math.sin(math.radians(a))) for a in range(-110, 111, 20)]
for o0, o1, i0, i1 in zip(outer, outer[1:], inner, inner[1:]): sky.inward([o0, o1, i1, i0], 'F5F0FA', .96)
for _ in range(160): sky.disc(random.uniform(0, 360), random.uniform(15, 75), random.uniform(.06, .17), random.choice(['8FA8F5', 'D8E2FF']), sides=4)

t.save(sky, 'Generated by build.py from the approved Blue Hour scene')
