"""Build the road and its surroundings from a cleaned route, in local meters."""
import bisect
import math
import random

from mathutils import Vector, kdtree

from kit import Mesh, ROAD, Sky, right, v3
from looks import DEFAULT, LOOKS

GRID = 14.0
GROUND_REACH = 82.0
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
    sky.disc(*colors['disc'], depth=.94, sides=32)
    stars = random.Random(914)
    for _ in range(132):
        sky.disc(stars.uniform(0, 360), stars.uniform(colors.get('starsFrom', 12), 79), stars.uniform(.03, .13),
                 stars.choice(colors['stars']), sides=4)
    azimuth, elevation, radius = colors['disc'][:3]
    for low, high, color in colors.get('stripes', ()):  # bands of haze across a low sun
        half = radius * math.sqrt(max(0, 1 - ((low + high / 2 - elevation) / radius) ** 2)) * 1.04
        sky.inward([(azimuth - half, low), (azimuth + half, low), (azimuth + half, low + high),
                    (azimuth - half, low + high)], color, depth=.935)
    rng = random.Random(1957)
    for layer, (color, count, lowest, highest) in enumerate(colors.get('ridges', ())):
        for k in range(count):
            mesa(sky, (k + rng.uniform(.1, .9)) * 360 / count, rng.uniform(7, 24), rng.uniform(lowest, highest),
                 color, .92 - .01 * layer, rng)
    return sky


def mesa(sky, azimuth, wide, top, color, depth, rng):
    """A flat-topped silhouette standing on the horizon, sometimes with a second step on it."""
    def block(centre, half, low, high, slant):
        sky.inward([(centre - half, low), (centre + half, low), (centre + half - slant, high),
                    (centre - half + slant, high)], color, depth)
    block(azimuth, wide / 2 + top * .9, -1.6, top * .35, top * .9)
    block(azimuth, wide / 2, top * .35, top, top * .12)
    if rng.random() < .5:
        block(azimuth + rng.uniform(-.25, .25) * wide, wide * rng.uniform(.14, .28), top, top + rng.uniform(.5, 1.3), .15)


class Terrain:
    def __init__(self, world):
        # Ground under a wide road hides a coarse grid; beside a narrow one it would leave the track on a tall ledge.
        # Long routes keep larger squares to stay inside the triangle budget.
        self.grid = min(GRID, max(2 * world.half + 2, math.sqrt(world.stations[-1] * 4 * GROUND_REACH / 120_000)))
        reach, beside = GROUND_REACH / self.grid, 2 * world.half
        cells = set()
        for point in world.positions[::5] + world.positions[-1:]:
            x, y = self.cell(point)
            for i in range(-math.ceil(reach), math.ceil(reach) + 1):
                for j in range(-math.ceil(reach), math.ceil(reach) + 1):
                    if i * i + j * j <= reach * reach:
                        cells.add((x + i, y + j))
        caps = {}
        for a, b, za, zb in zip(world.positions, world.positions[1:], world.heights, world.heights[1:]):
            low = self.cell(Vector((min(a.x, b.x) - beside, min(a.y, b.y) - beside)))
            high = self.cell(Vector((max(a.x, b.x) + beside, max(a.y, b.y) + beside)))
            cap = min(za, zb) - GROUND_MARGIN
            for x in range(low[0], high[0] + 2):
                for y in range(low[1], high[1] + 2):
                    caps[x, y] = min(caps.get((x, y), cap), cap)
        self.heights = {}
        for x, y in sorted(cells):
            for key in ((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)):
                if key in self.heights:
                    continue
                px, py = key[0] * self.grid, key[1] * self.grid
                _, index, distance = world.road.find((px, py, 0))
                relief = math.sin(px / 42) * math.cos(py / 56) * min(12, distance / 6)
                height = world.heights[index] - .65 + relief
                self.heights[key] = min(height, caps.get(key, height))
        rng = random.Random(631)
        for x, y in sorted(cells):
            a, b, c, d = ((i * self.grid, j * self.grid, self.heights[i, j])
                          for i, j in ((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)))
            color = rng.choice(world.look['ground'])
            world.poly([a, b, c], color)
            world.poly([a, c, d], color)
        if 'cliffs' in world.look:
            self.add_cliffs(world, cells)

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

    def cell(self, point):
        return math.floor(point.x / self.grid), math.floor(point.y / self.grid)

    def at(self, point):
        x, y = self.cell(point)
        u, v = point.x / self.grid - x, point.y / self.grid - y
        a, c = self.heights[x, y], self.heights[x + 1, y + 1]
        if u >= v:
            return a * (1 - u) + self.heights[x + 1, y] * (u - v) + c * v
        return a * (1 - v) + self.heights[x, y + 1] * (v - u) + c * u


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
        self.terrain = Terrain(self)
        self.add_road()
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
        for meters in (*range(0, int(self.stations[-1]), 4), self.stations[-1]):
            for across in (self.half * k / 3 for k in (-3, -2, 0, 2, 3)):
                x, y, z = self.surface(meters, across)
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
                self.ribbon(a, da, b, db, lo, hi, za + .027, zb + .027, self.look['edge'])
                edge_a, edge_b = a + right(da) * side * half, b + right(db) * side * half
                bottom_a = self.deck_base(edge_a, za)
                bottom_b = self.deck_base(edge_b, zb)
                self.facing([v3(edge_a, za), v3(edge_a, bottom_a), v3(edge_b, bottom_b), v3(edge_b, zb)],
                            right(da) * side, self.look['bank'])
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

    def deck_base(self, edge, height):
        ground = self.terrain.at(edge)
        return ground - .08 if height - ground < 4 else height - .85

    def clear(self, point, radius):
        return self.road.find(v3(point, 0))[2] > self.half + radius + 1.6

    def add_scenery(self):
        rng = random.Random(717)
        scenery = []
        spacing = max(19, round(self.stations[-1] / 400))
        farther = getattr(self, self.route.get('farther', self.look['farther']))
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

    def boulder(self, point, size, rng):
        ground = self.terrain.at(point)
        for k in range(rng.randrange(2, 4)):
            spot = point + Vector((rng.uniform(-size, size), rng.uniform(-size, size))) * .45
            radius = size * (.75 - .16 * k)
            self.tower(spot, radius, ground - 1, ground + radius * rng.uniform(.6, 1.1),
                       rng.choice(('733047', '8A3A48', 'A04C45')), sides=6, top=radius * .55)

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
            q = next((point for distance in (self.half + gap for gap in (4, 7, 11, 15)) for side in (trap['side'], -trap['side'])
                      if self.clear(point := p + r * distance * side, 2.55)), None)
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
