"""Shared track builder: turns a list of corners into a road with Shortcuts that peel off its side, plus mesh,
export and preview helpers. Each Region's build.py supplies the corners, colors and scenery.

Coordinates are meters, Z up. `right` offsets are positive to the rider's right.
"""
import bisect, bpy, json, math, random
from collections import defaultdict
from pathlib import Path
from mathutils import Vector, kdtree

ROAD = 6.0   # half width of the main road
DECK = 3.5   # half width of a Shortcut
DOG = 1.4    # the Dog rides this far right of the centre line (RaceTrack.DogLane)
MAX_SLOPE = .15 # steepest hill the trainer simulates (sim.maxSlope in the app)
TILE = 120.0 # meshes are split into square tiles so Unity can cull what is off screen

def right(d): return Vector((d.y, -d.x))
def v3(p, z): return (p.x, p.y, z)
def slopes(points, length, steps=24):
    """Average rise over run in equal steps along a path, for the trainer to simulate."""
    at = lambda k: points[round(k * (len(points) - 1) / steps)][2]
    return [round((at(k + 1) - at(k)) * steps / length, 4) for k in range(steps)]
def rgb(c): return tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)

class Mesh:
    """Colored polygons. `tiled` splits them by position; otherwise it is all one object."""
    def __init__(self, tiled=True):
        self.tiles, self.tiled = defaultdict(lambda: ([], [], [], [])), tiled
    def poly(self, vs, color, lit=False):
        c = sum((Vector(v) for v in vs), Vector((0, 0, 0))) / len(vs)
        v, f, col, slot = self.tiles[(math.floor(c.x / TILE), math.floor(c.y / TILE)) if self.tiled else (0, 0)]
        o = len(v)
        v.extend(tuple(p) for p in vs)
        f.append(tuple(range(o, o + len(vs))))
        col.append(color); slot.append(int(lit))
    def facing(self, vs, toward, color, lit=False):
        """A polygon wound so that it is visible from the direction `toward`."""
        n = (Vector(vs[1]) - Vector(vs[0])).cross(Vector(vs[2]) - Vector(vs[1]))
        t = Vector(toward) if len(toward) == 3 else Vector((toward[0], toward[1], 0))
        self.poly(vs if n.dot(t) > 0 else vs[::-1], color, lit)
    def box(self, p, d, along, across, z0, z1, color, lit=False):
        """A box centred on p, `along` the direction d; no underside."""
        r = right(d)
        q = [p + d * along / 2 * i + r * across / 2 * j for i, j in [(-1, 1), (1, 1), (1, -1), (-1, -1)]]
        self.poly([v3(x, z1) for x in q], color, lit)
        for i in range(4):
            a, b = q[i], q[(i + 1) % 4]
            self.poly([v3(a, z0), v3(b, z0), v3(b, z1), v3(a, z1)], color, lit)
    def ribbon(self, a, da, b, db, lo, hi, za, zb, color, lit=False):
        """One road-like quad between two stations; lo..hi is meters right of the line."""
        ra, rb = right(da), right(db)
        self.poly([v3(a + ra * hi, za), v3(b + rb * hi, zb), v3(b + rb * lo, zb), v3(a + ra * lo, za)], color, lit)
    def tower(self, p, r, z0, z1, color, lit=False, sides=8, top=None):
        """An upright prism, or a cone-like shape when `top` radius differs."""
        unit = [Vector((math.cos(2 * math.pi * k / sides), math.sin(2 * math.pi * k / sides))) for k in range(sides)]
        t = r if top is None else top
        for k in range(sides):
            a, b = unit[k], unit[(k + 1) % sides]
            self.poly([v3(p + a * r, z0), v3(p + b * r, z0), v3(p + b * t, z1), v3(p + a * t, z1)], color, lit)
        if t > .01: self.poly([v3(p + a * t, z1) for a in unit], color, lit)
    def arrow(self, p, d, face, z, size, color):
        """A lit chevron standing up, pointing along d, facing the direction `face`."""
        for s in (-1, 1):
            tip, tail, w = p + d * size * .5, p - d * size * .5, size * .38
            self.facing([v3(tip, z), v3(tip - d * w, z), v3(tail - d * w * .2, z + s * size), v3(tail + d * w * .8, z + s * size)], face, color, True)
    def triangles(self): return sum(len(f) - 2 for t in self.tiles.values() for f in t[1])
    def build(self, name):
        mats = [bpy.data.materials.get(n) or bpy.data.materials.new(n) for n in ('Base', 'Emissive')]
        for (x, y), (v, f, col, slot) in self.tiles.items():
            me = bpy.data.meshes.new(name)
            me.from_pydata(v, [], f)
            for mat in mats: me.materials.append(mat)
            me.polygons.foreach_set('material_index', slot)
            layer = me.color_attributes.new(name='Col', type='BYTE_COLOR', domain='CORNER')
            flat = []
            for face, c in zip(f, col): flat.extend(rgb(c) * len(face))
            layer.data.foreach_set('color', flat)
            me.update()
            bpy.context.scene.collection.objects.link(bpy.data.objects.new(f'{name}_{x}_{y}', me))

class Track(Mesh):
    def __init__(self, script, corners, radii, themes, peaks, start_to_fork):
        super().__init__()
        self.src = Path(script).resolve().parent
        self.out = self.src.parents[2] / 'runtime' / self.src.parent.name / self.src.name
        self.out.mkdir(parents=True, exist_ok=True)
        self.themes = themes
        self._road(corners, radii, start_to_fork)
        self._shortcuts(peaks)

    # ------------------------------------------------------------ main road: corners joined by arcs
    def _road(self, corners, radii, start_to_fork):
        n, pieces = len(corners), []
        for i in range(n):
            p, a, b = corners[i - 1], corners[i], corners[(i + 1) % n]
            din, dout = (a - p).normalized(), (b - a).normalized()
            turn = math.atan2(din.x * dout.y - din.y * dout.x, din.dot(dout))
            radius = random.uniform(*radii)
            reach = min((a - p).length, (b - a).length, 400) / 2 - 22  # Shortcuts leave and rejoin on the straights
            pieces.append(dict(corner=a, din=din, dout=dout, turn=turn, r=radius, t=radius * math.tan(abs(turn) / 2), reach=min(reach, 178)))
            assert pieces[-1]['t'] < reach, f'corner {i} is too tight'
        def arc(c):
            start, h = c['corner'] - c['din'] * c['t'], math.atan2(c['din'].y, c['din'].x)
            r, steps = math.copysign(c['r'], c['turn']), math.ceil(abs(c['turn']) * c['r'] / 2)
            return [start + Vector((r * (math.sin(h + c['turn'] * k / steps) - math.sin(h)),
                                    r * (math.cos(h) - math.cos(h + c['turn'] * k / steps)))) for k in range(steps + 1)]
        first = pieces[1]  # the first corner after the start line
        origin = first['corner'] - first['din'] * (first['reach'] + start_to_fork)
        self.corners = pieces[1:] + pieces[:1]
        main = [origin]
        def straight(to):
            frm = main[-1]
            k = max(1, round((to - frm).length / 2))
            main.extend(frm.lerp(to, j / k) for j in range(1, k + 1))
        for c in self.corners:
            pts = arc(c)
            straight(pts[0])
            main.extend(pts[1:])
        straight(origin)
        main.pop()
        self.main = main = [Vector((round(p.x, 3), round(p.y, 3))) for p in main]
        self.n = len(main)
        self.station = [0.0]
        for i in range(self.n): self.station.append(self.station[-1] + (main[(i + 1) % self.n] - main[i]).length)
        self.lap = self.station[-1]
        self.kd_main = kdtree.KDTree(self.n)
        for i, p in enumerate(main): self.kd_main.insert((p.x, p.y, 0), i)
        self.kd_main.balance()
        self.heading = [(main[(i + 1) % self.n] - main[i - 1]).normalized() for i in range(self.n)]

    def locate(self, p):
        best = (1e9, 0)
        for i in range(self.n):
            a, b = self.main[i], self.main[(i + 1) % self.n]
            d = b - a
            f = max(0, min(1, (p - a).dot(d) / d.length_squared))
            best = min(best, ((a + d * f - p).length, self.station[i] + f * d.length))
        return best[1]
    def at(self, m):
        """Position and heading on the main centre line at m meters."""
        m %= self.lap
        i = min(self.n - 1, bisect.bisect_right(self.station, m) - 1)
        a, b = self.main[i], self.main[(i + 1) % self.n]
        d = (b - a).normalized()
        return a + d * (m - self.station[i]), d
    def off_main(self, p): return self.kd_main.find((p.x, p.y, 0))[2]
    def off_lane(self, p):
        _, i, dist = self.kd_lane.find((p.x, p.y, 0))
        return dist, self.lane_pts[i][1]
    def clear(self, p, margin): return self.off_main(p) > ROAD + margin and self.off_lane(p)[0] > DECK + margin
    def segments(self):
        for i in range(self.n):
            j = (i + 1) % self.n
            yield self.main[i], self.heading[i], self.main[j], self.heading[j]

    # ------------------------------------------------------------ Shortcuts
    def _shortcuts(self, peaks):
        """Each starts and ends exactly on the Dog's own line, heading along the road, so there is no sideways hop."""
        self.cuts = []
        for k, c in enumerate(self.corners):
            a, b, R = c['corner'] - c['din'] * c['reach'], c['corner'] + c['dout'] * c['reach'], 78
            p0, p3 = a + right(c['din']) * DOG, b + right(c['dout']) * DOG
            p1, p2 = p0 + c['din'] * R, p3 - c['dout'] * R
            curve = [p0 * (1 - t) ** 3 + p1 * 3 * t * (1 - t) ** 2 + p2 * 3 * t * t * (1 - t) + p3 * t ** 3 for t in [j / 400 for j in range(401)]]
            d = [0.0]
            for q, w in zip(curve, curve[1:]): d.append(d[-1] + (w - q).length)
            flat, j, m = [], 0, round(d[-1] / 2)
            for s in range(m + 1):
                x = d[-1] * s / m
                while j < 399 and d[j + 1] < x: j += 1
                flat.append(curve[j].lerp(curve[j + 1], (x - d[j]) / (d[j + 1] - d[j])))
            off = [i for i, p in enumerate(flat) if self.off_main(p) > ROAD + DECK + 1.5]
            lo, hi, theme = off[0], off[-1], k % len(self.themes)
            span = (hi - lo) * d[-1] / m
            peak = min(peaks[theme], MAX_SLOPE * .98 * span / math.pi)  # this hill is steepest at pi * peak / span
            z = [peak * math.sin(math.pi * (i - lo) / (hi - lo)) ** 2 if lo < i < hi else 0 for i in range(len(flat))]
            pts = [(round(p.x, 3), round(p.y, 3), round(h, 3)) for p, h in zip(flat, z)]
            length = sum(math.dist(q, w) for q, w in zip(pts, pts[1:]))
            P = [Vector(p[:2]) for p in pts]
            self.cuts.append(dict(
                id=f'{self.themes[theme]}-{k + 1}', entryMeters=round(self.locate(a), 2), exitMeters=round(self.locate(b), 2),
                lengthMeters=round(length, 2), gateMeters=round(lo * length / (len(pts) - 1), 2), points=pts, lo=lo, hi=hi, theme=theme,
                side=1 if c['turn'] < 0 else -1, P=P, Z=[p[2] for p in pts],
                D=[(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized() for i in range(len(P))]))
        self.lane_pts = [(p, z) for c in self.cuts for p, z in zip(c['P'], c['Z'])]
        self.kd_lane = kdtree.KDTree(len(self.lane_pts))
        for i, (p, _) in enumerate(self.lane_pts): self.kd_lane.insert((p.x, p.y, 0), i)
        self.kd_lane.balance()

    def curb(self, lo, hi, color):
        """Lit lines down both road edges, open where a Shortcut leaves or joins."""
        for a, da, b, db in self.segments():
            for s in (-1, 1):
                dist, z = self.off_lane((a + b) / 2 + right(da) * s * (ROAD - .4))
                if dist < DECK + .2 and z < .6: continue
                self.ribbon(a, da, b, db, *sorted((s * lo, s * hi)), .04, .04, color, True)
    def outside_road(self, c, i, s): return self.off_main(c['P'][i] + right(c['D'][i]) * s * DECK) > ROAD + .3
    def ramp_chevrons(self, c, color):
        P, D, Z = c['P'], c['D'], c['Z']
        for i in (c['lo'] - 4, c['lo'], c['lo'] + 4, c['lo'] + 8):
            for s in (-1, 1):
                tip, tail = P[i] + D[i] * 1.6, P[i] + right(D[i]) * s * 1.8 - D[i] * .4
                self.facing([v3(tip, Z[i + 1] + .05), v3(tail, Z[i] + .05), v3(tail - D[i] * .8, Z[i] + .05), v3(tip - D[i] * .8, Z[i] + .05)], (0, 0, 1), color, True)
    def fork_sign(self, c, board, arrows, base=0):
        """A lit arrow board on the wedge between road and ramp."""
        g, d = c['lo'], c['D'][c['lo']]
        toward = right(d) * c['side']
        q = c['P'][g + 4] - toward * (DECK + 1.5)
        self.box(q, d, .3, .3, base, 2.2, board)
        self.box(q + d * .2, d, .2, 4.2, 2.0, 5.2, board)
        for k in (-1, 1): self.arrow(q + toward * k * .95, toward, -d, 3.6, 1.2, arrows)
    def open_road(self, m, run):
        """True where the road is straight for `run` meters and no Shortcut is near."""
        return all(self.off_lane(self.at(m + x)[0])[0] > 16 and self.at(m + x)[1].dot(self.at(m)[1]) > .9999 for x in range(0, int(run) + 1, 4))

    # ------------------------------------------------------------ output
    def save(self, sky, provenance, budget=260_000, **extra):
        keys = ('id', 'entryMeters', 'exitMeters', 'lengthMeters')
        (self.out / 'layout.json').write_text(json.dumps(dict(lapMeters=round(self.lap, 2), shortcuts=[{**{k: c[k] for k in keys}, 'slopes': slopes(c['points'], c['lengthMeters'])} for c in self.cuts]), indent=2) + '\n')
        (self.out / 'racing-line.json').write_text(json.dumps(dict(closed=True, lengthMeters=self.lap, points=[[p.x, p.y, 0] for p in self.main],
            shortcuts=[{k: c[k] for k in (*keys, 'gateMeters', 'points')} for c in self.cuts])))
        meta = dict(id=self.src.parent.name, revision=self.src.name, role='race environment', triangles=self.triangles(), tiles=len(self.tiles),
                    skyTriangles=sky.triangles(), lapMeters=round(self.lap, 2), shortcuts=len(self.cuts), materials=['Base', 'Emissive'], provenance=provenance, **extra)
        (self.src / 'meta.json').write_text(json.dumps(meta, indent=2) + '\n')
        print('META', meta)
        # The promises Unity and the app rely on.
        assert self.triangles() < budget
        previous = 0
        for c in self.cuts:
            assert c['entryMeters'] >= previous and c['exitMeters'] > c['entryMeters'], c['id']
            previous = c['exitMeters']
            assert all(abs(b[2] - a[2]) <= MAX_SLOPE * math.dist(a[:2], b[:2]) for a, b in zip(c['points'], c['points'][1:])), c['id']
            assert c['lengthMeters'] < c['exitMeters'] - c['entryMeters'], c['id']
            for q, m in ((c['points'][0], c['entryMeters']), (c['points'][-1], c['exitMeters'])):
                p, d = self.at(m)
                assert (p + right(d) * DOG - Vector(q[:2])).length < .1, c['id']
        for mesh, name in ((sky, 'sky'), (self, 'track')):  # track last, so the previews show it
            bpy.ops.wm.read_factory_settings(use_empty=True)
            mesh.build(name)
            if mesh is self:
                for i in (0, 100, 200):
                    o = bpy.data.objects.new(f'rl_check_{i}', None); o.location = v3(self.main[i], 0); bpy.context.scene.collection.objects.link(o)
            bpy.ops.export_scene.fbx(filepath=str(self.out / f'{name}.fbx'), axis_forward='-Z', axis_up='Y', apply_unit_scale=True,
                                     apply_scale_options='FBX_SCALE_UNITS', bake_space_transform=True, mesh_smooth_type='FACE', use_mesh_modifiers=True)
        self._previews()

    def _previews(self):
        scene = bpy.context.scene
        scene.render.engine = 'BLENDER_WORKBENCH'
        scene.view_settings.view_transform = 'Standard'
        scene.display.shading.light = 'FLAT'
        scene.display.shading.color_type = 'VERTEX'
        scene.world = bpy.data.worlds.new('Night')
        cam = bpy.data.objects.new('Lens', bpy.data.cameras.new('Lens'))
        scene.collection.objects.link(cam); scene.camera = cam
        cam.data.type = 'ORTHO'; cam.data.clip_end = 5000
        xs, ys = [p.x for p in self.main], [p.y for p in self.main]
        whole = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2))
        fork = self.cuts[0]['P'][len(self.cuts[0]['P']) // 2]
        for name, centre, scale, res in (('preview', whole, max(max(xs) - min(xs), max(ys) - min(ys)) + 200, 2000), ('fork', fork, 330, 1400)):
            cam.location = (centre.x, centre.y, 1000)
            cam.data.ortho_scale = scale
            scene.render.resolution_x = scene.render.resolution_y = res
            scene.render.filepath = str(self.src / f'{name}.png')
            bpy.ops.render.render(write_still=True)

class Sky(Mesh):
    """Backdrop drawn around the camera, so it never gets closer: night gradient, then whatever the Region adds."""
    R = 345
    def __init__(self, bands):
        """`bands`: (elevation in degrees, color) from below the horizon up to overhead."""
        super().__init__(tiled=False)
        for (e0, c0), (e1, _) in zip(bands, bands[1:]):
            for k in range(24):
                a, b = 360 * k / 24, 360 * (k + 1) / 24
                self.inward([(a, e0), (b, e0), (b, e1), (a, e1)], c0, depth=1.0)
    def point(self, az, el, depth):
        a, e, r = math.radians(az), math.radians(el), self.R * depth
        return (r * math.cos(e) * math.cos(a), r * math.cos(e) * math.sin(a), r * math.sin(e))
    def inward(self, angles, color, depth=.97):
        pts = [self.point(a, e, depth) for a, e in angles]
        self.facing(pts, tuple(-sum(p[k] for p in pts) for k in range(3)), color)
    def disc(self, az, el, r, color, depth=.95, sides=20):
        self.inward([(az + r * math.cos(2 * math.pi * k / sides) / math.cos(math.radians(el)), el + r * math.sin(2 * math.pi * k / sides)) for k in range(sides)], color, depth)
