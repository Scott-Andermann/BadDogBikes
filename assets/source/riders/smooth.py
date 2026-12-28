"""Smooth rider geometry. Build in rest coordinates and finish one joint at a time."""
import kit
import bpy, bmesh
from math import *
from mathutils import Matrix, Vector as V
from mathutils.bvhtree import BVHTree
PLUM, COAT, COAT_LIT, CREAM, CREAM_LO = '180F24', '392747', '4A355C', 'FFE3BB', 'E3BC98'
WHITE, CORAL, CORAL_LO, LILAC = 'F5F0FA', 'FF786A', 'C9505C', 'B9ACC9'
SLATE, SLATE_LIT, BLUE = '59668E', '7280A8', '72B8FF'
CYAN, GOLD, BRONZE = '54DDF0', 'F2CB68', 'BD7535'
RED, RED_LO, PEACH, PEACH_LO = 'FF5A6E', 'C93B58', 'FFD394', 'E0A066'
SEAT, HEAD, NECK, CRANK = (0, -.24, .79), V((0, .16, 1.57)), V((0, .105, 1.325)), (0, -.06, .35)
BONE = .382  # thigh and shin length


# --- mesh building ---------------------------------------------------------

def rgb(c):
    kit.m.palette.add(c)
    return V([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def paint(o, color):
    """color is a hex string, or a function of the vertex position returning one."""
    m = o.data
    if m.color_attributes.get('Color'):
        return o
    a = m.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    for loop in m.loops:
        c = rgb(color(m.vertices[loop.vertex_index].co) if callable(color) else color)
        under = max(0, -m.vertices[loop.vertex_index].normal.z)
        a.data[loop.index].color_srgb = (*(c * (1 - .14 * under)), 1)
    return o


def face_outward(bm):
    """Blender guesses wrong on shells with an open end, and Unity draws inside-out faces as holes.
    Measure each connected piece's volume with its open ends capped, and flip the negative ones."""
    def walk(start, step):
        found, todo = {start}, [start]
        while todo:
            for x in step(todo.pop()):
                if x not in found:
                    found.add(x)
                    todo.append(x)
        return found
    left = set(bm.faces)
    while left:
        piece = walk(next(iter(left)), lambda f: [g for e in f.edges for g in e.link_faces])
        left -= piece
        volume = sum(a.co.dot(b.co.cross(c.co)) for f in piece for a, b, c in zip([f.verts[0]] * len(f.verts), f.verts[1:], f.verts[2:]))
        rims = {e for f in piece for e in f.edges if e.is_boundary}
        while rims:
            rim = walk(next(iter(rims)), lambda e: [x for v in e.verts for x in v.link_edges if x.is_boundary])
            rims -= rim
            middle = sum((v.co for e in rim for v in e.verts), V()) / (2 * len(rim))
            for e in rim:
                loop = e.link_loops[0]
                volume += middle.dot(loop.link_loop_next.vert.co.cross(loop.vert.co))
        if volume < 0:
            bmesh.ops.reverse_faces(bm, faces=list(piece))


def mesh(verts, faces, color):
    m = bpy.data.meshes.new('part')
    m.from_pydata([tuple(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    face_outward(bm)
    bm.to_mesh(m)
    bm.free()
    m.shade_smooth()
    m.materials.append(mat)
    o = bpy.data.objects.new('part', m)
    sc.collection.objects.link(o)
    return paint(o, color)


def ball(p, s, color, n=16, r=10, rot=(0, 0, 0)):
    from mathutils import Euler
    turn = Euler(rot).to_matrix()
    verts = [V(p) + turn @ V((s[0] * sin(pi * j / r) * cos(tau * i / n), s[1] * sin(pi * j / r) * sin(tau * i / n), s[2] * cos(pi * j / r)))
             for j in range(r + 1) for i in range(n)]
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(r) for i in range(n)]
    return mesh(verts, faces, color)


def spline(pts, n):
    """Catmull-Rom through tuples of any length."""
    pts = [tuple(p) for p in pts]
    p = [tuple(2 * a - b for a, b in zip(pts[0], pts[1]))] + pts + [tuple(2 * a - b for a, b in zip(pts[-1], pts[-2]))]
    out = []
    for k in range(n + 1):
        t = k / n * (len(pts) - 1)
        i = min(int(t), len(pts) - 2)
        t -= i
        a, b, c, d = p[i:i + 4]
        out.append(tuple(.5 * (2 * q + (r - o) * t + (2 * o - 5 * q + 4 * r - s) * t * t + (3 * q - o - 3 * r + s) * t ** 3)
                         for o, q, r, s in zip(a, b, c, d)))
    return out


def tube(pts, color, n=8, k=10, flat=1, side=None, cap=True):
    """Sweep an ellipse along (x, y, z, radius) points. `flat` squashes it across `side`."""
    path = spline(pts, n)
    verts, faces = [], []
    up = None
    for i, q in enumerate(path):
        tan = (V(path[min(i + 1, n)][:3]) - V(path[max(i - 1, 0)][:3])).normalized()
        if side is not None:
            u = V(side)
        elif up is None:
            u = V((1, 0, 0)) if abs(tan.x) < .8 else V((0, 0, 1))
        else:
            u = up
        u = (u - tan * u.dot(tan)).normalized()
        up = u
        w = tan.cross(u)
        for j in range(k):
            a = tau * j / k
            verts.append(V(q[:3]) + (u * cos(a) + w * sin(a) * flat) * max(q[3], 1e-6))
    for i in range(n):
        faces += [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for j in range(k)]
    if cap:
        faces += [tuple(range(k)), tuple(n * k + j for j in range(k))]
    return mesh(verts, faces, color)


def lock(root, direction, normal, length, width, color, lift=.25):
    """A curved fur lock: flat and wide at the root, pointed at the tip, curling off the surface."""
    d, nrm = V(direction).normalized(), V(normal).normalized()
    d = (d - nrm * d.dot(nrm)).normalized()
    root = V(root) - nrm * width * .25
    pts = [(*(root - d * length * .25), width * .55), (*(root + d * length * .25 + nrm * width * .1), width),
           (*(root + d * length * .68 + nrm * length * lift * .5), width * .6), (*(root + d * length + nrm * length * lift), 0)]
    return tube(pts, color, n=3, k=5, flat=.5, side=d.cross(nrm), cap=False)


def skin(parts, color, voxel, tris, smooth=5):
    """Fuse parts into one continuous surface, so joints blend instead of intersecting."""
    o = join(parts, 'skin')
    for name, kind in (('r', 'REMESH'), ('s', 'SMOOTH'), ('d', 'DECIMATE')):
        mod = o.modifiers.new(name, kind)
        if kind == 'REMESH':
            mod.mode, mod.voxel_size = 'VOXEL', voxel
        elif kind == 'SMOOTH':
            mod.factor, mod.iterations = .5, smooth
        else:
            bpy.context.view_layer.update()
            mod.show_viewport = False
            dg = bpy.context.evaluated_depsgraph_get()
            count = sum(len(p.vertices) - 2 for p in o.evaluated_get(dg).data.polygons)
            mod.show_viewport = True
            mod.ratio = min(1, tris / count)
    dg = bpy.context.evaluated_depsgraph_get()
    m = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    for a in list(m.color_attributes):
        m.color_attributes.remove(a)
    m.materials.clear()
    m.materials.append(mat)
    m.shade_smooth()
    o = bpy.data.objects.new('skin', m)
    sc.collection.objects.link(o)
    return paint(o, color)


def surface(*objs):
    """Ray target for laying details on skins: returns f(origin, direction) -> (point, normal)."""
    trees = [BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons]) for o in objs]

    def hit(origin, direction):
        d = V(direction).normalized()
        hits = [h for t in trees if (h := t.ray_cast(V(origin) + d * 2, -d))[0]]
        if not hits:
            return None
        p, n, *_ = min(hits, key=lambda h: h[3])
        return p, n
    return hit


def join(parts, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def empty(name, p):
    o = bpy.data.objects.new(name, None)
    sc.collection.objects.link(o)
    o.location = p
    return o


def loose():
    return [o for o in sc.objects if o.type == 'MESH' and not o.get('done')]


def finish(name):
    o = join(loose(), name)
    o['done'] = 1
    return o


# --- dogs ------------------------------------------------------------------

def pedal(s, f):
    a = (f - 1) * tau / 24
    return V((s * .195, CRANK[1] + s * .15 * sin(a), CRANK[2] + s * .15 * cos(a)))


def ear(pts, side, coat, inner, n=8):
    """Cupped leaf. pts are (x, y, z, half width) from base to tip."""
    path = spline(pts, n)

    def leaf(color, grow, push, thick):
        verts, faces, cols = [], [], 7
        for i, q in enumerate(path):
            t = (V(path[min(i + 1, n)][:3]) - V(path[max(i - 1, 0)][:3])).normalized()
            u = (V(side) - t * V(side).dot(t)).normalized()
            front = t.cross(u)
            base = V(q[:3]) - t * (.035 * (i / n) if grow < 1 else 0)
            for face in (1, -1):
                for j in range(cols):
                    v = 2 * j / (cols - 1) - 1
                    w = max(q[3], 0) * grow
                    thin = thick * min(1, w / (grow * .05))  # come to a point at the tip
                    verts.append(base + u * v * w + front * (w * .42 * v * v + push + face * thin * (1 - v * v) ** .5))
        row = cols * 2
        for i in range(n):
            for f in (0, cols):
                faces += [(i * row + f + j, i * row + f + j + 1, (i + 1) * row + f + j + 1, (i + 1) * row + f + j) for j in range(cols - 1)]
        return mesh(verts, faces, color)
    leaf(coat, 1, 0, .02)
    leaf(inner, .68, .021, .006)


def elbow(s):
    return s * .235, .115, 1.035


def smirk(face, s, y0, y1, z0, dip):
    """Closed mouth: one thin line laid on the muzzle by ray, rising toward the cheek."""
    def mouth(t, v, off):
        y = y0 + (y1 - y0) * t
        z = z0 - dip * sin(pi * (.05 + .6 * t))
        h = .032 * sin(pi * min(1, .08 + .92 * t)) ** .6
        got = face((0, y, z + v * h), (s, .55 * t, -.12))
        return got and got[0] + got[1] * off

    def strip(t0, t1, v0, v1, off, color, n):
        rows = [[mouth(t0 + (t1 - t0) * i / n, v, off) for v in (v0 + (v1 - v0) * k / 4 for k in range(5))] for i in range(n + 1)]
        rows = [r for r in rows if all(r)]
        verts = [p for r in rows for p in r]
        faces = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(len(rows) - 1) for j in range(4)]
        if faces:
            o = mesh(verts, faces, color)
            if sum((p.normal.x * s for p in o.data.polygons)) < 0:
                o.data.flip_normals()
    strip(.14, 1, -.2, .2, .007, PLUM, 12)


def eye(s):
    """Looks ahead and slightly in."""
    ball((s * .115, .345, 1.612), (.077, .046, .07), PLUM, 12, 8, (0, 0, -s * .35))
    ball((s * .117, .361, 1.606), (.063, .042, .055), WHITE, 14, 8, (0, 0, -s * .35))
    ball((s * .108, .388, 1.604), (.034, .022, .042), PLUM, 10, 7, (0, 0, -s * .3))
    ball((s * .119, .407, 1.622), (.012, .007, .013), WHITE, 6, 4)


def arm(s, coat, lit, shaggy):
    """Cream forearm out of the sleeve, four fingers over the grip."""
    hand = V((s * .225, .39, 1.08))
    tube([(*elbow(s), .05), (s * .236, .2, 1.037, .056), (s * .231, .3, 1.063, .05), (*(hand + V((0, -.035, .008))), .055)], CREAM, 8, 12)
    for j in range(7 if shaggy else 0):
        a = tau * j / 7
        n = V((cos(a), 0, sin(a)))
        lock(V((s * .236, .175, 1.037)) + n * .06, (0, 1, .1), n, .085 + .02 * (j % 2), .03, coat if j % 2 else lit, .05)
    ball(hand + V((0, -.008, .012)), (.076, .064, .056), CREAM, 12, 7)
    for j in range(4):
        x = hand.x + (j - 1.5) * .035
        tube([(x, .375, 1.128, .017), (x, .418, 1.122, .022), (x, .443, 1.087, .021), (x, .428, 1.052, .016)], CREAM, 5, 7)
    tube([(hand.x - s * .06, .36, 1.09, .02), (hand.x - s * .078, .395, 1.07, .022), (hand.x - s * .07, .42, 1.05, .015)], CREAM, 5, 8)
    empty('paw_left' if s < 0 else 'paw_right', hand)


def legs(coat, lit, shaggy):
    """Build crank-keyed legs and return the two haunch meshes in side order."""
    haunches = []
    for s in (-1, 1):
        hip = V((s * .165, -.243, .936))
        pieces = []
        # Local axes: +Z runs down the bone, -Y faces the front of the leg.
        tube([(0, 0, -.05, .085), (0, .004, .03, .128), (0, .016, .16, .128), (0, .004, .3, .088), (0, 0, .4, .07), (0, 0, .43, .03)], coat, 9, 12, side=(1, 0, 0), flat=1.08)
        for j, (a, z) in enumerate([(.5, .12), (1.3, .17), (2.1, .13), (.9, .27), (1.8, .27), (2.7, .24)] if shaggy else []):
            n = V((s * sin(a), cos(a), 0))
            lock(n * [.12, .125, .12, .095, .095, .1][j] + V((0, 0, z)), (0, .25, 1), n, .13, .043, lit if j % 2 else coat, .2)
        pieces.append(finish('Haunch'))
        haunches.append(pieces[0])
        tube([(0, 0, -.05, .03), (0, 0, -.01, .074), (0, .012, .09, .078), (0, .012, .19, .055), (0, 0, .23, .035)], coat, 7, 10)
        tube([(0, .01, .1, .05), (0, .012, .2, .052), (0, .004, .3, .043), (0, 0, .4, .05)], CREAM, 6, 10)
        for j in range(8 if shaggy else 0):
            a = tau * j / 8
            n = V((cos(a), sin(a), 0))
            lock(n * .058 + V((0, .012, .165)), (0, 0, 1), n, .085 + .03 * (j % 2), .032, coat if j % 2 else lit, .05)
        pieces.append(finish('Shin'))
        skin([ball((0, .0, .0), (.062, .085, .048), CREAM), ball((0, .065, -.008), (.07, .06, .042), CREAM), ball((0, -.03, .03), (.05, .052, .05), CREAM)], CREAM, .009, 220)
        for j in range(4):
            x = (j - 1.5) * .034
            ball((x, .112 - .012 * abs(j - 1.5), -.013), (.021, .04, .034), CREAM, 7, 5)
        pieces.append(finish('Foot'))
        prev = [None, None]
        for f in range(1, 26):
            foot = pedal(s, f) + V((0, 0, .064))
            delta = foot - hip
            knee = (hip + foot) / 2 + V((0, -delta.z, delta.y)).normalized() * sqrt(max(0, BONE ** 2 - delta.length_squared / 4))
            knee.x = s * .204
            for j, o in enumerate(pieces):
                o.location = [hip, knee, foot][j]
                if j < 2:
                    v = [knee - hip, foot - knee][j]
                    z = v.normalized()
                    x = (V((1, 0, 0)) - z * z.x).normalized()
                    turn = Matrix((x, z.cross(x), z)).transposed()
                    o.rotation_euler = turn.to_euler('XYZ', prev[j]) if prev[j] else turn.to_euler()
                    prev[j] = o.rotation_euler.copy()
                    o.scale.z = v.length / BONE
                key(o, f)
    return haunches


def key(o, f):
    if not o.animation_data:
        ad = o.animation_data_create()
        ad.action = action
        ad.action_slot = action.slots.new('OBJECT', o.name)
    for path in ('location', 'rotation_euler', 'scale'):
        o.keyframe_insert(data_path=path, frame=f)


# --- accessories -----------------------------------------------------------

def sheet(point, nu, nv, color, under, thick):
    """Cloth or brim: a grid with a top, an underside and a closed edge."""
    grid = [[V(point(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]

    def normal(i, j):
        a = grid[min(i + 1, nu)][j] - grid[max(i - 1, 0)][j]
        b = grid[i][min(j + 1, nv)] - grid[i][max(j - 1, 0)]
        n = a.cross(b)
        return n.normalized() if n.length > 1e-9 else V((0, 0, 0))
    top, low = [], []
    for i in range(nu + 1):
        for j in range(nv + 1):
            n = normal(i, j) * thick / 2
            top.append(grid[i][j] + n)
            low.append(grid[i][j] - n)
    w, c = nv + 1, len(top)
    quads = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(nu) for j in range(nv)]
    rim = [i * w for i in range(nu + 1)] + [nu * w + j for j in range(1, w)] + [i * w + nv for i in range(nu - 1, -1, -1)] + [j for j in range(nv - 1, 0, -1)]
    faces = quads + [tuple(c + k for k in reversed(q)) for q in quads]
    faces += [(a, b, c + b, c + a) for a, b in zip(rim, rim[1:] + rim[:1])]
    tops = {tuple(round(x, 4) for x in p) for p in top}
    return mesh(top + low, faces, lambda p: color if tuple(round(x, 4) for x in p) in tops else under)


def lathe(origin, axis, profile, color, n=18, squash=1):
    """Spin (radius, height) points around axis. `squash` scales the vertical."""
    z = V(axis).normalized()
    x = V((z.y, -z.x, 0)).normalized() if z.x or z.y else V((1, 0, 0))
    y = z.cross(x)
    verts = [V(origin) + (x * cos(tau * i / n) + y * sin(tau * i / n) * squash) * r + z * h for r, h in profile for i in range(n)]
    return mesh(verts, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(profile) - 1) for i in range(n)], color)


def loop(rx, ry, z, width, thick, color, n=28, start=0, end=tau, lean=0, k=8):
    """Flat strap around the head or neck."""
    pts = [(rx * cos(a), ry * sin(a), z - lean * sin(a), width) for a in (start + (end - start) * i / 16 for i in range(17))]
    return tube(pts, color, n, k, flat=thick / width, side=(0, 0, 1), cap=False)



single = kit.single
TAIL = (0, -.3, .95)


def joint(name, pivot, parent=None):
    o = finish(name)
    o.data.transform(Matrix.Translation(-V(pivot)))
    o.location = pivot
    if parent:
        kit.parent(o, parent)
    return o


def neck(coat):
    return tube([(0, .03, 1.2, .135), (0, .1, 1.34, .12), (0, .15, 1.52, .15)], coat)


def skull(coat):
    return ball(HEAD, (.25, .225, .235), coat, 24, 16)


def finish_head():
    head = joint('Head', (0, .125, 1.425))
    kit.parent(empty('socket_head', HEAD), head)
    empty('socket_neck', NECK)
    empty('seat_anchor', SEAT)
    return head


def mouth_surface(muzzle):
    """Flatten the underside against the closed jaw before projecting lip details."""
    for v in muzzle.data.vertices:
        if v.co.y > .31 and v.co.z < 1.465:
            v.co.z = 1.465 + .18 * (v.co.z - 1.465)
    return surface(muzzle)


def jaw(head, end=.53, width=.105, color=CREAM):
    length = (end - .25) / 2
    y = end - length
    ball((0, y, 1.433), (width, length, .047), color, 12, 7)
    ball((0, y, 1.46), (width * .94, length, .022), PLUM, 12, 6)
    ball((0, y + length * .34, 1.475), (width * .57, length * .57, .016), RED, 10, 5)
    return joint('Jaw', (0, .275, 1.46), head)


def finish_ear(head, s, pivot, coat):
    ball(pivot, (.062, .05, .06), coat, 8, 5)
    return joint('Ear L' if s < 0 else 'Ear R', pivot, head)


def arms(coat, lit, shaggy=False, radius=.09):
    for s in (-1, 1):
        shoulder = (s * .115, .02, 1.2)
        skin([ball(shoulder, (radius,) * 3, coat),
              tube([(*shoulder, radius), (s * .195, .05, 1.11, radius * .92),
                    (*elbow(s), radius * .78), (s * .236, .19, 1.037, .058)], coat, 10)],
             coat, .012, 350)
        arm(s, coat, lit, shaggy)
        joint('Arm L' if s < 0 else 'Arm R', shoulder)
