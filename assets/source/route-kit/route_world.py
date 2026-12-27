"""Build the road and its surroundings from a cleaned route, in local meters."""
import bisect
import math
import random

from mathutils import Vector, kdtree

from kit import Mesh, ROAD, Sky, right, v3
from looks import DEFAULT, LOOKS
from sea_world import Ground, SeaTerrain, noise

GRID = 14.0
GROUND_REACH = 82.0
RUN_OFF = 14.0
GROUND_MARGIN = 0.35
BUDGET = 260_000
UP = (0, 0, 1)
ASPHALT = '282342'
WARN = 'FFAC54'
DIGITS = ('abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg')
SEGMENTS = dict(zip('abcdefg', (
    (0, 1, 1), (.48, .5, 0), (.48, -.5, 0), (0, -1, 1),
    (-.48, -.5, 0), (-.48, .5, 0), (0, 0, 1),
)))


def make_sky(look=DEFAULT):
    colors = LOOKS[look]['sky']
    sky = Sky(colors['bands'])
    if 'disc' in colors:
        sky.disc(*colors['disc'], depth=.94, sides=32)
        azimuth, elevation, radius = colors['disc'][:3]
    if 'crescent' in colors:
        sky.disc(azimuth - radius * .5, elevation + radius * .3, radius * .9, colors['crescent'], depth=.939, sides=32)
    if 'halo' in colors:
        sky.disc(azimuth, elevation, radius * 1.9, colors['halo'], depth=.945, sides=32)
    if 'glow' in colors:
        glow(sky, colors['bands'], *colors['glow'])
    if 'volcano' in colors:
        volcano(sky, random.Random(1902), **colors['volcano'])
    stars = random.Random(914)
    for _ in range(132 if 'stars' in colors else 0):
        sky.disc(stars.uniform(0, 360), stars.uniform(colors.get('starsFrom', 12), 79), stars.uniform(.03, .13),
                 stars.choice(colors['stars']), sides=4)
    for low, high, color in colors.get('stripes', ()):  # bands of haze across a low sun
        half = radius * math.sqrt(max(0, 1 - ((low + high / 2 - elevation) / radius) ** 2)) * 1.04
        sky.inward([(azimuth - half, low), (azimuth + half, low), (azimuth + half, low + high),
                    (azimuth - half, low + high)], color, depth=.935)
    rng = random.Random(1957)
    for layer, (color, count, lowest, highest) in enumerate(colors.get('ridges', ())):
        for k in range(count):
            mesa(sky, (k + rng.uniform(.1, .9)) * 360 / count, rng.uniform(7, 24), rng.uniform(lowest, highest),
                 color, .92 - .01 * layer, rng)
    for layer, (color, count, lowest, highest) in enumerate(colors.get('headlands', ())):
        for k in range(count):
            headland(sky, (k + rng.uniform(.1, .9)) * 360 / count, rng.uniform(9, 22), rng.uniform(lowest, highest),
                     color, .92 - .01 * layer)
    if 'clouds' in colors:
        top, shade = colors['clouds']
        for k in range(13):
            cloud(sky, k * 360 / 13 + rng.uniform(-9, 9), rng.uniform(9.5, 24), rng.uniform(2.4, 5), top, shade, rng)
    for layer, (color, count, lowest, highest, ringed, window) in enumerate(colors.get('towers', ())):
        for k in range(count):
            tower(sky, rng, (k + rng.uniform(.1, .9)) * 360 / count, rng.uniform(lowest, highest), color,
                  .885 - .01 * layer, rng.random() < ringed, window)
    return sky


def tower(sky, rng, azimuth, top, color, depth, ringed, window):
    """A far city tower on the horizon: a shaft with a narrower crown, sometimes a spire or a ring platform."""
    def block(centre, half, low, high):
        sky.inward([(centre - half, low), (centre + half, low), (centre + half, high), (centre - half, high)],
                   color, depth)
    half = rng.uniform(1.4, 3.6)
    shoulder = top * rng.uniform(.7, .88)
    block(azimuth, half, -1.6, shoulder)
    block(azimuth + rng.uniform(-.3, .3) * half, half * .55, shoulder, top)
    if rng.random() < .4:
        block(azimuth, .16, top, top * 1.25)
    if ringed:
        for wide, tall, height in ((half * 2.1, .32, top * .86), (half * 1.3, .2, top * .86 + .55)):
            sky.inward([(azimuth + wide * math.cos(a), height + tall * math.sin(a))
                        for a in (2 * math.pi * k / 14 for k in range(14))], color, depth - .001)
    if window:
        for _ in range(int(shoulder)):
            x, y = azimuth + rng.uniform(-.75, .75) * half, rng.uniform(1, max(1.2, shoulder - .6))
            sky.inward([(x - .16, y), (x + .16, y), (x + .16, y + .3), (x - .16, y + .3)], window, depth - .002)


def glow(sky, bands, azimuth, elevation, wide, tall, color, strength):
    """A soft glow on the sky, made of small squares that fade into the bands behind them."""
    def mix(a, b, t):
        return ''.join(f'{round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02X}' for i in (0, 2, 4))
    across, up = 3.0, 1.5
    for i in range(int(2 * wide / across)):
        for j in range(int((tall + elevation + 3) / up)):
            a, e = azimuth - wide + i * across, -3 + j * up
            off = math.hypot((a + across / 2 - azimuth) / wide, (e + up / 2 - elevation) / tall)
            if off >= 1:
                continue
            behind = next(c for (_, c), (top, _) in zip(bands, bands[1:]) if e + up / 2 <= top)
            sky.inward([(a, e), (a + across, e), (a + across, e + up), (a, e + up)],
                       mix(behind, color, strength * (1 - off) ** 1.6), depth=.97)


def volcano(sky, rng, azimuth, peak, rock, lava, smoke):
    """A cone standing on the horizon with a lit crater and lava running down it, in front of its own smoke."""
    def oval(az, el, wide, tall, color, depth):
        sky.inward([(azimuth + az + wide * math.cos(a), el + tall * math.sin(a))
                    for a in (2 * math.pi * k / 18 for k in range(18))], color, depth)
    # The plume: small puffs that grow, drift and fade into the sky as they rise.
    for k in range(34):
        share = k / 33
        color = smoke[0] if share < .3 else smoke[1] if share < .65 else smoke[2]
        size = (1.3 + 2.4 * share) * rng.uniform(.6, 1.1)
        oval(rng.uniform(-2.5, 2.5) * (1 + share) + 9 * share ** 1.5, peak + 1 + 11 * share + rng.uniform(-1, 1),
             size, size * rng.uniform(.55, .75), color, .945 - .0002 * (33 - k))
    # Hollow flanks, steepening to the rim: height as a share of the peak, and how far out each side reaches there.
    profile = ((-.09, 40, 38), (.09, 29, 28), (.27, 20.5, 19), (.47, 13.5, 13), (.68, 8.8, 9), (.86, 6.2, 6), (1, 4.8, 4.6))
    for (low, left, right_side), (high, inner_left, inner_right) in zip(profile, profile[1:]):
        ridge = (rng.uniform(-1.5, 1.5), rng.uniform(-1.5, 1.5))
        for reach, next_reach, color in ((-left, -inner_left, rock[0]), (right_side, inner_right, rock[1])):
            sky.inward([(azimuth + reach, low * peak), (azimuth + ridge[0], low * peak),
                        (azimuth + ridge[1], high * peak), (azimuth + next_reach, high * peak)], color, depth=.93)
    oval(0, peak, 4.7, 1.0, lava[0], .928)
    oval(-.3, peak + .1, 3.0, .55, lava[1], .926)
    # Jagged rim in front of the crater's glow.
    for az, el in ((-3.6, .5), (-1.2, .15), (2.4, .7)):
        sky.inward([(azimuth + az - 1.3, peak - 1.2), (azimuth + az + 1.3, peak - 1.2), (azimuth + az, peak + el)],
                   rock[0] if az < 0 else rock[1], depth=.924)
    # Streams: (azimuth off the middle, height as a share of the peak, half width).
    streams = (((-1.6, .99, .9), (-2.8, .8, .7), (-1.4, .64, .9), (-4.6, .45, 1.2), (-3.6, .28, 1.5), (-7, .1, 2), (-8, -.09, 2.5)),
               ((2.4, .98, .7), (4.4, .76, .45), (3.6, .58, .55), (8.6, .34, .8), (10.5, .12, 1.0), (11.2, -.09, 1.2)),
               ((.5, .97, .6), (1.8, .8, .45), (1.0, .66, .35), (2.2, .54, .05)))
    for stream in streams:
        for color, share, depth in ((lava[0], 1, .92), (lava[1], .42, .918)):
            for (a, low, w), (b, high, v) in zip(stream, stream[1:]):
                sky.inward([(azimuth + a - w * share, low * peak), (azimuth + a + w * share, low * peak),
                            (azimuth + b + v * share, high * peak), (azimuth + b - v * share, high * peak)], color, depth)


def headland(sky, azimuth, wide, top, color, depth):
    """A rounded hill standing on the horizon."""
    steps = 8
    edge = [(azimuth - wide / 2 + wide * k / steps, top * math.sin(math.pi * k / steps) ** .7) for k in range(steps + 1)]
    for (a, low), (b, high) in zip(edge, edge[1:]):
        sky.inward([(a, -1.6), (b, -1.6), (b, high), (a, low)], color, depth)


def cloud(sky, azimuth, elevation, size, top, shade, rng):
    """A few overlapping puffs with a shaded flat underside."""
    def puff(centre, height, wide, tall, color, depth):
        sky.inward([(centre + wide * math.cos(a) / math.cos(math.radians(elevation)), height + tall * max(-.15, math.sin(a)))
                    for a in (2 * math.pi * k / 16 for k in range(16))], color, depth)
    for k, (along, scale) in enumerate(((-.9, .55), (0, 1), (.85, .7), (1.6, .38))):
        centre = azimuth + along * size + rng.uniform(-.2, .2) * size
        puff(centre, elevation, size * scale, size * scale * .46, top, .9 - .002 * k)
    puff(azimuth + .2 * size, elevation - size * .1, size * 1.5, size * .09, shade, .888)


def mesa(sky, azimuth, wide, top, color, depth, rng):
    """A flat-topped silhouette standing on the horizon, sometimes with a second step on it."""
    def block(centre, half, low, high, slant):
        sky.inward([(centre - half, low), (centre + half, low), (centre + half - slant, high),
                    (centre - half + slant, high)], color, depth)
    block(azimuth, wide / 2 + top * .9, -1.6, top * .35, top * .9)
    block(azimuth, wide / 2, top * .35, top, top * .12)
    if rng.random() < .5:
        block(azimuth + rng.uniform(-.25, .25) * wide, wide * rng.uniform(.14, .28), top, top + rng.uniform(.5, 1.3), .15)


def enclosed(cells):
    """The squares that `cells` surround."""
    xs, ys = zip(*cells)
    west, east, bottom, top = min(xs) - 1, max(xs) + 1, min(ys) - 1, max(ys) + 1
    outside, edge = {(west, bottom)}, [(west, bottom)]
    while edge:
        x, y = edge.pop()
        for near in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if west <= near[0] <= east and bottom <= near[1] <= top and near not in outside and near not in cells:
                outside.add(near)
                edge.append(near)
    return {(x, y) for x in range(west, east + 1) for y in range(bottom, top + 1)} - outside - cells


class Terrain(Ground):
    def __init__(self, world):
        # Ground under a wide road hides a coarse grid; beside a narrow one it would leave the track on a tall ledge.
        # Long routes keep larger squares to stay inside the triangle budget.
        self.grid = self.grid_for(world)
        reach, beside = GROUND_REACH / self.grid, 2 * world.half
        cells = set()
        for point in world.positions[::5] + world.positions[-1:]:
            x, y = self.cell(point)
            for i in range(-math.ceil(reach), math.ceil(reach) + 1):
                for j in range(-math.ceil(reach), math.ceil(reach) + 1):
                    if i * i + j * j <= reach * reach:
                        cells.add((x + i, y + j))
        if 'blend' in world.look:
            cells |= enclosed(cells)  # ground that slopes from lap to lap has no holes between them
            self.heights = self.sloped(world, cells)
        else:
            self.heights = self.nearest(world, cells, beside)
        rng = random.Random(631)
        low, high = min(world.heights), max(world.heights)
        for x, y in sorted(cells):
            a, b, c, d = ((i * self.grid, j * self.grid, self.heights[i, j])
                          for i, j in ((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)))
            colors = world.look['ground']
            if 'summit' in world.look:
                share = ((a[2] + c[2]) / 2 - low) / max(high - low, 1) + (noise(x, y) - .5) * .12
                for above, higher in world.look['summit']:
                    colors = higher if share > above else colors
            color = rng.choice(colors)
            world.poly([a, b, c], color)
            world.poly([a, c, d], color)
        if 'cliffs' in world.look:
            self.add_cliffs(world, cells)

    def nearest(self, world, cells, beside):
        """Each corner at the height of the road nearest to it, with hills and hollows farther out."""
        caps = {}
        for a, b, za, zb in zip(world.positions, world.positions[1:], world.heights, world.heights[1:]):
            low = self.cell(Vector((min(a.x, b.x) - beside, min(a.y, b.y) - beside)))
            high = self.cell(Vector((max(a.x, b.x) + beside, max(a.y, b.y) + beside)))
            cap = min(za, zb) - GROUND_MARGIN
            for x in range(low[0], high[0] + 2):
                for y in range(low[1], high[1] + 2):
                    caps[x, y] = min(caps.get((x, y), cap), cap)
        heights = {}
        for x, y in sorted(cells):
            for key in ((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)):
                if key in heights:
                    continue
                px, py = key[0] * self.grid, key[1] * self.grid
                _, index, distance = world.road.find((px, py, 0))
                relief = math.sin(px / 42) * math.cos(py / 56) * min(12, distance / 6)
                height = world.heights[index] - .65 + relief
                heights[key] = min(height, caps.get(key, height))
        return heights

    def sloped(self, world, cells):
        """Level with the road beside it, and between one part of the road and another an even slope from the one's
        height to the other's: the nearest road's height would leave a sheer step halfway."""
        keys = sorted({(x + i, y + j) for x, y in cells for i in (0, 1) for j in (0, 1)})
        heights, free, away = {}, [], {}
        for key in keys:
            _, index, away[key] = world.road.find((key[0] * self.grid, key[1] * self.grid, 0))
            heights[key] = world.heights[index] - .65
            if away[key] > world.half + self.grid:
                free.append(key)
        around = {key: [n for n in ((key[0] - 1, key[1]), (key[0] + 1, key[1]), (key[0], key[1] - 1), (key[0], key[1] + 1))
                        if n in heights] for key in free}
        for _ in range(3000):
            most = 0
            for key in free:
                change = sum(heights[n] for n in around[key]) / len(around[key]) - heights[key]
                heights[key] += 1.85 * change
                most = max(most, abs(change))
            if most < .01:
                break
        for key in free:  # lumps, away from the road
            px, py = key[0] * self.grid, key[1] * self.grid
            heights[key] += math.sin(px / 23) * math.cos(py / 31) * min(3.5, (away[key] - world.half - self.grid) / 9)
        # Pull down whatever still comes up through the road.
        self.heights = heights
        for meters in range(int(world.stations[-1]) + 1):
            for k in (-1, -.5, 0, .5, 1):
                x, y, z = world.surface(meters, world.half * k)
                over = self.at(Vector((x, y))) - (z - .4)
                if over > 0:
                    cx, cy = self.cell(Vector((x, y)))
                    u, v = x / self.grid - cx, y / self.grid - cy
                    for key in ((cx, cy), (cx + 1, cy + 1), (cx + 1, cy) if u >= v else (cx, cy + 1)):
                        heights[key] -= over
        return heights

    @staticmethod
    def grid_for(world):
        return min(GRID, max(2 * world.half + 2, math.sqrt(world.stations[-1] * 4 * GROUND_REACH / 120_000)))

    def add_cliffs(self, world, cells):
        """Faces round the edge of the ground, reaching down below all of it. Without them, high ground seen from a
        lower stretch of road hangs in the air and shows its underside."""
        lip, *faces = world.look['cliffs']
        floor = min(self.heights.values()) - 8
        for x, y in sorted(cells):
            corners = ((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1))
            for k, out in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
                if (x + out[0], y + out[1]) in cells:
                    continue
                a, b = ((i * self.grid, j * self.grid, self.heights[i, j]) for i, j in (corners[k], corners[(k + 1) % 4]))
                low_a, low_b = (a[0], a[1], a[2] - 1.6), (b[0], b[1], b[2] - 1.6)
                world.facing([a, b, low_b, low_a], out, lip)
                world.facing([low_a, low_b, (b[0], b[1], floor), (a[0], a[1], floor)], out, faces[(x + y) % len(faces)])


class RouteWorld(Mesh):
    def __init__(self, route):
        super().__init__()
        self.route = route
        self.look = LOOKS[route.get('theme', DEFAULT)]
        self.loop = route.get('loop', False)
        self.half = route.get('widthMeters', 2 * ROAD) / 2
        self.stations = route['stations']
        self.positions = [Vector((x, y)) for x, y, _ in route['points']]
        self.heights = [p[2] for p in route['points']]
        self.road = kdtree.KDTree(len(self.positions))
        for index, point in enumerate(self.positions):
            self.road.insert(v3(point, 0), index)
        self.road.balance()
        self.headings = [self.heading(index) for index in range(len(self.positions))]
        self.sea = route.get('sea')
        self.terrain = SeaTerrain(self, Terrain.grid_for(self), GROUND_REACH, GROUND_MARGIN + .3) if self.sea else Terrain(self)
        self.add_road()
        self.add_run_offs()
        self.add_scenery()
        self.add_gates()
        self.add_traps()
        assert self.triangles() <= BUDGET, f'The model exceeded the {BUDGET:,}-triangle track budget.'
        self.check_ground()

    def heading(self, i):
        p, last = self.positions[i], len(self.positions) - 1
        # A loop's first and last points are the same place.
        incoming = p - self.positions[last - 1 if self.loop and i == 0 else max(i - 1, 0)]
        outgoing = self.positions[1 if self.loop and i == last else min(i + 1, last)] - p
        if min(incoming.length, outgoing.length) < .01:
            usable = incoming if incoming.length >= outgoing.length else outgoing
            return usable.normalized() if usable.length > 0 else Vector((1, 0))
        direction = incoming.normalized() + outgoing.normalized()
        return direction.normalized() if incoming.dot(outgoing) > 0 else incoming.normalized()

    def at(self, meters):
        if self.loop and not 0 <= meters <= self.stations[-1]:
            meters %= self.stations[-1]
        i = min(max(0, bisect.bisect_right(self.stations, meters) - 1), len(self.stations) - 2)
        span = self.stations[i + 1] - self.stations[i]
        t = min(1, max(0, (meters - self.stations[i]) / span)) if span else 0
        p = self.positions[i].lerp(self.positions[i + 1], t)
        z = self.heights[i] + (self.heights[i + 1] - self.heights[i]) * t
        heading = self.headings[i].lerp(self.headings[i + 1], t)
        return p, heading, z

    def surface(self, meters, across=0, lift=0):
        p, d, z = self.at(meters)
        return v3(p + right(d) * across, z + lift)

    def check_ground(self):
        across = [self.half * k / 3 for k in (-3, -2, 0, 2, 3)]
        spots = [self.surface(meters, a) for meters in (*range(0, int(self.stations[-1]), 4), self.stations[-1]) for a in across]
        spots += [v3(start.lerp(end, t / 7) + right(heading) * a, z)
                  for start, end, heading, z in self.run_offs() for t in range(8) for a in across]
        for x, y, z in spots:
            assert self.terrain.at(Vector((x, y))) <= z - .29, 'Terrain crossed the road surface.'

    def add_road(self):
        half = self.half
        for i, (a, b) in enumerate(zip(self.positions, self.positions[1:])):
            if not (self.route['drawn'][i] or self.route['drawn'][i + 1]) or (b - a).length < .01:
                continue
            direction = b - a
            da, db = self.headings[i:i + 2]
            # Keep both cross-sections facing along the segment at an out-and-back reversal.
            if da.dot(direction) < 0:
                da = -da
            if db.dot(direction) < 0:
                db = -db
            za, zb = self.heights[i:i + 2]
            self.ribbon(a, da, b, db, -half, half, za, zb, ASPHALT)
            for side in (-1, 1):
                lo, hi = sorted((side * (half - .20), side * (half - .39)))
                self.ribbon(a, da, b, db, lo, hi, za + .027, zb + .027, self.look['edge'], self.look.get('lit_edge', False))
                edge_a, edge_b = a + right(da) * side * half, b + right(db) * side * half
                bottom_a = self.deck_base(edge_a, za)
                bottom_b = self.deck_base(edge_b, zb)
                self.facing([v3(edge_a, za), v3(edge_a, bottom_a), v3(edge_b, bottom_b), v3(edge_b, zb)],
                            right(da) * side, self.look['bank'])
                if self.look.get('lit_edge'):
                    # Along the side of the deck too, so that a lap above or below shows as a glowing line.
                    proud_a, proud_b = edge_a + right(da) * side * .04, edge_b + right(db) * side * .04
                    self.facing([v3(proud_a, za), v3(proud_a, za - .3), v3(proud_b, zb - .3), v3(proud_b, zb)],
                                right(da) * side, self.look['edge'], True)
        for i, (a, b) in enumerate(zip(self.positions, self.positions[1:])) if 'grid' in self.look else ():
            if not (self.route['drawn'][i] and self.route['drawn'][i + 1]) or (b - a).length < .01:
                continue
            da, db = self.headings[i:i + 2]
            za, zb = self.heights[i:i + 2]
            for across in (-half / 3, half / 3):
                self.ribbon(a, da, b, db, across - .04, across + .04, za + .025, zb + .025, self.look['grid'])
        lanes = half >= 3  # a narrow track is one lane, so it has no centre line
        for m in range(12, int(self.stations[-1]) - 5, 18) if lanes else ():
            i = bisect.bisect_right(self.stations, m) - 1
            if self.route['drawn'][i] and self.route['drawn'][i + 1]:
                self.poly([self.surface(m, .09, .04), self.surface(m + 4, .09, .04),
                           self.surface(m + 4, -.09, .04), self.surface(m, -.09, .04)], self.look['lane'])

        for m in range(80, int(self.stations[-1]) - 1, 80):
            i = bisect.bisect_right(self.stations, m) - 1
            if self.route['drawn'][i] and self.route['drawn'][i + 1]:
                self.poly([self.surface(m - .14, half - .4, .038),
                           self.surface(m + .14, half - .4, .038),
                           self.surface(m + .14, -half + .4, .038),
                           self.surface(m - .14, -half + .4, .038)], self.look['joint'])

    def run_offs(self):
        """Where asphalt runs on past both ends of a one-way road by the sea, where the Dog would otherwise stand on
        the edge of the beach: from, to, heading and height."""
        if not self.sea or self.loop:
            return []
        return [(self.positions[end], self.positions[end] + self.headings[end] * way * RUN_OFF, self.headings[end],
                 self.heights[end]) for end, way in ((0, -1), (-1, 1))]

    def add_run_offs(self):
        for a, b, d, z in self.run_offs():
            half, floor = self.half, self.terrain.sea_level - 1
            self.ribbon(a, d, b, d, -half, half, z, z, ASPHALT)
            for side in (-1, 1):
                lo, hi = sorted((side * (half - .20), side * (half - .39)))
                self.ribbon(a, d, b, d, lo, hi, z + .027, z + .027, self.look['edge'])
                edge_a, edge_b = a + right(d) * side * half, b + right(d) * side * half
                self.facing([v3(edge_a, z), v3(edge_b, z), v3(edge_b, floor), v3(edge_a, floor)],
                            right(d) * side, self.look['bank'])

    def deck_base(self, edge, height):
        ground = self.terrain.at(edge)
        return ground - .08 if height - ground < 4 else height - .85

    def clear(self, point, radius):
        return self.road.find(v3(point, 0))[2] > self.half + radius + 1.6

    def add_scenery(self):
        rng = random.Random(717)
        scenery = []
        farther = getattr(self, self.route.get('farther', self.look['farther']))
        spacing = max(19, round(self.stations[-1] / (170 if farther == self.giants else 400)))
        beside = getattr(self, self.look['beside'])
        for offset in range(14, int(self.stations[-1]) - 12, spacing):
            p, d, _ = self.at(offset)
            d = d.normalized()
            i = bisect.bisect_right(self.stations, offset) - 1
            if not self.route['drawn'][i]:
                continue
            for side in (-1, 1):
                point = p + right(d) * side * rng.uniform(self.half + 5.5, 26)
                radius, build = farther(offset)
                if not self.clear(point, radius) or any((old - point).length < 2 * radius for old in scenery[-30:]):
                    continue
                scenery.append(point)
                build(point, d, rng)
            if offset % (spacing * 3) == 14:
                beside(p, d)
        assert all(self.clear(point, 2.6) for point in scenery), 'Scenery overlapped the route.'
        if farther == self.giants:
            self.add_treeline()
        if self.look is LOOKS['rainforest']:
            self.rainforest_floor()

    def rainforest_floor(self):
        """A moss bank along the deck, with layers of leaves between the roadside and the distant trees."""
        rng = random.Random(723)
        # Keep the baked leaf count bounded. Unity supplies the close foliage as the rider moves.
        spacing = max(4, math.ceil(self.stations[-1] / 375))
        for side in (-1, 1):
            previous = None
            for p, d, z, drawn in zip(self.positions, self.headings, self.heights, self.route['drawn']):
                if not drawn:
                    previous = None
                    continue
                across = right(d) * side
                edge = p + across * self.half
                ridge = edge + across * rng.uniform(1.7, 2.8)
                outer = edge + across * 5.5
                section = (v3(edge, z - .08), v3(ridge, z + rng.uniform(.04, .34)),
                           v3(outer, min(z - .4, self.terrain.at(outer) - .25)))
                if previous:
                    for i, palette in enumerate((('197041', '207A43', '17673E'), ('125338', '16593F', '15684C'))):
                        self.facing([previous[i], section[i], section[i + 1], previous[i + 1]], UP, rng.choice(palette))
                previous = section
            for meters in range(0, int(self.stations[-1]), spacing):
                p, d, z = self.at(meters)
                across = right(d.normalized()) * side
                gap = rng.uniform(1.35, 3.2)
                spot = p + across * (self.half + gap)
                if self.road.find(v3(spot, 0))[2] > self.half + 1.1:
                    self.leaves(spot, z, rng.uniform(.55, .95), rng)
                for low, high in ((4, 9), (9, 21)):
                    spot = p + across * (self.half + rng.uniform(low, high))
                    size = rng.uniform(1.8, 3.4) if low == 4 else rng.uniform(3.3, 5.1)
                    if not self.clear(spot, size):
                        continue
                    ground = self.terrain.at(spot)
                    self.leaves(spot, ground, size, rng)
                    if low == 9 and rng.random() < .26 and not self.hides_board(spot, .5):
                        self.tree_fern(spot, rng)

    def add_treeline(self):
        """Plain giants far out from every part of the road, so that no view runs off to a bare horizon."""
        rng = random.Random(719)
        spacing = max(12, math.ceil(12 * math.sqrt(self.stations[-1] / 1500)))
        near, far = 32, 72  # the ground ends a little past `far`
        xs, ys = zip(*self.positions)
        for x in range(int(min(xs)) - far, int(max(xs)) + far, spacing):
            for y in range(int(min(ys)) - far, int(max(ys)) + far, spacing):
                point = Vector((x + rng.uniform(-4, 4), y + rng.uniform(-4, 4)))
                if not near <= self.road.find(v3(point, 0))[2] <= far or not self.terrain.has(point):
                    continue
                ground, height, girth = self.terrain.at(point), rng.uniform(22, 34), rng.uniform(.7, 1.3)
                if self.hides_board(point, girth):
                    continue
                self.tower(point, girth, ground - 2, ground + height * .75, '294945', sides=5, top=girth * .7)
                self.crown(point, ground + height * .59, rng.uniform(5, 8), rng)

    def crown(self, point, base, width, rng):
        for i in range(2):
            centre = point + Vector((math.sin(i * 2), math.cos(i * 2))) * width * .47
            z = base + i * width * .24
            self.tower(centre, width * .05, z, z + width * .29, ('155342', '176447')[i],
                       sides=6, top=width * .81)
            self.tower(centre, width * .81, z + width * .29, z + width * .58,
                       rng.choice(('30864C', '338B44', '35955A')), sides=6, top=width * .32)

    # What stands farther out: each gives the room it needs at `offset` meters and how to build it.
    def pines(self, offset):
        # Every fifth stretch of 200 m is a block of buildings.
        return self.buildings(offset) if offset // 200 % 5 == 2 else (2.6, self.pine)

    def buildings(self, offset):
        return 6.4, self.building

    def pine(self, point, d, rng):
        ground = self.terrain.at(point)
        height = rng.uniform(3.6, 7.5)
        self.tower(point, .2, ground - .5, ground + height * .86, '413452', sides=5)
        for k in range(2):
            base = ground + height * (.31 + .25 * k)
            self.tower(point, 1.8 - .4 * k, base, base + height * .47,
                       ('24505E', '2D6974')[k], sides=5, top=.10)

    def giants(self, offset):
        return 3.0, self.giant

    def giant(self, point, d, rng):
        """A rainforest giant: a thick bare trunk with its crown far overhead."""
        ground, height, girth = self.terrain.at(point), rng.uniform(24, 36), rng.uniform(.9, 1.7)
        if self.hides_board(point, girth):
            return
        self.tower(point, girth, ground - 1.2, ground + height * .74, '443348', sides=7, top=girth * .65)
        self.tower(point, girth * 1.75, ground - 1.2, ground + girth * 3.1, '48394A', sides=7, top=girth)
        self.crown(point, ground + height * .52, 7, rng)
        self.leaves(point, ground, 3, rng)

    def building(self, point, d, rng):
        ground = self.terrain.at(point)
        along, across = rng.uniform(5, 8), rng.uniform(5, 8)
        bottom = min(self.terrain.at(point + d * u * along / 2 + right(d) * v * across / 2)
                     for u in (-1, 1) for v in (-1, 1))
        top = max(ground, bottom + 2) + rng.uniform(5, 12)
        self.box(point, d, along, across, bottom - .5, top, rng.choice(('363354', '34365A', '484063')))
        self.box(point, d, along + .3, across + .3, top - .3, top, '555477')
        for u in (-1, 1):
            face = point + d * u * (along / 2 + .025)
            for z in (top - 2, top - 4):
                self.box(face, d, .08, across * .64, z, z + .42, 'FFD69D', True)

    def desert(self, offset):
        return 2.6, self.desert_thing

    def desert_thing(self, point, d, rng):
        choice = rng.random()
        if choice < .3:
            self.saguaro(point, rng)
        elif choice < .55:
            self.boulder(point, rng.uniform(.9, 2.2), rng)
        else:  # dry brush
            ground = self.terrain.at(point)
            for _ in range(3):
                spot = point + Vector((rng.uniform(-1.2, 1.2), rng.uniform(-1.2, 1.2)))
                self.tower(spot, rng.uniform(.3, .7), ground - .4, ground + rng.uniform(.25, .7),
                           rng.choice(('B8743F', '96603A', '6E6A45')), sides=5, top=.05)
        if rng.random() < .07:
            self.butte(point, rng)

    def saguaro(self, point, rng):
        ground, height = self.terrain.at(point), rng.uniform(2.8, 5.5)
        self.tower(point, .34, ground - .8, ground + height, '2C6E66', sides=6, top=.28)
        across = Vector((math.cos(angle := rng.uniform(0, math.tau)), math.sin(angle)))
        for side in (-1, 1)[:rng.randrange(3)]:
            arm, low = point + across * side * .85, ground + height * rng.uniform(.35, .55)
            self.box((point + arm) / 2, across, .9, .34, low, low + .34, '245C58')
            self.tower(arm, .22, low, low + height * rng.uniform(.22, .36), '2C6E66', sides=6, top=.17)

    def jungle(self, offset):
        return 2.6, self.jungle_thing

    def jungle_thing(self, point, d, rng):
        """Tree ferns, clumps of great leaves, black rock and now and then a giant mushroom, glowing. Up by the
        crater, only rock."""
        ground = self.terrain.at(point)
        share = (ground - min(self.heights)) / max(max(self.heights) - min(self.heights), 1)
        choice = rng.random()
        if share > .8:
            if choice < .6:
                self.boulder(point, rng.uniform(.9, 2.4), rng, ('3A2C38', '483440', '2E2430'))
            elif choice < .85:
                self.lava_pool(point, rng)
        elif choice < .38:
            self.tree_fern(point, rng)
        elif choice < .62:
            self.leaves(point, ground, rng.uniform(1.6, 2.8), rng)
        elif choice < .74:
            self.boulder(point, rng.uniform(.8, 1.8), rng, ('2C4038', '354A40', '26342F'))
        elif choice < .88:
            self.giant_mushroom(point, rng)

    def lava_pool(self, point, rng):
        """A patch of lava lying in the rocks, following the slope."""
        turn, radius = rng.uniform(0, math.tau), rng.uniform(1.4, 2.6)
        if not self.clear(point, radius):
            return
        for share, lift, color in ((1, .3, 'E8481E'), (.5, .34, 'FF9A30')):
            edge = [point + Vector((math.cos(turn + k * math.tau / 7), math.sin(turn + k * math.tau / 7))) * radius * share
                    * (1 + .35 * math.sin(k * 2.3 + turn)) for k in range(7)]
            for a, b in zip(edge, edge[1:] + edge[:1]):
                self.facing([v3(p, self.terrain.at(p) + lift) for p in (point, a, b)], UP, color, True)

    def leaves(self, point, z, size, rng):
        """Great blades arching out from one place, seen from both sides."""
        turn = rng.uniform(0, math.tau)
        for k in range(7):
            angle = turn + k * math.tau / 7
            way = Vector((math.cos(angle), math.sin(angle)))
            side = right(way) * size * .22
            middle = point + way * size * .6
            tip = v3(point + way * size * rng.uniform(1, 1.35), z + size * rng.uniform(.1, .5))
            a, b = v3(middle - side, z + size * .75), v3(middle + side, z + size * .75)
            color = rng.choice(('1D6B47', '2A8456', '17573C'))
            if self.look is LOOKS['rainforest'] and self.stations[-1] <= 4000:
                # Split each blade at its raised midrib so it catches light even when viewed edge-on.
                rib = v3(middle, z + size * .88)
                for edge, tint in ((a, color), (b, rng.choice(('237B48', '389D52', '3C9142')))):
                    blade = [v3(point, z - .4), edge, rib]
                    end = [rib, edge, tip]
                    for face in (blade, end):
                        self.poly(face, tint)
                        self.poly(face[::-1], tint)
                continue
            for blade in ([v3(point, z - .4), a, tip, b], [v3(point, z - .4), b, tip, a]):
                self.poly(blade, color)

    def tree_fern(self, point, rng):
        ground, height = self.terrain.at(point), rng.uniform(2.8, 5.5)
        self.tower(point, .24, ground - 1.2, ground + height, '3A2A2C', sides=5, top=.16)
        self.leaves(point, ground + height - .3, rng.uniform(1.6, 2.4), rng)

    def giant_mushroom(self, point, rng):
        ground, height = self.terrain.at(point), rng.uniform(1.8, 3.6)
        cap = rng.choice(('F060D0', '48E0F0', '48E0F0', 'FFB848'))
        self.tower(point, height * .11, ground - 1, ground + height, 'C9E4D6', sides=6, top=height * .08)
        self.tower(point, height * .48, ground + height * .92, ground + height * 1.16, cap, True, sides=8, top=height * .32)
        self.tower(point, height * .32, ground + height * 1.16, ground + height * 1.32, cap, True, sides=8, top=height * .08)

    def boulder(self, point, size, rng, colors=('733047', '8A3A48', 'A04C45'), ground=None):
        ground = self.terrain.at(point) if ground is None else ground
        for k in range(rng.randrange(2, 4)):
            spot = point + Vector((rng.uniform(-size, size), rng.uniform(-size, size))) * .45
            radius = size * (.75 - .16 * k)
            self.tower(spot, radius, ground - 1, ground + radius * rng.uniform(.6, 1.1),
                       rng.choice(colors), sides=6, top=radius * .55)

    def butte(self, point, rng):
        """A flat-topped hill of red rock, farther from the road than `point`."""
        nearest = self.positions[self.road.find(v3(point, 0))[1]]
        q = point + (point - nearest).normalized() * rng.uniform(16, 28)
        radius = rng.uniform(6, 10)
        if not self.clear(q, radius + 6):
            return
        base = min(self.terrain.at(q + Vector((x, y)) * radius) for x in (-1, 0, 1) for y in (-1, 0, 1)) - 1
        height = max(self.terrain.at(q) - base, 0) + rng.uniform(6, 13)
        self.tower(q, radius * 1.3, base, base + 3, '7A3248', sides=7, top=radius)
        self.tower(q, radius, base + 3, base + height, '8E384C', sides=7, top=radius * .88)
        self.tower(q, radius * .93, base + height, base + height + .9, 'BC5A4E', sides=7, top=radius * .84)

    def coast(self, offset):
        return 2.6, self.coast_thing

    def coast_thing(self, point, d, rng):
        """Sea stacks and rocks in the water on one side; bushes, trees, cottages and hills on the other."""
        at_sea = self.sea and self.terrain.is_sea(point)
        ground = self.terrain.at(point)
        choice = rng.random()
        if at_sea:
            if ground > self.terrain.sea_level + 1:
                if choice < .5:
                    self.shrub(point, rng)
            elif choice < .3:
                self.boulder(point, rng.uniform(1.2, 2.6), rng, ('8C7276', 'A18479', '735A68'), ground=self.terrain.sea_level)
            if rng.random() < .16:
                self.stack(point, rng)
            return
        if choice < .34:
            self.shrub(point, rng)
        elif choice < .56:
            self.wind_tree(point, rng)
        elif choice < .68:
            self.boulder(point, rng.uniform(.7, 1.6), rng, ('8C7276', 'A18479', 'B7A092'))
        elif choice < .80:
            self.cottage(point, d, rng)
        if rng.random() < .12:
            self.hill(point, rng)

    def shrub(self, point, rng):
        ground = self.terrain.at(point)
        for _ in range(3):
            spot = point + Vector((rng.uniform(-1.1, 1.1), rng.uniform(-1.1, 1.1)))
            radius = rng.uniform(.5, 1)
            self.tower(spot, radius, ground - .6, ground + radius * .55, '2F6E4A', sides=5)
            self.tower(spot, radius, ground + radius * .55, ground + radius * 1.05,
                       rng.choice(('3F8552', '4E9456', '4E9456', 'D9B94E')), sides=5, top=radius * .35)

    def wind_tree(self, point, rng):
        ground, height = self.terrain.at(point), rng.uniform(2.6, 4.2)
        lean = Vector((.7, .35))  # all bent the same way by the wind off the sea
        self.tower(point, .18, ground - .6, ground + height, '6A4C48', sides=5)
        for k, (out, radius) in enumerate(((0, 1.5), (.7, 1.15), (1.35, .75))):
            base = ground + height - .5 + k * .22
            self.tower(point + lean * out, radius, base, base + .7, ('2E6A52', '3B7C57', '468A5B')[k], sides=6, top=radius * .55)

    def cottage(self, point, d, rng):
        low = min(self.terrain.at(point + Vector((x, y)) * 2.2) for x in (-1, 1) for y in (-1, 1))
        eaves = self.terrain.at(point) + rng.uniform(2.4, 3)
        along, across = rng.uniform(3.4, 4.6), rng.uniform(2.8, 3.4)
        r = right(d)
        self.box(point, d, along, across, low - .5, eaves, rng.choice(('EDE6D6', 'E4D8C8', 'C9DCD6', 'EBCFB8')))
        roof = rng.choice(('B84A48', '9C4652', '56617E'))
        ridge = [v3(point + d * end * along / 2, eaves + 1.5) for end in (-1, 1)]
        for side in (-1, 1):
            eave = [v3(point + d * end * (along / 2 + .2) + r * side * (across / 2 + .3), eaves - .05) for end in (1, -1)]
            self.facing([*ridge, *eave], v3(r * side, 1), roof)
        for end, top in zip((-1, 1), ridge):
            self.facing([v3(point + d * end * along / 2 - r * across / 2, eaves),
                         v3(point + d * end * along / 2 + r * across / 2, eaves), top], d * end, 'D8CEC0')
        self.box(point + d * along * .25, d, .45, .45, eaves + .4, eaves + 1.9, '8A5A55')

    def away(self, point, low, high, rng):
        """A place farther from the road than `point`."""
        nearest = self.positions[self.road.find(v3(point, 0))[1]]
        return point + (point - nearest).normalized() * rng.uniform(low, high)

    def hill(self, point, rng):
        q = self.away(point, 30, 48, rng)
        radius = rng.uniform(9, 15)
        if not self.clear(q, radius + 8) or not self.terrain.has(q) or (self.sea and self.terrain.is_sea(q)):
            return
        base, height = self.terrain.at(q) - 2.5, rng.uniform(5, 10)
        self.tower(q, radius, base, base + height * .55, rng.choice(('46875A', '4F9060')), sides=9, top=radius * .7)
        self.tower(q, radius * .7, base + height * .55, base + height * .85, '5A9C62', sides=9, top=radius * .4)
        self.tower(q, radius * .4, base + height * .85, base + height, '68A866', sides=9, top=radius * .12)

    def stack(self, point, rng):
        """A headland or a stack of rock out in the water, green on top."""
        q = self.away(point, 45, 150, rng)
        radius = rng.uniform(5, 13)
        if not self.sea or not self.clear(q, radius * 1.3 + 30) or not self.terrain.is_sea(q):
            return
        level, height = self.terrain.sea_level, rng.uniform(5, 6 + radius)
        self.tower(q, radius * 1.25, level - 1, level + 1.6, '735A68', sides=7, top=radius)
        self.tower(q, radius, level + 1.6, level + height, rng.choice(('8C7276', 'A18479')), sides=7, top=radius * .72)
        self.tower(q, radius * .76, level + height, level + height + 1.2, '4F9060', sides=7, top=radius * .66)
        self.tower(q, radius * .66, level + height + 1.2, level + height + 2.4, '5A9C62', sides=7, top=radius * .3)

    def tufts(self, p, d):
        rng = random.Random(round(p.x * 5 + p.y * 11))
        point = p + right(d) * (self.half + 3.4)
        if self.sea and self.terrain.is_sea(point):
            point = p - right(d) * (self.half + 3.4)
        if not self.clear(point, 1.2) or (self.sea and self.terrain.is_sea(point)):
            return
        ground = self.terrain.at(point)
        for _ in range(9):
            spot = point + Vector((rng.uniform(-.9, .9), rng.uniform(-.9, .9)))
            self.tower(spot, .09, ground - .3, ground + rng.uniform(.3, .7), rng.choice(('7FAE5C', 'A9BC68', '5E9A55')),
                       sides=3, top=.005)

    # What stands beside the road, every third place along it.
    def boulders(self, p, d):
        point = p + right(d) * (self.half + 4.2)
        if self.clear(point, 1.4):
            self.boulder(point, 1.3, random.Random(round(point.x * 7 + point.y * 13)))

    def lamps(self, p, d):
        point = p + right(d) * (self.half + 3.2)
        if self.clear(point, .4):
            z = self.terrain.at(point)
            self.box(point, Vector((1, 0)), .23, .23, z - .25, z + 5, '504868')
            self.box(point, d, .42, .75, z + 4.9, z + 5.15, 'DBAAF0', True)

    def nothing(self, p, d):
        pass

    def lava_rocks(self, p, d):
        """Black rock beside the road, split by a glowing crack."""
        point = p + right(d) * (self.half + 4.6)
        if not self.clear(point, 1.5):
            return
        rng, ground = random.Random(round(point.x * 7 + point.y * 13)), self.terrain.at(point)
        self.boulder(point, 1.2, rng, ('33283A', '40303E', '2A2232'))
        for k in range(3):
            a = point + d * (k - 1.5) * .55 - right(d) * (1.25 + .15 * (k % 2))
            b = a + d * .6 + right(d) * (.22 if k % 2 else -.22)
            self.facing([v3(a, ground + .12), v3(b, ground + .32), v3(b, ground + .46), v3(a, ground + .24)],
                        -right(d), 'FF7A32', True)

    def add_gates(self):
        finish = 0 if self.loop else self.stations[-1]
        for meters, color in {0: self.look['start'], finish: self.look['finish']}.items():
            p, d, z = self.at(meters)
            d = d.normalized()
            span = self.half + .85
            for side in (-1, 1):
                pillar = p + right(d) * span * side
                self.box(pillar, d, .72, .72, self.terrain.at(pillar) - .1, z + 5.1, self.look['pillar'])
                self.box(pillar - d * .39, d, .08, .23, z + .75, z + 4.85, color, True)
            self.box(p, d, .75, 2 * span + .72, z + 4.9, z + 5.55, color, True)
            if meters == finish:
                self.add_finish(p, d, z)
                continue
            checks = round(2 * self.half)
            wide = 2 * self.half / checks
            for index in range(checks):
                if index % 2 == 0:
                    continue
                stop = min(meters + .50, self.stations[-1])
                begin = max(meters - .50, 0)
                a = index * wide - self.half
                self.poly([self.surface(begin, a + wide, .06), self.surface(stop, a + wide, .06),
                           self.surface(stop, a, .06), self.surface(begin, a, .06)], color)

    def add_finish(self, p, d, z):
        """A checkered banner hanging from the arch, readable from both sides, over a checkered line."""
        columns = 2 * max(4, round(2 * self.half / .8 / 2))
        wide = 2 * self.half / columns
        r = right(d)
        for column in range(columns):
            a = column * wide - self.half
            for row in range(3):
                color = ('F5F0FA', '140C1E')[(column + row) % 2]
                low = z + 3.55 + row * .45
                for face in (-1, 1):
                    q = p + d * face * .12
                    self.facing([v3(q + r * a, low), v3(q + r * (a + wide), low),
                                 v3(q + r * (a + wide), low + .45), v3(q + r * a, low + .45)], d * face, color)
                if row < 2:
                    near, far = (row - 1) * .6, row * .6
                    self.poly([v3(p + d * near + r * (a + wide), z + .06), v3(p + d * far + r * (a + wide), z + .06),
                               v3(p + d * far + r * a, z + .06), v3(p + d * near + r * a, z + .06)], color)

    def board(self, trap):
        """Where a trap's board stands beside its corner, or None where it has to hang over the road."""
        p, d, _ = self.at(trap['cornerMeters'])
        r = right(d.normalized())
        return next((point for distance in (self.half + gap for gap in (4, 7, 11, 15)) for side in (trap['side'], -trap['side'])
                     if self.clear(point := p + r * distance * side, 2.55)), None)

    def hides_board(self, point, radius):
        """Whether something there would come between a rider nearing a trap and its board."""
        for trap in self.route['traps']:
            board = self.board(trap)
            if board is None:
                continue
            for back in range(0, 40, 2):
                eye = self.at(trap['cornerMeters'] - back)[0]
                line = board - eye
                along = min(1, max(0, (point - eye).dot(line) / line.length_squared))
                if (point - eye - line * along).length < radius + 2.15 * along:
                    return True
        return False

    def add_traps(self):
        arrows = set()
        # On the Dog's side of a wide road; across the middle of a narrow one.
        reach = min(1.7, self.half * .65)
        middle = max(0, self.half - 1.7 - reach)
        inner, outer = middle - reach, middle + reach
        for trap in self.route['traps']:
            for m in range(math.ceil(trap['brakeMeters']) + 4, int(trap['cornerMeters']) - 2, 18):
                key = tuple(round(v / 3) for v in self.surface(m, middle))
                if key in arrows:
                    continue
                arrows.add(key)
                self.poly([self.surface(m - 2, outer, .07), self.surface(m + 1, middle, .07),
                           self.surface(m - 2, inner, .07), self.surface(m - 3, inner, .07),
                           self.surface(m, middle, .07), self.surface(m - 3, outer, .07)], WARN, True)
            p, d, z = self.at(trap['cornerMeters'])
            d = d.normalized()
            r = right(d)
            q = self.board(trap)
            if q is None:
                q = p
                post = p + r * (self.half + 1)
                self.box(post, d, .45, .45, self.terrain.at(post), z + 7.2, '494264')
                self.box((p + post) / 2, d, .4, self.half + 1.5, z + 6.9, z + 7.25, '494264')
                base = z + 4.55
            else:
                ground = self.terrain.at(q)
                base = max(z, ground) + 3.20
                self.box(q, d, .40, .38, ground - .12, base + .6, '494264')
            self.box(q, d, .40, 4.25, base, base + 2.65, WARN, True)
            self.box(q - d * .21, d, .08, 4.02, base + .115, base + 2.535, '302338')
            self.add_digits(q - d * .26, d, base + 1.32, trap['targetKmh'])

    def add_digits(self, origin, d, z, speed):
        r = right(d)
        for digit, offset in zip(str(speed), (-.68, .68)):
            for segment in DIGITS[int(digit)]:
                cross, up, horizontal = SEGMENTS[segment]
                p = origin + r * (offset + cross)
                width, height = (.80, .15) if horizontal else (.15, .83)
                self.facing([v3(p - r * width / 2, z + up - height / 2),
                             v3(p + r * width / 2, z + up - height / 2),
                             v3(p + r * width / 2, z + up + height / 2),
                             v3(p - r * width / 2, z + up + height / 2)], -d, 'FFE8C1', True)
