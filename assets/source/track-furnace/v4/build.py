"""Furnace District v4: an 8 km loop whose Shortcuts peel off the side of the road like exit ramps.

Run: /Applications/Blender.app/Contents/MacOS/Blender --background --python build.py
Writes track.fbx, sky.fbx, racing-line.json (Unity) and layout.json (the app) to assets/runtime/track-furnace/v4.
Nothing here is hand-placed: edit the corner list or constants and re-run.
"""
import math, random, sys
from collections import defaultdict
from pathlib import Path
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'track-kit'))
from kit import DECK, ROAD, TILE, Sky, Track, right, v3

random.seed(11)
INK, WALL, BLUE, ROADC = '180F24', '352754', '50447F', '594572'
ORANGE, RED, CYAN, GOLD, GREEN, VIOLET, PINK = 'FFA45E', 'FF786A', '54DDF0', 'FFE595', '98FF38', 'AC8AFF', 'F477DC'

U = 480
grid = [(-1, 0), (2, 0), (2, 1), (3, 1), (3, 2), (2, 2), (2, 3), (1, 3), (1, 2), (0, 2), (0, 3), (-1, 3),
        (-1, 2), (-2, 2), (-2, 1), (-1, 1)]
corners = [Vector((x * U + random.uniform(-45, 45), y * U + random.uniform(-45, 45))) for x, y in grid]
t = Track(__file__, corners, radii=(62, 95), themes=['slag-bridge', 'pipe-climb', 'foundry-ramp'], peaks=[9, 8, 6.5], start_to_fork=300)

# ---------------------------------------------------------------- road
for seg in t.segments(): t.ribbon(*seg, -ROAD, ROAD, 0, 0, ROADC)
t.curb(5.35, 5.8, ORANGE)
for m in range(0, int(t.lap), 9):
    t.ribbon(*t.at(m), *t.at(m + 3), -.1, .1, .03, .03, 'B9ACC9')
# Posts whip past close to the road: the strongest cue for speed.
for m in range(0, int(t.lap), 12):
    p, d = t.at(m)
    for s in (-1, 1):
        q = p + right(d) * s * 7
        if t.off_lane(q)[0] < DECK + 1: continue
        t.box(q, d, .3, .3, 0, 1.1, INK)
        t.box(q, d, .34, .34, 1.1, 1.4, CYAN if s > 0 else PINK, True)

# ---------------------------------------------------------------- Shortcut decks
surface = ['50447F', '675481', '874457']
for c in t.cuts:
    P, Z, D = c['P'], c['Z'], c['D']
    span = c['hi'] - c['lo']
    h0, h1 = c['lo'] + round(span * .3), c['lo'] + round(span * .7)
    for i in range(len(P) - 1):
        # Just under the road surface, so the road hides the deck until it has peeled off the side.
        za, zb = Z[i] - .05, Z[i + 1] - .05
        args = (P[i], D[i], P[i + 1], D[i + 1])
        t.ribbon(*args, -DECK, DECK, za, zb, surface[c['theme']])
        if h0 <= i < h1:
            t.ribbon(*args, -3, 3, za + .05, zb + .05, [GREEN, INK, 'A34662'][c['theme']], c['theme'] == 0)
        for s in (-1, 1):
            edge = P[i] + right(D[i]) * s * DECK
            if t.outside_road(c, i, s):
                t.ribbon(*args, *sorted((s * 3.15, s * 3.5)), za + .07, zb + .07, CYAN, True)
            if max(Z[i], Z[i + 1]) > .05:
                q0, q1 = edge, P[i + 1] + right(D[i + 1]) * s * DECK
                q = [v3(q0, -.1), v3(q1, -.1), v3(q1, zb), v3(q0, za)]
                t.poly(q if s > 0 else q[::-1], WALL if i % 4 else INK)
        if c['lo'] + 4 < i < c['hi'] - 4 and i % 2 == 0:
            for s in (-1, 1):
                t.box(P[i] + right(D[i]) * s * 3.45, D[i], 2.2, .35, Z[i] - .1, Z[i] + .75, ORANGE if i % 4 else INK, bool(i % 4))
    t.ramp_chevrons(c, GOLD)
    for _ in range(46):
        i = random.randrange(h0, h1)
        q, r = P[i] + right(D[i]) * random.uniform(-2.7, 2.7), random.uniform(.12, .42)
        if c['theme'] == 1: t.box(q, D[i], random.uniform(.8, 2.4), .14, Z[i], Z[i] + .06, VIOLET, True)
        else: t.tower(q, r, Z[i] - .2, Z[i] + r * .7, ['CFFF85', '', random.choice([GOLD, ORANGE, INK])][c['theme']], True, 6)
    t.fork_sign(c, INK, ORANGE)
    g = c['lo']
    for s in (-1, 1):
        t.box(P[g + 6] + right(D[g + 6]) * s * 4.1, D[g + 6], .7, .7, 0, Z[g + 6] + 6, RED)
    t.box(P[g + 6], D[g + 6], .8, 9, Z[g + 6] + 5.6, Z[g + 6] + 6.6, [GREEN, VIOLET, RED][c['theme']], True)

# ---------------------------------------------------------------- corner boards on the outside of each bend
for c in t.corners:
    s = 1 if c['turn'] > 0 else -1
    m0 = t.locate(c['corner'] - c['din'] * c['t'])
    run = abs(c['turn']) * c['r']
    for k in range(int(run // 11) + 1):
        p, d = t.at(m0 + k * 11)
        q = p + right(d) * s * 9
        if t.off_lane(q)[0] < 6: continue
        t.box(q, d, .25, 3.4, .5, 3.1, INK)
        t.arrow(q - d * .16, right(d) * -s, -d, 1.8, 1.0, RED)

# ---------------------------------------------------------------- scenery
taken = defaultdict(list)
def free(p, r):
    if not t.clear(p, r + 3): return False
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
    t.box(p, d, w, depth, -.1, height, wall)
    t.box(p, d, w + .6, depth + .6, height, height + .6, BLUE)
    face = p - right(d) * side * (depth / 2 + .06)
    out_ = right(d) * -side
    glow = random.choice(zone['glow'])
    def panel(x, z, pw, ph, color):
        a, b = face + d * (x - pw / 2), face + d * (x + pw / 2)
        q = [v3(a, z), v3(b, z), v3(b, z + ph), v3(a, z + ph)]
        nrm = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[1]))
        t.poly(q if nrm.dot(Vector((out_.x, out_.y, 0))) > 0 else q[::-1], color, True)
    rows = min(6, int((height - 3) // 3.4))
    for r_ in range(rows):
        for x in (-w * .28, 0, w * .28):
            if random.random() < .55: panel(x, 2.4 + r_ * (height - 4) / max(rows, 1), w * .17, 1.1, glow)
    if random.random() < .22: panel(0, height * .55, w * .8, 2.2, random.choice([PINK, CYAN, GOLD]))  # blank neon billboard
for m in range(0, int(t.lap), 15):
    p, d = t.at(m)
    zone = zones[int(m / t.lap * 10) % 5]
    for s in (-1, 1):
        r = right(d) * s
        roll = random.random()
        near = p + r * random.uniform(17, 22)
        if roll < zone['train']:
            q = p + r * 14
            if free(q, 6):
                t.box(q, d, 13, 3.4, .5, 4.2, random.choice([WALL, 'A34662', '6A4A8C'])); t.box(q, d, 13, 3.6, 4.2, 4.5, ORANGE, True)
                t.box(q, d, 10, 2.6, 0, .5, INK)
        elif roll < zone['train'] + zone['tank']:
            if free(near, 5):
                h = random.uniform(5, 11); t.tower(near, 4.6, 0, h, '50447F'); t.tower(near, 4.75, h * .6, h * .6 + .6, random.choice(zone['glow']), True)
        else: building(near, d, s, zone, random.uniform(8, 13), random.uniform(*zone['h']))
        if random.random() < zone['chimney']:
            q = p + r * random.uniform(30, 44)
            if free(q, 3):
                h = random.uniform(26, 44); t.tower(q, 2.3, 0, h, WALL); t.tower(q, 2.5, h - 5, h - 3, RED, True); t.tower(q, 2.6, h, h + 1, ORANGE, True)
        if random.random() < .5: building(p + r * random.uniform(44, 62), d, s, zone, 14, random.uniform(zone['h'][1] * .8, zone['h'][1] * 1.7))

# Arches, tunnels and the start gantry sit on straights, well away from every fork.
def over(m, z, color, lit=True, deep=1.0):
    p, d = t.at(m)
    for s in (-1, 1): t.box(p + right(d) * s * 7.6, d, deep, 1, 0, z, INK)
    t.box(p, d, deep, 16.2, z, z + 1, color, lit)
m, tunnels = 60.0, []
while m < t.lap - 60:
    if t.open_road(m, 130) and (not tunnels or m - tunnels[-1][0] > 600):
        run = 84
        for x in range(0, run, 6):
            (a, da), (b, db) = t.at(m + x), t.at(m + x + 6)
            for s in (-1, 1):
                mid = (a + b) / 2 + right(da) * s * 7.2
                t.box(mid, da, 6.1, 1, 0, 7.6, '291B38')
                t.box(mid - right(da) * s * .55, da, 6.1, .12, 1.2, 1.5, CYAN, True)
            t.box((a + b) / 2, da, 6.1, 15.4, 7.6, 8.6, WALL)
            t.poly([v3(a - right(da) * 6.7, 7.58), v3(b - right(da) * 6.7, 7.58), v3(b + right(da) * 6.7, 7.58), v3(a + right(da) * 6.7, 7.58)], '291B38')
            for s in (-1, 1): t.box(a + right(da) * s * 6.5, da, .6, .4, 0, 7.5, ORANGE, True)
            p = a
            q = [v3(p - right(da) * 6.6 - da * .3, 6.9), v3(p + right(da) * 6.6 - da * .3, 6.9), v3(p + right(da) * 6.6 - da * .3, 7.5), v3(p - right(da) * 6.6 - da * .3, 7.5)]
            t.poly(q, ORANGE, True)
        tunnels.append((m, run)); m += run + 60
    elif t.open_road(m, 8):
        over(m, 8, random.choice([CYAN, PINK, ORANGE, VIOLET])); m += 75
    else: m += 10
over(6, 8.5, RED, True, 2)
p, d = t.at(4)
for i in range(12):
    for j in range(2):
        if (i + j) % 2: t.ribbon(p + d * j, d, p + d * (j + 1), d, i - 6, i - 5, .05, .05, 'F5F0FA')

ground = {(math.floor(q.x / TILE) + i, math.floor(q.y / TILE) + j) for q in t.main[::20] for i in range(-3, 4) for j in range(-3, 4)}
for x, y in ground:
    t.poly([(x * TILE, y * TILE, -.15), ((x + 1) * TILE, y * TILE, -.15), ((x + 1) * TILE, (y + 1) * TILE, -.15), (x * TILE, (y + 1) * TILE, -.15)], '241B40')


# ---------------------------------------------------------------- sky: chimneys and mills in the haze
sky = Sky([(-30, '241B40'), (0, '3A2348'), (4, '33204A'), (9, '2A1C48'), (16, '221843'), (28, '1B143A'), (50, '150F30'), (90, '150F30')])
for layer, (color, top) in enumerate((('3F2850', 12), ('35234C', 8))):
    az = 0
    while az < 360:
        w = random.uniform(3, 8); h = random.uniform(2.5, top) * .7
        sky.inward([(az, -3), (az + w, -3), (az + w, h), (az, h)], color, .985 - layer * .01)
        if random.random() < .5:
            x = az + random.uniform(.5, w - 1)
            sky.inward([(x, 0), (x + 1, 0), (x + .8, h + 5), (x + .2, h + 5)], color, .985 - layer * .01)
            sky.inward([(x + .18, h + 4.3), (x + .82, h + 4.3), (x + .8, h + 5), (x + .2, h + 5)], 'A8584E', .97 - layer * .01)
        az += w + random.uniform(0, 2)
for _ in range(110): sky.disc(random.uniform(0, 360), random.uniform(18, 70), random.uniform(.06, .16), random.choice(['8C7FB8', 'B9ACC9']), sides=4)

t.save(sky, 'Generated by build.py; palette and props from v3', tunnels=len(tunnels))
