"""The ground of a Route with the sea along one side of it: land that falls away to flat water on that side and
stays above it on the other. route_world.py builds it for a route whose settings name a `sea`."""
import math
import random
import zlib

from mathutils import Vector, kdtree

# Sea level lies this far below the lowest road.
SEA_DROP = 3.0
# Squares of ground near the road come in blocks of this many; farther out a block is one square.
BLOCK = 4
# How far from the road land and sea are drawn: past the haze.
FAR = 370.0
# The sea side: a level ledge this wide beyond the road's edge, for railings and crowds, then a face down to the water.
LEDGE, LEDGE_DROP = 3.5, .55
# The land side has level ground this wide under the grid, so no gap opens beside the road.
APRON, APRON_DROP = 12.0, .72
# Past the ledge the squares of ground drop away this steeply, out of sight behind the face.
FALL = 2.5
# Meters of road to each piece of shore.
PIECE = 6.0


def noise(*key):
    """A number from 0 to 1, the same for the same place every time."""
    return zlib.crc32(repr(key).encode()) / 0xFFFFFFFF


class Ground:
    """A grid of heights, `grid` meters a square."""

    def cell(self, point):
        return math.floor(point.x / self.grid), math.floor(point.y / self.grid)

    def has(self, point):
        x, y = self.cell(point)
        return all(key in self.heights for key in ((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)))

    def at(self, point):
        """The height of the ground at `point`, which must be among the squares the road's own ground is made of."""
        x, y = self.cell(point)
        u, v = point.x / self.grid - x, point.y / self.grid - y
        a, c = self.heights[x, y], self.heights[x + 1, y + 1]
        if u >= v:
            return a * (1 - u) + self.heights[x + 1, y] * (u - v) + c * v
        return a * (1 - v) + self.heights[x, y + 1] * (v - u) + c * u


class SeaTerrain(Ground):
    def __init__(self, world, grid, reach, margin):
        """`grid`: meters across a square. `reach`: how far out the squares stay that small.
        `margin`: how far below the road the ground beside it lies."""
        self.world, self.grid, self.margin = world, grid, margin
        self.side = 1 if world.sea == 'right' else -1
        self.sea_level = min(world.heights) - SEA_DROP
        last = len(world.positions) - 1
        # Past either end of the road the shore runs straight on, the way the road was heading over its last stretch.
        self.ends = {0: world.positions[min(30, last)] - world.positions[0],
                     last: world.positions[last] - world.positions[max(last - 30, 0)]}
        # A sparse copy of the road, to average the height of the country far inland.
        stride = max(1, len(world.positions) // max(1, int(world.stations[-1] / 30)))
        self.sparse = kdtree.KDTree(len(world.positions[::stride]))
        for k, point in enumerate(world.positions[::stride]):
            self.sparse.insert((point.x, point.y, 0), k)
        self.sparse.balance()
        self.sparse_heights = world.heights[::stride]

        fine = {(x // BLOCK, y // BLOCK) for x, y in self.near(reach)}
        block = grid * BLOCK
        far = set()
        span = math.ceil(FAR / block)
        for point in world.positions[::20] + world.positions[-1:]:
            x, y = math.floor(point.x / block), math.floor(point.y / block)
            for i in range(-span, span + 1):
                for j in range(-span, span + 1):
                    if i * i + j * j <= (FAR / block + .7) ** 2:
                        far.add((x + i, y + j))
        far -= fine

        self.caps = self.supports()
        self.heights = {}
        for bx, by in sorted(fine):
            for i in range(BLOCK + 1):
                for j in range(BLOCK + 1):
                    self.height_at((bx * BLOCK + i, by * BLOCK + j))
        for bx, by in sorted(far):
            for i, j in ((0, 0), (1, 0), (1, 1), (0, 1)):
                self.height_at(((bx + i) * BLOCK, (by + j) * BLOCK))
        # Where small squares meet a large one, their edge follows its straight edge, so no crack opens between them.
        for bx, by in sorted(fine):
            corners = [(bx * BLOCK + i * BLOCK, by * BLOCK + j * BLOCK) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))]
            for k, (dx, dy) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
                if (bx + dx, by + dy) in fine:
                    continue
                a, b = corners[k], corners[(k + 1) % 4]
                for n in range(1, BLOCK):
                    key = tuple(a[c] + (b[c] - a[c]) * n // BLOCK for c in (0, 1))
                    self.heights[key] = self.heights[a] + (self.heights[b] - self.heights[a]) * n / BLOCK
        self.build(fine, far)
        self.shore()

    def near(self, reach):
        cells, radius = set(), reach / self.grid
        for point in self.world.positions[::5] + self.world.positions[-1:]:
            x, y = self.cell(point)
            for i in range(-math.ceil(radius), math.ceil(radius) + 1):
                for j in range(-math.ceil(radius), math.ceil(radius) + 1):
                    if i * i + j * j <= radius * radius:
                        cells.add((x + i, y + j))
        return cells

    def supports(self):
        """The corners of the squares the road lies in, and the highest each may be without crossing it."""
        world, caps, beside = self.world, {}, self.world.half + 1.5
        stretches = list(zip(world.positions, world.positions[1:], world.heights, world.heights[1:]))
        stretches += [(start, end, z, z) for start, end, _, z in world.run_offs()]
        for a, b, za, zb in stretches:
            low = self.cell(Vector((min(a.x, b.x) - beside, min(a.y, b.y) - beside)))
            high = self.cell(Vector((max(a.x, b.x) + beside, max(a.y, b.y) + beside)))
            cap = min(za, zb) - self.margin
            for x in range(low[0], high[0] + 2):
                for y in range(low[1], high[1] + 2):
                    caps[x, y] = min(caps.get((x, y), cap), cap)
        return caps

    def is_sea(self, point, index=None):
        """Whether `point` is on the sea's side of the road nearest to it."""
        world = self.world
        if index is None:
            index = world.road.find((point.x, point.y, 0))[1]
        heading = self.ends.get(index) or world.headings[index]
        road = world.positions[index]
        right_of_road = heading.y * (point.x - road.x) - heading.x * (point.y - road.y)
        return right_of_road * self.side > 0

    def height_at(self, key):
        if key in self.heights:
            return
        world = self.world
        point = Vector((key[0] * self.grid, key[1] * self.grid))
        _, index, distance = world.road.find((point.x, point.y, 0))
        beside = world.heights[index] - .65
        if self.is_sea(point, index):
            flat = world.half + 1
            height = max((world.heights[i] - .65 - max(0, d - flat) * FALL
                          for _, i, d in world.road.find_range((point.x, point.y, 0), 60)), default=-1e9)
            if height < self.sea_level:
                height = self.sea_level - 2.2
            elif height < beside - 3:  # a broken edge to the cliffs
                height = max(self.sea_level - 1, height + (noise(*key) - .5) * 5)
            height = min(height, self.caps.get(key, height))
        elif key in self.caps:
            height = min(beside, self.caps[key])
        else:
            if distance > 30:
                beside += (self.country(point) - .65 - beside) * min(1, (distance - 30) / 50)
            relief = math.sin(point.x / 42) * math.cos(point.y / 56) * min(8, distance / 6)
            rise = min(9, max(0, distance - 35) * .07) * (.6 + .4 * math.sin(point.x / 95 + point.y / 71))
            height = max(beside + relief + rise, self.sea_level + 1.8)
        self.heights[key] = height

    def reach_out(self, point, way, far):
        """How far out from the road at `point` toward `way` a strip can go, up to `far`, before another stretch is nearer."""
        while far > self.world.half + .5:
            there = point + way * far
            if self.world.road.find((there.x, there.y, 0))[2] > far - 1.5:
                break
            far -= 1
        return far

    def shore(self):
        """The strips along the road itself: on the sea side a ledge and the face below it, on the other level ground.
        They put the water in sight just past the railings, which the large squares of ground can't."""
        world, level, half = self.world, self.sea_level, self.world.half
        length = world.stations[-1]
        pieces = max(1, round(length / PIECE))
        before = None
        for k in range(pieces + 1):
            point, heading, z = world.at(k * length / pieces)
            heading = heading.normalized()
            way = Vector((heading.y, -heading.x)) * self.side
            top = z - LEDGE_DROP
            drop = top - (level - 1)
            # A beach where the road is low, a steep rock face where it is high.
            run = drop * 1.1 if drop < 8 else min(15, 8.8 + (drop - 8) * .1)
            knock = noise(0 if world.loop and k == pieces else k)
            edge = self.reach_out(point, way, half + LEDGE)
            middle = self.reach_out(point, way, edge + run * (.3 + .3 * knock))
            foot = self.reach_out(point, way, max(middle, edge + run * (.85 + .3 * knock)))

            def at(across, height, out=way):
                spot = point + out * across
                return Vector((spot.x, spot.y, height))

            land = self.reach_out(point, -way, half + APRON)
            now = (at(half, top), at(edge, top), at(middle, top - drop * (.35 + .3 * knock)), at(foot, level - 1),
                   at(half, z - APRON_DROP, -way), at(land, z - APRON_DROP, -way))
            if before:
                self.piece(before, now, way, k, drop)
            before = now

    def piece(self, a, b, way, k, drop):
        """One length of shore between the cross-sections `a` and `b`."""
        world, level = self.world, self.sea_level
        colors, grass = world.look['sea'], world.look['ground']
        up = (0, 0, 1)
        world.facing([a[0], a[1], b[1], b[0]], up, colors['sand'][k % 2] if a[1].z < level + 2.6 else grass[k % len(grass)])
        world.facing([a[4], a[5], b[5], b[4]], up, grass[(k + 1) % len(grass)])
        out = (way.x, way.y, .6)
        tones = colors['sand'] if drop < 8 else colors['rock']
        for upper, lower in ((1, 2), (2, 3)):
            # Layers of rock lying level, each changing its tone only now and then.
            tone = int(noise(k // 7, upper) * len(tones))
            world.facing([a[upper], b[upper], b[lower]], out, tones[tone % len(tones)])
            world.facing([a[upper], b[lower], a[lower]], out, tones[tone % len(tones)])

        def waterline(section):
            """Where the face meets the water."""
            high, low = (section[1], section[2]) if section[2].z < level else (section[2], section[3])
            return high.lerp(low, max(0, min(1, (high.z - level) / max(.01, high.z - low.z))))

        surf = Vector((way.x, way.y, 0)) * 1.6
        lift = Vector((0, 0, .08))
        p, q = waterline(a) + lift, waterline(b) + lift
        world.facing([p, q, q + surf, p + surf], up, colors['foam'])

    def country(self, point):
        """The height of the road round about, the nearer the road the more it counts."""
        total = weights = 0
        for _, k, d in self.sparse.find_range((point.x, point.y, 0), FAR + 60):
            weight = max(d, 10) ** -4
            total += self.sparse_heights[k] * weight
            weights += weight
        return total / weights if weights else min(self.world.heights)

    def build(self, fine, far):
        rng = random.Random(1225)
        for bx, by in sorted(fine):
            wet = False
            for i in range(BLOCK):
                for j in range(BLOCK):
                    x, y = bx * BLOCK + i, by * BLOCK + j
                    wet |= self.square(((x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)), rng)
            if wet:
                self.water(bx, by, rng, near=True)
        for bx, by in sorted(far):
            corners = tuple(((bx + i) * BLOCK, (by + j) * BLOCK) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1)))
            if self.square(corners, rng):
                self.water(bx, by, rng, near=False)

    def square(self, keys, rng):
        """Draws one square of land, and says whether any of it is under water."""
        a, b, c, d = (Vector((i * self.grid, j * self.grid, self.heights[i, j])) for i, j in keys)
        colors, level = self.world.look['sea'], self.sea_level
        wet = False
        for corners in ((a, b, c), (a, c, d)):
            low, high = min(p.z for p in corners), max(p.z for p in corners)
            wet |= low < level
            if high < level - .05:
                continue
            steep = (corners[1] - corners[0]).cross(corners[2] - corners[0]).normalized().z
            if low < level + 1.2 and high < level + 2.8:
                color = rng.choice(colors['sand'])
            elif steep < .74:  # bands of rock, level with one another
                color = colors['rock'][int((low + high) / 7) % len(colors['rock'])]
            elif steep < .9:
                color = colors['slope']
            else:
                color = rng.choice(self.world.look['ground'])
            self.world.poly(list(corners), color)
            if low < level < high:
                self.foam(corners, colors['foam'])
        return wet

    def foam(self, corners, color):
        """A white line where a triangle of land meets the water, spreading away from the shore."""
        level = self.sea_level
        crossing = [a.lerp(b, (level - a.z) / (b.z - a.z)) for a, b in zip(corners, corners[1:] + corners[:1])
                    if (a.z - level) * (b.z - level) < 0]
        if len(crossing) != 2:
            return
        p, q = crossing
        normal = (corners[1] - corners[0]).cross(corners[2] - corners[0])
        out = Vector((normal.x, normal.y, 0))
        if out.length < 1e-6:
            return
        out = out.normalized() * 1.4
        lift = Vector((0, 0, .08))
        self.world.facing([p + lift, q + lift, q + out + lift, p + out + lift], (0, 0, 1), color)

    def water(self, bx, by, rng, near):
        block, level = self.grid * BLOCK, self.sea_level
        x, y = bx * block, by * block
        colors = self.world.look['sea']
        tone = colors['water'][int(noise(bx, by) * len(colors['water']))]
        self.world.poly([(x, y, level), (x + block, y, level), (x + block, y + block, level), (x, y + block, level)], tone)
        if not near:
            return
        for _ in range(3):  # ripples
            px, py = x + rng.uniform(4, block - 4), y + rng.uniform(4, block - 4)
            point = Vector((px, py))
            if not self.has(point) or self.at(point) > level - .5:
                continue
            long, wide = rng.uniform(1.2, 3.2), rng.uniform(.14, .26)
            self.world.poly([(px - long, py, level + .05), (px, py - wide, level + .05),
                             (px + long, py, level + .05), (px, py + wide, level + .05)], colors['ripple'])
