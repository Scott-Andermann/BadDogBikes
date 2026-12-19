"""v3 riders: smooth-shaded, sculpted from fused skins and swept fur locks.

Sockets, pedal action, axes and accessory origins match v1 and v2, so revisions mix freely.
"""
import bpy, bmesh, json
from math import *
from pathlib import Path
from random import Random
from mathutils import Matrix, Vector as V
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[3]
PLUM, COAT, COAT_LIT, CREAM, CREAM_LO = '180F24', '392747', '4A355C', 'FFE3BB', 'E3BC98'
WHITE, CORAL, CORAL_LO, LILAC = 'F5F0FA', 'FF786A', 'C9505C', 'B9ACC9'
SLATE, SLATE_LIT, BLUE = '59668E', '7280A8', '72B8FF'
CYAN, GOLD, BRONZE = '54DDF0', 'F2CB68', 'BD7535'
RED, RED_LO, PEACH, PEACH_LO = 'FF5A6E', 'C93B58', 'FFD394', 'E0A066'
SEAT, HEAD, NECK, CRANK = (0, -.24, .79), V((0, .16, 1.57)), V((0, .105, 1.325)), (0, -.06, .35)
BONE = .382  # thigh and shin length


# --- mesh building ---------------------------------------------------------

def clear():
    global sc, mat, rng
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 25
    rng = Random(735)
    mat = bpy.data.materials.new('Fur and enamel')
    mat.use_nodes = True
    attr = mat.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Color'
    mat.node_tree.links.new(attr.outputs[0], mat.node_tree.nodes['Principled BSDF'].inputs[0])


def rgb(c):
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


def mesh(verts, faces, color):
    m = bpy.data.meshes.new('part')
    m.from_pydata([tuple(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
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
                    verts.append(base + u * v * w + front * (w * .42 * v * v + push + face * thick * (1 - v * v) ** .5))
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
    """Pedaling legs: thigh, shin and foot keyed to the crank."""
    for s in (-1, 1):
        hip = V((s * .165, -.243, .936))
        pieces = []
        # Local axes: +Z runs down the bone, -Y faces the front of the leg.
        tube([(0, 0, -.05, .085), (0, .004, .03, .128), (0, .016, .16, .128), (0, .004, .3, .088), (0, 0, .4, .07), (0, 0, .43, .03)], coat, 9, 12, side=(1, 0, 0), flat=1.08)
        for j, (a, z) in enumerate([(.5, .12), (1.3, .17), (2.1, .13), (.9, .27), (1.8, .27), (2.7, .24)] if shaggy else []):
            n = V((s * sin(a), cos(a), 0))
            lock(n * [.12, .125, .12, .095, .095, .1][j] + V((0, 0, z)), (0, .25, 1), n, .13, .043, lit if j % 2 else coat, .2)
        pieces.append(finish('Haunch'))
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


def terrier():
    for name, p in (('socket_head', HEAD), ('socket_neck', NECK), ('seat_anchor', SEAT)):
        empty(name, p)
    shoulder = {s: (s * .115, .02, 1.2) for s in (-1, 1)}

    # One coat skin: seat, back, neck, skull, sleeves and tail root flow into each other.
    parts = [ball((0, -.225, .925), (.178, .16, .145), COAT), ball((0, -.1, 1.07), (.165, .175, .28), COAT, rot=(-.6, 0, 0)),
             ball((0, .03, 1.2), (.165, .135, .15), COAT),
             tube([(0, .03, 1.2, .135), (0, .1, 1.34, .118), (0, .15, 1.5, .15)], COAT),
             ball(HEAD, (.25, .225, .235), COAT, 24, 16), ball((0, .27, 1.5), (.17, .13, .12), COAT),
             tube([(0, -.3, .95, .09), (0, -.42, .98, .075), (0, -.56, 1.06, .075), (0, -.65, 1.17, .07)], COAT)]
    for s in (-1, 1):
        parts += [tube([(*shoulder[s], .095), (s * .195, .05, 1.11, .088), (*elbow(s), .074), (s * .236, .19, 1.037, .058)], COAT, 10),
                  ball((s * .17, .13, 1.5), (.1, .12, .13), COAT)]
    coat = skin(parts, COAT, .014, 2100)

    # Cream skins: muzzle with beard, bib, tail tip, forearms.
    muzzle = skin([ball((0, .40, 1.515), (.118, .165, .078), CREAM, 24, 14), ball((0, .375, 1.452), (.125, .13, .07), CREAM),
                   ball((.08, .33, 1.49), (.105, .115, .085), CREAM), ball((-.08, .33, 1.49), (.105, .115, .085), CREAM),
                   tube([(0, .34, 1.6, .05), (0, .46, 1.565, .05), (0, .53, 1.545, .045)], CREAM)], CREAM, .011, 900)
    bib = ball((0, .085, 1.16), (.098, .108, .17), CREAM, 14, 10, (-.45, 0, 0))
    tube([(0, -.6, 1.1, .05), (0, -.67, 1.2, .078), (0, -.7, 1.33, .07), (0, -.66, 1.44, .036), (0, -.6, 1.5, 0)], CREAM, 10)
    head = surface(coat, muzzle)
    body = surface(coat)
    face = surface(muzzle)

    # Nose, with a highlight.
    ball((0, .575, 1.556), (.06, .043, .045), PLUM, 14, 9)
    ball((0, .59, 1.588), (.03, .014, .009), LILAC, 8, 5, (-.6, 0, 0))

    for s in (-1, 1):
        smirk(face, s, .22, .49, 1.55, .066)
        eye(s)
        # Heavy brows
        tube([(s * .03, .392, 1.628, .012), (s * .085, .405, 1.65, .021), (s * .15, .372, 1.668, .019), (s * .2, .318, 1.672, .008)], PLUM, 6, 6)
        tube([(s * .03, .395, 1.643, .013), (s * .085, .402, 1.667, .022), (s * .15, .364, 1.687, .018), (s * .215, .305, 1.685, 0)], CREAM, 7, 7)

        # Whiskered cheeks: cream over the muzzle edge, coat behind it.
        for j in range(5):
            z = 1.585 - .042 * j
            got = head((0, .26, z), (s, .16, 0))
            lock(got[0], (s * .35, -1, -.12 - .16 * j), got[1], .125 + .012 * (j % 2), .034, CREAM)
        for j in range(5):
            z = 1.64 - .052 * j
            got = head((0, .13, z), (s, .02, 0))
            lock(got[0], (s * .3, -1, -.25 - .12 * j), got[1], .13, .042, COAT_LIT if j % 2 else COAT)
        # Beard
        for j in range(4):
            got = face((0, .5 - .07 * j, 1.44), (s * .6, .2, -.8))
            if got:
                lock(got[0], (s * .18, -.15 + .12 * (j == 0), -1), got[1], .085 + .015 * (j % 2), .032, CREAM if j % 2 else CREAM_LO, .1)
        # Moustache off the nose
        for j in range(2):
            got = face((0, .51 - .03 * j, 1.515 - .006 * j), (s, .5, .1))
            if got:
                lock(got[0], (s * .5, -.35, -.75), got[1], .075, .026, CREAM, .3)

        arm(s, COAT, COAT_LIT, True)

        # Shoulder, rump and bib fur.
        for j, (o, d) in enumerate([((0, .0, 1.22), (s, -.5, .25)), ((0, -.05, 1.13), (s, -.55, .1)), ((0, -.12, 1.05), (s, -.6, .1)), ((0, -.17, .99), (s, -.6, .3))]):
            got = body(o, d)
            lock(got[0], (s * .1, -.85, -.5), got[1], .13, .045, COAT_LIT if j % 2 else COAT, .22)
        for j in range(3):
            got = surface(bib)((0, .085, 1.24 - .055 * j), (s * .85, .5, 0))
            if got:
                lock(got[0], (s * .5, 0, -1), got[1], .09, .03, CREAM, .12)

    # Blaze up the forehead, low enough to sit under a cap.
    for j, (x, z) in enumerate([(0, 1.65), (0, 1.695), (0, 1.74)]):
        got = head((0, .16, 1.57), (x, .225, z - 1.57))
        lock(got[0], (x * 3, -.5, .8), got[1], .1, .036, CREAM, .06)

    # Spine ridge and tail fur
    for j in range(5):
        got = body((0, -.02 - .05 * j, 1.22 - .07 * j), (.2 * (-1) ** j, -1, .65))
        lock(got[0], (.1 * (-1) ** j, -.55, -.8), got[1], .13, .045, COAT_LIT if j % 2 else COAT, .3)
    tail = [(-.58, 1.09), (-.66, 1.19), (-.7, 1.31), (-.68, 1.41)]
    for j, (y, z) in enumerate(tail):
        for q in range(5):
            a = tau * (q + .5 * (j % 2)) / 5
            along = V((0, [-.6, -.3, .1, .45][j], 1)).normalized()
            n = V((cos(a), 0, 0)) + V((1, 0, 0)).cross(along) * sin(a)
            lock(V((0, y, z)) + n * [.07, .07, .062, .04][j], along, n, [.13, .12, .12, .1][j], [.042, .036, .034, .026][j],
                 COAT if j == 0 and q % 2 else COAT_LIT if j == 0 else CREAM if q % 2 else CREAM_LO, .25)

    # One ear up, one flopped.
    ear([(.15, .11, 1.69, .1), (.195, .1, 1.82, .118), (.245, .075, 1.96, .078), (.29, .04, 2.1, 0)], (.93, -.35, 0), COAT, CORAL)
    ear([(-.15, .11, 1.69, .095), (-.2, .105, 1.82, .105), (-.225, .14, 1.925, .118), (-.265, .235, 1.91, .118), (-.29, .3, 1.8, .09), (-.3, .31, 1.69, 0)],
        (.93, -.1, 0), COAT, COAT_LIT)
    for s, n in ((1, 3), (-1, 3)):
        for j in range(n):
            lock((s * (.22 + .012 * j), .075, 1.69 + .045 * j), (s * .9, -.5, -.1 + .25 * j), (s * .3, -.9, .1), .1, .033, COAT_LIT if j == 1 else COAT, .1)
    finish('Body')
    legs(COAT, COAT_LIT, True)


def greyhound():
    """Sleek where the terrier is shaggy: long muzzle, tucked waist, swept-back ears, whip tail."""
    coat, lit = SLATE, SLATE_LIT
    for name, p in (('socket_head', HEAD), ('socket_neck', NECK), ('seat_anchor', SEAT)):
        empty(name, p)
    # Skull and neck match the terrier's so every accessory fits. The chest is deep and the waist narrow.
    parts = [ball((0, -.225, .925), (.165, .15, .135), coat), ball((0, -.13, 1.03), (.125, .13, .2), coat, rot=(-.7, 0, 0)),
             ball((0, .015, 1.17), (.152, .15, .175), coat, rot=(-.4, 0, 0)),
             tube([(0, .03, 1.2, .125), (0, .1, 1.34, .112), (0, .15, 1.5, .14)], coat),
             ball(HEAD, (.243, .225, .235), coat, 24, 16), ball((0, .28, 1.51), (.15, .14, .11), coat),
             tube([(0, -.3, .95, .075), (0, -.42, .93, .046), (0, -.58, .885, .036), (0, -.72, .885, .031), (0, -.82, .95, .027)], coat)]
    for s in (-1, 1):
        parts += [tube([(s * .105, .02, 1.2, .085), (s * .19, .05, 1.11, .075), (*elbow(s), .062), (s * .236, .19, 1.037, .059)], coat, 10),
                  ball((s * .14, .16, 1.51), (.09, .12, .11), coat)]
    skin(parts, coat, .014, 3000)

    muzzle = skin([ball((0, .42, 1.515), (.1, .21, .068), CREAM, 24, 14), ball((0, .39, 1.468), (.095, .17, .05), CREAM),
                   ball((.065, .33, 1.5), (.1, .12, .075), CREAM), ball((-.065, .33, 1.5), (.1, .12, .075), CREAM),
                   tube([(0, .33, 1.6, .045), (0, .47, 1.562, .045), (0, .6, 1.532, .042)], CREAM)], CREAM, .011, 1300)
    ball((0, .075, 1.15), (.09, .115, .18), CREAM, 14, 10, (-.45, 0, 0))
    tube([(0, -.77, .907, .03), (0, -.83, .96, .034), (0, -.855, 1.03, .026), (0, -.84, 1.09, 0)], CREAM, 7, 8)
    # Slim blaze, flat on the skull
    tube([(0, .385, 1.62, .03), (0, .358, 1.69, .03), (0, .307, 1.753, .023), (0, .24, 1.792, 0)], CREAM, 9, 8, flat=.6, side=(1, 0, 0))
    ball((0, .645, 1.54), (.052, .04, .04), PLUM, 14, 9)
    ball((0, .66, 1.568), (.026, .013, .008), LILAC, 8, 5, (-.6, 0, 0))
    face = surface(muzzle)
    for s in (-1, 1):
        smirk(face, s, .24, .56, 1.54, .048)
        eye(s)
        # Half-lowered lid: cool, not cross
        ball((s * .117, .356, 1.643), (.074, .055, .041), coat, 14, 8, (.12, s * .1, -s * .35))
        tube([(s * .05, .4, 1.688, .01), (s * .105, .393, 1.702, .016), (s * .17, .343, 1.7, .012), (s * .205, .3, 1.688, 0)], CREAM, 6, 6)
        arm(s, coat, lit, False)
        # Swept-back ears, blue with a coral lining
        ear([(s * .155, .1, 1.69, .07), (s * .195, .03, 1.79, .082), (s * .235, -.09, 1.855, .062), (s * .265, -.235, 1.87, 0)], (s * .75, .3, -.45) if s > 0 else (.75, -.3, .45), BLUE, CORAL)
    finish('Body')
    legs(coat, lit, False)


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


def visor_cap():
    cz, rx, ry, rz = .172, .226, .218, .134
    cols, rows = 48, 7
    verts, faces = [], []
    for j in range(rows + 1):
        lat = (pi / 2) * j / rows
        for i in range(cols):
            a = tau * i / cols
            seam = .012 * (i % 8 == 0) * cos(lat) ** .5
            puff = 1 + .02 * sin(pi * (i % 8) / 8) - seam
            verts.append((rx * puff * cos(a) * cos(lat) ** .85, ry * puff * sin(a) * cos(lat) ** .85, cz + rz * sin(lat)))
    faces = [(j * cols + i, j * cols + (i + 1) % cols, (j + 1) * cols + (i + 1) % cols, (j + 1) * cols + i) for j in range(rows) for i in range(cols)]
    mesh(verts, faces, PEACH)
    # Sweatband
    tube([(rx * 1.0 * cos(tau * i / 16), ry * 1.0 * sin(tau * i / 16), cz, .015) for i in range(17)], PEACH_LO, 24, 5, cap=False)

    def brim(u, v):
        a = radians(12 + 156 * u)
        reach = .165 * sin(pi * u) ** .55 * v
        x, y = (rx - .006) * cos(a), (ry - .006) * sin(a)
        return (x * (1 + .12 * v * sin(pi * u)), y + reach, cz - .002 + .012 * v - .75 * x * x * (.35 + .65 * v) - .035 * v * v)
    sheet(brim, 20, 4, PEACH_LO, CREAM, .013)
    ball((0, 0, cz + rz), (.026, .026, .013), CORAL, 12, 6)
    # Paw badge on the front panel
    for x, z, w, h in [(0, .05, .03, .024), (-.037, .078, .012, .015), (-.014, .094, .012, .016), (.014, .094, .012, .016), (.037, .078, .012, .015)]:
        lat = asin(min(1, z / rz))
        ball((x, ry * cos(lat) ** .85 * sqrt(1 - (x / rx) ** 2) + .004, cz + z), (w, .009, h), CORAL, 10, 6, (.45, 0, 0))


def red_bandana():
    # Rolled band, flattened against the neck, with a drape down the chest.
    ring = [(.158 * cos(tau * i / 16), .155 * sin(tau * i / 16), .022 - .022 * sin(tau * i / 16), .034 + .005 * (i % 3)) for i in range(16)]
    tube(ring + ring[:1], RED, 28, 8, cap=False)
    tube([(x * .985, y * .985, z + .04, .018) for x, y, z, _ in ring + ring[:1]], RED_LO, 24, 5, cap=False)

    def drape(u, v):
        a = radians(90 + 82 * (1 - 2 * u))
        edge = 1 - abs(1 - 2 * u)
        drop = .035 + .2 * edge ** .9
        fold = .011 * sin(5 * pi * u + 1.2 * v) * v
        r = .186 + .028 * sin(pi * v * .6) + fold
        return (r * cos(a) * (1 - .22 * v), r * sin(a) + .02 * v * edge, .0 - drop * v)
    sheet(drape, 16, 6, RED, RED_LO, .012)
    # Knot
    ball((0, -.2, .03), (.05, .045, .052), RED, 14, 9, (.2, 0, 0))
    tube([(-.048, -.185, .055, .012), (0, -.246, .045, .02), (.048, -.19, .005, .012)], RED_LO, 8, 8)
    # Two tails streaming back
    for s, tip in ((1, .165), (-1, -.02)):
        def tail(u, v):
            w = .016 + .075 * sin(pi * min(1, u * 1.02) ** .8) ** .8 if u < .97 else .004
            y = -.215 - .46 * u
            x = s * (.012 + .07 * u) + .022 * sin(7 * u + s)
            z = .035 + tip * u + .04 * sin(5.2 * u + (0 if s > 0 else 2.2)) - (0 if s > 0 else .035)
            q = 2 * v - 1
            return (x + .55 * q * w * s, y, z + q * w + .009 * cos(2 * pi * v))
        sheet(tail, 12, 4, RED_LO, RED, .011)


def lathe(origin, axis, profile, color, n=18, squash=1):
    """Spin (radius, height) points around axis. `squash` scales the vertical."""
    z = V(axis).normalized()
    x = V((z.y, -z.x, 0)).normalized()
    y = z.cross(x)
    verts = [V(origin) + (x * cos(tau * i / n) + y * sin(tau * i / n) * squash) * r + z * h for r, h in profile for i in range(n)]
    return mesh(verts, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(profile) - 1) for i in range(n)], color)


def loop(rx, ry, z, width, thick, color, n=28, start=0, end=tau, lean=0, k=8):
    """Flat strap around the head or neck."""
    pts = [(rx * cos(a), ry * sin(a), z - lean * sin(a), width) for a in (start + (end - start) * i / 16 for i in range(17))]
    return tube(pts, color, n, k, flat=thick / width, side=(0, 0, 1), cap=False)


def neon_goggles():
    loop(.266, .245, .035, .03, .012, PLUM, 26, radians(150), radians(390))
    loop(.271, .25, .035, .008, .012, CYAN, 26, radians(150), radians(390))
    for s in (-1, 1):
        axis, at = V((s * .32, 1, 0)), V((s * .118, .2, .04))
        lathe(at, axis, [(.088, -.04), (.1, .02), (.104, .07), (.1, .086), (.088, .09), (.08, .078)], PLUM, 20, .88)
        lathe(at, axis, [(.1035, .05), (.1075, .056), (.1075, .066), (.1035, .072)], LILAC, 20, .88)
        lathe(at, axis, [(.083, .077), (.07, .092), (.042, .102), (0, .106)], CYAN, 20, .88)
        # Glints sit on the lens dome
        z, x = axis.normalized(), V((axis.y, -axis.x, 0)).normalized()
        for a, b, w in ((-.045, .012, .011), (-.018, .02, .006)):
            tube([(*(at + x * (a + k * .03) + V((0, 0, b + k * .042)) + z * (.099 - .006 * k)), w * (1 - .6 * abs(2 * k - 1))) for k in (0, .5, 1)], WHITE, 4, 6, flat=.4, side=x)
        ball((s * .232, .16, .036), (.014, .03, .036), LILAC, 8, 6)
    tube([(-.03, .283, .07, .014), (0, .292, .082, .016), (.03, .283, .07, .014)], PLUM, 6, 8)


def bell_collar():
    loop(.146, .146, .01, .034, .016, GOLD, 24, lean=.022)
    for dz in (-.027, .027):
        loop(.152, .152, .01 + dz, .006, .014, BRONZE, 24, lean=.022, k=5)
    for i in range(10):
        a = radians(-60 + 300 * i / 9)
        ball((.164 * cos(a), .164 * sin(a), .01 - .022 * sin(a)), (.011, .011, .011), WHITE, 6, 4)
    # Buckle at the nape, ring and jingle bell at the throat
    tube([(-.03, -.165, .064, .007), (.03, -.165, .064, .007), (.03, -.168, .002, .007), (-.03, -.168, .002, .007), (-.03, -.165, .064, .007)], LILAC, 16, 6)
    tube([(.022 * cos(tau * i / 8), .172 + .006 * sin(tau * i / 8), -.03 + .022 * sin(tau * i / 8), .006) for i in range(9)], BRONZE, 12, 5, cap=False)
    at = V((0, .2, -.112))
    ball(at, (.068, .066, .066), GOLD, 18, 10)
    lathe(at, (0, 0, 1), [(.066, -.009), (.074, -.006), (.074, .006), (.066, .009)], BRONZE, 20)
    # Slot under a round hole
    tube([(0, .2 + .0675 * cos(a), -.112 - .0675 * sin(a), .0075) for a in (radians(18 + 62 * i / 4) for i in range(5))], PLUM, 6, 6)
    ball((0, .2 + .066 * cos(radians(18)), -.112 - .066 * sin(radians(18))), (.013, .008, .013), PLUM, 8, 5)


BUILDERS = {'dog-greyhound': greyhound, 'head-neon-goggles': neon_goggles, 'neck-bell-collar': bell_collar,
            'dog-terrier': terrier, 'head-visor-cap': visor_cap, 'neck-red-bandana': red_bandana}
CHANGES = {
    'dog-terrier': ['one smooth coat skin', 'closed smirk', 'brows, beard and blaze from the portrait', 'fingers and toes', 'cupped ears', 'shaped legs and tail'],
    'dog-greyhound': ['one smooth coat skin', 'long muzzle, closed smirk and lowered lids', 'deep chest and narrow waist', 'swept-back blue ears', 'whip tail'],
    'head-neon-goggles': ['deep round cups with a lilac rim', 'domed lenses with glints', 'flat strap with a cyan stripe'],
    'neck-bell-collar': ['studded two-tone band', 'buckle', 'jingle bell with a slot'],
    'head-visor-cap': ['six stitched panels', 'curved two-tone brim', 'paw badge'],
    'neck-red-bandana': ['draped front with folds', 'knot', 'two streaming tails'],
}


def single(name):
    """Build one asset, export its FBX and write meta.json."""
    global action
    clear()
    role = name.split('-')[0]
    if role == 'dog':
        action = bpy.data.actions.new('pedal')
        action.use_cyclic = True
        sc.name = action.name
    BUILDERS[name]()
    if loose():
        finish(name)
    sc.frame_set(1)
    meshes = [o for o in sc.objects if o.type == 'MESH']
    tris = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    pts = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
    size = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in (0, 2, 1)]
    src, out = ROOT / 'source' / name / 'v3', ROOT / 'runtime' / name / 'v3'
    src.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    meta = dict(id=name, revision='v3', changes=CHANGES[name], role=role, bounds=[round(x, 4) for x in size], triangles=tris,
                sockets=sorted(o.name for o in sc.objects if o.type == 'EMPTY'), actions=['pedal'] if role == 'dog' else [],
                fitConvention='Same as v2: meters, Blender XYZ, +Y travel, Z up. Gear origin at its socket. Pedal frames 1-25 at 24 fps.',
                provenance='Blender script by Claude Opus 5.5')
    (src / 'meta.json').write_text(json.dumps(meta, indent=2) + '\n')
    bpy.ops.export_scene.fbx(filepath=str(out / (name + '.fbx')), axis_forward='-Z', axis_up='Y', apply_unit_scale=True,
                             apply_scale_options='FBX_SCALE_UNITS', bake_anim=role == 'dog', bake_anim_use_all_actions=False,
                             bake_anim_use_nla_strips=False, bake_anim_simplify_factor=0, colors_type='SRGB', mesh_smooth_type='OFF')
    print('BUILT', name, tris, flush=True)
