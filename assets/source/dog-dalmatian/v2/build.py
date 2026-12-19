import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "riders"))
from smooth import *
from rider_coats import limbs, snout

MILK, INK = "FFF5E7", "2B1B38"


def spots(obj, marks):
    """Lays crisp, uneven patches on the surface. Each mark is (x, y, z, radius), mirrored across X where the mesh reaches."""
    tree = BVHTree.FromPolygons([v.co for v in obj.data.vertices], [p.vertices for p in obj.data.polygons])
    whole = bmesh.new()
    whole.from_mesh(obj.data)
    for j, (x, y, z, r) in enumerate(marks):
        for side in (-1, 1) if x else (1,):
            at, normal, _, away = tree.find_nearest(V((side * x, y, z)))
            if away > r:
                continue
            across = normal.orthogonal().normalized()
            up = normal.cross(across)
            verts, n = [], 10
            for ring in (0, 0.55, 1):
                for i in range(n if ring else 1):
                    a = tau * i / n
                    reach = ring * r * (1 + 0.16 * sin(2 * a + j * 1.7 + side) + 0.1 * sin(3 * a + j))
                    p, out, _, _ = tree.find_nearest(at + (across * cos(a) + up * sin(a)) * reach)
                    verts.append(p + out * 0.004)
            faces = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
            faces += [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
            patch = mesh(verts, faces, INK)
            if patch.data.polygons[0].normal.dot(normal) < 0:
                patch.data.flip_normals()
            whole.from_mesh(patch.data)
            bpy.data.objects.remove(patch)
    whole.to_mesh(obj.data)
    whole.free()


def build(k):
    body = skin(
        [
            ball((0, -0.22, 0.93), (0.18, 0.165, 0.15), MILK),
            ball((0, -0.105, 1.07), (0.16, 0.17, 0.275), MILK, rot=(-0.65, 0, 0)),
            ball((0, 0.02, 1.19), (0.168, 0.15, 0.16), MILK),
            neck(MILK),
        ],
        MILK,
        0.012,
        1150,
    )
    spots(
        body,
        [
            (0.16, -0.12, 1.09, 0.055),
            (0.12, -0.215, 1.14, 0.035),
            (0.08, -0.105, 1.27, 0.051),
            (0.165, -0.25, 0.93, 0.06),
            (0.085, -0.36, 0.98, 0.035),
            (0, -0.26, 1.15, 0.045),
            (0.11, 0.14, 1.23, 0.044),
            (0, 0.165, 1.15, 0.037),
            (0.115, 0.06, 1.31, 0.027),
        ],
    )
    finish("Body")
    tail = tube(
        [(0, -0.3, 0.95, 0.066), (0, -0.53, 1.045, 0.046), (0, -0.72, 1.21, 0.03), (0, -0.77, 1.38, 0)], MILK, 14, 8
    )
    spots(
        tail,
        [(0.035, -0.45, 1, 0.042), (0.03, -0.57, 1.08, 0.029), (0.02, -0.705, 1.19, 0.032), (0, -0.77, 1.35, 0.05)],
    )
    joint("Tail", TAIL)

    def mask(p):
        return INK if (p - V((0.135, 0.34, 1.615))).length < 0.133 else MILK

    skull_skin = skin([skull(MILK), ball((0, 0.255, 1.49), (0.206, 0.139, 0.137), MILK)], mask, 0.011, 1350)
    spots(
        skull_skin,
        [
            (0.19, 0.18, 1.715, 0.039),
            (0.08, 0.025, 1.735, 0.043),
            (0.12, -0.026, 1.53, 0.053),
            (0.21, 0.245, 1.5, 0.036),
            (0.045, 0.258, 1.772, 0.03),
            (0, -0.055, 1.62, 0.038),
        ],
    )
    snout(MILK, 0.564, 0.13, 0.114, 0.075)
    for side in (-1, 1):
        eye(side)
        tube(
            [
                (side * 0.063, 0.362, 1.688, 0.006),
                (side * 0.11, 0.343, 1.713, 0.014),
                (side * 0.172, 0.295, 1.692, 0.003),
            ],
            MILK if side > 0 else INK,
            6,
            7,
        )
    head = finish_head()
    ball((0.043, 0.501, 1.431), (0.055, 0.079, 0.023), RED, 12, 7, (-0.48, 0, -0.28))
    jaw(head, 0.518, 0.115, MILK)
    for side in (-1, 1):
        c = INK if side < 0 else MILK
        root = (side * 0.15, 0.1, 1.69)
        flap = tube(
            [
                (*root, 0.057),
                (side * 0.247, 0.098, 1.702, 0.089),
                (side * 0.299, 0.096, 1.592, 0.106),
                (side * 0.319, 0.108, 1.433, 0.117),
                (side * 0.315, 0.115, 1.35, 0.083),
                (side * 0.30, 0.115, 1.32, 0),
            ],
            c,
            16,
            14,
            0.36,
            (0, 1, 0),
        )
        if side > 0:
            spots(
                flap,
                [
                    (0.32, 0.07, 1.61, 0.046),
                    (0.348, 0.16, 1.465, 0.05),
                    (0.334, 0.064, 1.385, 0.034),
                    (0.278, 0.15, 1.69, 0.033),
                ],
            )
        finish_ear(head, side, root, c)
    before = set(bpy.context.scene.objects)
    limbs(MILK, MILK, 0.092)
    for o in set(bpy.context.scene.objects) - before:
        if o.name.startswith("Haunch"):
            spots(
                o,
                [
                    (0.125, 0.055, 0.095, 0.052),
                    (0.11, -0.055, 0.192, 0.043),
                    (0.09, 0.044, 0.292, 0.038),
                    (0, 0.144, 0.133, 0.055),
                ],
            )
        elif o.name.startswith("Shin"):
            spots(o, [(0.075, 0.01, 0.075, 0.035), (0.047, 0.01, 0.252, 0.027)])
        elif o.name.startswith("Arm"):
            spots(o, [(0.083, 0.02, -0.045, 0.04), (0.17, 0.077, -0.146, 0.039), (0.169, 0.23, -0.15, 0.032)])


if __name__ == "__main__":
    single(__file__, build, changes=["Asymmetric mask and hanging ears", "Spotted coat and curled pink tongue"])
