"""Hat profiles in socket space. Each row gives radius, height and optional lateral drift."""

from math import cos, sin, tau
from smooth import ball, mesh, tube, sheet


def crown(rows, color, n=32, shape=None, arc=(0, tau)):
    verts, faces = [], []
    for j, (r, z, *shift) in enumerate(rows):
        for i in range(n + 1):
            a = arc[0] + (arc[1] - arc[0]) * i / n
            # Full and round, so it still reads as a hat from behind; ears come out through it.
            y = r * sin(a)
            x = r * cos(a) + (shift[0] if shift else 0)
            verts.append(shape(x, y, z, a, j) if shape else (x, y, z))
            if i and j:
                p = len(verts) - 1
                faces.append((p - n - 2, p - n - 1, p, p - 1))
    shell = mesh(verts, faces, color)
    # An open shell can come out inside out, which Unity draws as hollow.
    if sum(p.area * p.normal.dot((p.center.x, p.center.y, p.center.z - 0.15)) for p in shell.data.polygons) < 0:
        shell.data.flip_normals()
    return shell


def band(r, z, h, color, **kw):
    crown(
        [(r - 0.018, z), (r, z), (r + 0.005, z + 0.006), (r + 0.005, z + h - 0.006), (r, z + h), (r - 0.018, z + h)],
        color,
        **kw,
    )


def brim(color, lining, curl=0):
    """All the way round; `curl` lifts the sides."""
    def point(u, v):
        a = tau * u
        r = 0.19 + 0.1 * v
        return r * cos(a), 0.01 + r * sin(a), 0.189 + 0.012 * v + curl * cos(a) ** 4 * v

    sheet(point, 48, 5, color, lining, 0.018)


def peak(color, lining, curl=0):
    """Only over the brow."""
    def point(u, v):
        t = 2 * u - 1
        return ((0.07 + 0.205 * v) * t, 0.146 + 0.135 * v - 0.071 * t * t, 0.189 + 0.015 * v + curl * t**4 * v)

    sheet(point, 24, 5, color, lining, 0.018)


def bone(x, y, z, angle, length, color):
    dx, dz = length * cos(angle) / 2, length * sin(angle) / 2
    w = length * 0.09
    tube([(x - dx, y, z - dz, w), (x + dx, y, z + dz, w)], color, 2, 8)
    for i in (-1, 1):
        for j in (-1, 1):
            ball((x + i * dx - j * w * sin(angle), y, z + i * dz + j * w * cos(angle)), (w * 1.3, w, w * 1.3), color, 8, 5)
