"""Neck prizes in socket space. The front is +Y."""

from math import sin, cos, tau
import bpy
from mathutils import Vector
import kit as k

silver, white, ink, gold = k.LILAC, k.LAVENDER, k.PLUM, k.GOLD
pink, red, violet = "F477DC", "FF5A6E", "AC8AFF"


def mesh(vertices, faces, color):
    data = bpy.data.meshes.new("Fold")
    data.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new("Fold", data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    return k.finish(color)


def plate(points, y, depth, color):
    n = len(points)
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i + n, j + n, j))
    mesh([(x, t, z) for t in (y - depth, y) for x, z in points], faces, color)


def band(color, r=0.188, h=0.09, z=-0.01):
    section = [
        (r, z - h / 2),
        (r - 0.01, z + h / 2),
        (0.135, z + h / 2),
        (0.135, z - h / 2),
    ]
    verts = [
        radial(i, 16, radius, height) for i in range(16) for radius, height in section
    ]
    faces = []
    for i in range(16):
        for j in range(4):
            a, b = 4 * i, 4 * ((i + 1) % 16)
            t = (j + 1) % 4
            faces.append((a + j, a + t, b + t, b + j))
    mesh(verts, faces, color)


def disk(x, y, z, r, color, depth=0.015, n=12):
    k.rod((x, y - depth, z), (x, y, z), r, color, n=n)


def radial(i, n, r, z):
    a = tau * i / n
    return (r * sin(a), r * cos(a), z)


def armor(kind):
    iron = kind == "iron"
    band(
        "565071" if iron else "442640",
        0.207 if iron else 0.19,
        0.126 if iron else 0.09,
        -0.025 if iron else -0.01,
    )
    for z in ((-0.084, 0.03) if iron else (-0.05, 0.03)):
        k.ring(
            (0, 0, z),
            (0.2 if iron else 0.184) - z * 0.09,
            0.012,
            silver if iron else "A55362",
            n=16,
            k=4,
        )
    for i in range(1, 12):
        if kind == "spiked":
            k.rod(
                radial(i, 12, 0.181, -0.01),
                radial(i, 12, 0.287, -0.029),
                0.036,
                silver,
                0.001,
                7,
            )
        else:
            k.ball(
                radial(i, 12, 0.202 if iron else 0.186, -0.027 if iron else -0.01),
                (0.023,) * 3 if iron else (0.031,) * 3,
                silver,
                8,
                4,
            )
    if iron:
        for y, r, c in [
            (0.224, 0.082, ink),
            (0.237, 0.069, silver),
            (0.245, 0.053, "326097"),
            (0.252, 0.04, k.CYAN),
            (0.255, 0.023, "DBFFFF"),
        ]:
            disk(0, y, -0.033, r, c, 0.024, 8)
    else:
        for side in [-1, 1]:
            x = 0.055 * side
            z = 0.044 * side - 0.01
            k.rod((x, 0.193, -0.055), (x, 0.193, 0.035), 0.012, gold, n=6)
            k.rod((-0.055, 0.193, z), (0.055, 0.193, z), 0.012, gold, n=6)
        k.rod((-0.06, 0.201, -0.01), (0.018, 0.201, -0.01), 0.009, gold, n=5)


def chain():
    for i in range(14):
        a = tau * i / 14
        link = k.ring((0, 0, 0), 0.043, 0.014, silver if i % 2 else "827A9E", n=8, k=4)
        for v in link.data.vertices:
            x, y, z = v.co
            if i % 2:
                y, z = z, y
            r = 0.183 + y
            v.co = (r * sin(a) + 1.45 * x * cos(a), r * cos(a) - 1.45 * x * sin(a), z)
    loop = k.ring((0, 0, 0), 0.04, 0.013, white, n=10, k=4)
    for v in loop.data.vertices:
        x, y, z = v.co
        v.co = (x, 0.213 - z, y - 0.041)
    plate(
        [(-0.06, -0.137), (0.06, -0.137), (0.06, -0.055), (-0.06, -0.055)],
        0.24,
        0.056,
        gold,
    )
    disk(0, 0.244, -0.088, 0.016, ink, n=8)
    plate([(-0.013, -0.121), (0.013, -0.121), (0, -0.08)], 0.245, 0.007, ink)


def tag():
    band("2589A7")
    k.ring((0, 0, 0.013), 0.18, 0.01, k.CYAN, n=16, k=4)
    disk(0, 0.203, -0.042, 0.031, gold, 0.04)
    outline = [
        (-0.12, -0.1),
        (-0.136, -0.076),
        (-0.126, -0.052),
        (-0.099, -0.046),
        (-0.067, -0.074),
        (0.067, -0.074),
        (0.099, -0.046),
        (0.126, -0.052),
        (0.136, -0.076),
        (0.12, -0.1),
    ]
    shape = list(reversed(outline + [(x, -0.2 - z) for x, z in reversed(outline)]))
    plate(shape, 0.22, 0.038, "BD7535")
    plate([(x * 0.94, (z + 0.1) * 0.91 - 0.1) for x, z in shape], 0.226, 0.01, gold)
    plate(
        [(-0.024, -0.1), (0, -0.118), (0.024, -0.1), (0, -0.082)], 0.23, 0.006, "FFF6C2"
    )


def prize(sash=False):
    if sash:
        band(pink)
        prev = None
        for x, y, z in [
            (0.159, -0.06, -0.016),
            (0.163, 0.038, -0.056),
            (0.115, 0.101, -0.111),
            (0.054, 0.124, -0.167),
            (-0.024, 0.094, -0.23),
            (-0.113, 0.026, -0.277),
            (-0.16, -0.08, -0.285),
            (-0.15, -0.203, -0.26),
            (-0.095, -0.303, -0.21),
            (0.018, -0.31, -0.148),
            (0.11, -0.246, -0.093),
            (0.159, -0.06, -0.016),
        ]:
            here = Vector((x, y, z))
            if prev is not None:
                k.rod(prev, here, 0.052, pink, n=8)
                lift = Vector((0, 0, 0.049))
                k.rod(prev + lift, here + lift, 0.009, gold, n=5)
            prev = here
        for i in range(10):
            a = tau * i / 10
            disk(
                0.124 + 0.065 * sin(a),
                0.187,
                -0.083 + 0.065 * cos(a),
                0.035,
                "CE348B",
                0.054,
                7,
            )
        disk(0.124, 0.198, -0.083, 0.061, pink)
        disk(0.124, 0.207, -0.083, 0.043, gold)
        star = [
            (
                0.124 + (0.037 if i % 2 == 0 else 0.016) * sin(-tau * i / 10),
                -0.083 + (0.037 if i % 2 == 0 else 0.016) * cos(tau * i / 10),
            )
            for i in range(10)
        ]
        plate(star, 0.21, 0.006, white)
    else:
        band("3653AC")
        k.ring((0, 0, -0.012), 0.186, 0.013, white, n=16, k=4)
        for s in [-1, 1]:
            k.rod((s * 0.13, 0.107, 0), (0, 0.197, -0.105), 0.037, red, n=6)
        for y, r, c in [
            (0.214, 0.1, "B46231"),
            (0.227, 0.095, gold),
            (0.232, 0.077, "FFDE85"),
        ]:
            disk(0, y, -0.115, r, c, 0.025, 16)
        disk(0, 0.238, -0.137, 0.034, "763B44")
        for i in [-3, -1, 1, 3]:
            disk(i * 0.015, 0.238, -0.075 - 0.01 * abs(i), 0.015, "763B44", n=8)


def bow():
    band("772F88", h=0.055)
    for s in [-1, 1]:
        edge = [
            (0.022, -0.06),
            (0.147, -0.11),
            (0.177, -0.089),
            (0.177, 0.024),
            (0.148, 0.04),
            (0.022, -0.012),
        ]
        pts = [(s * x, z) for x, z in edge[::s]]
        plate(pts, 0.231, 0.069, "C52798")
        for a, b in zip(pts, pts[1:]):
            k.rod((a[0], 0.232, a[1]), (b[0], 0.232, b[1]), 0.011, "FFAEF3", n=6)
        k.rod(
            (s * 0.035, 0.232, -0.035),
            (s * 0.129, 0.232, -0.035),
            0.018,
            pink,
            0.001,
            6,
        )
    k.ball((0, 0.226, -0.035), (0.055, 0.047, 0.061), pink)
    disk(0, 0.277, -0.035, 0.024, white)


def cloth(rows, colors):
    for a, b in zip(rows, rows[1:]):
        for j, c in enumerate(colors):
            quad = [a[j], a[j + 1], b[j + 1], b[j]]
            mesh(quad, [(0, 1, 2, 3), (3, 2, 1, 0)], c)


def silk():
    k.ring((0, 0, 0), 0.162, 0.049, violet, n=18)
    k.ball((0, -0.185, 0.014), (0.084, 0.074, 0.07), "7653CE")
    for s in [-1, 1]:
        rows = []
        for i in range(14):
            t = i / 13
            z = 0.017 + s * 0.145 * t + 0.049 * sin(t * tau * 1.4 + s * 0.52)
            rows.append(
                [
                    (
                        0.042 * s + min(0.126, t * 0.26) * s + 0.018 * sin(t * 8 + j),
                        -0.19
                        - (0.53 + s * 0.055) * t
                        + (0.046 if i == 13 and j == 1 else 0),
                        z + u * (0.037 + 0.028 * t),
                    )
                    for j, u in enumerate([-1, 0, 0.77, 1])
                ]
            )
        cloth(rows, ["7750CF", violet, "E9D8FF"])


def cape():
    band(red)
    disk(0, 0.209, -0.014, 0.049, gold, 0.039)
    disk(0, 0.214, -0.014, 0.031, "B32B52")
    rows = []
    for i, (y, z, w) in enumerate(
        [
            (-0.065, 0.009, 0.168),
            (-0.21, 0.026, 0.194),
            (-0.36, 0.012, 0.221),
            (-0.51, -0.062, 0.252),
            (-0.62, -0.048, 0.27),
            (-0.72, -0.072, 0.286),
        ]
    ):
        rows.append(
            [
                (
                    w * j / 6,
                    (
                        max(y, -0.31 - 0.025 * abs(j) - 0.012 * i)
                        if abs(j) < 4
                        else y + (0.073 if i == 5 and j % 2 else 0)
                    ),
                    z - 0.145 * (j / 6) ** 2 + 0.029 * (j % 2),
                )
                for j in range(-6, 7)
            ]
        )
    cloth(rows, ["A31E48", "FF8076", red, "D93151", red, "FF8076"] * 2)
