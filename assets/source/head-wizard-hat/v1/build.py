import sys
from pathlib import Path
from math import cos, sin, tau

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band, brim


def build(k):

    brim(s.BLUE, '5554A6', 0.046)
    crown(
        [
            (0.219, 0.185),
            (0.204, 0.24),
            (0.15, 0.314),
            (0.1, 0.398, -0.008),
            (0.066, 0.465, 0.02),
        ],
        s.BLUE,
        48,
    )
    # Swept along the bend: level rings would fold through each other here.
    s.tube([(-0.002, 0, 0.42, 0.08), (0.022, 0, 0.472, 0.066), (0.078, 0, 0.492, 0.046), (0.138, 0, 0.47, 0.028), (0.166, 0, 0.434, 0.012)], s.BLUE, 12, 20)
    band(0.216, 0.19, 0.034, '51529D')
    s.ball((0.166, 0, 0.434), (0.036,) * 3, s.CYAN)
    for side in (-1, 1):
        s.tube(
            [
                (0.029, side * 0.143, 0.343, 0),
                (-0.014, side * 0.145, 0.34, 0.012),
                (-0.034, side * 0.17, 0.306, 0.017),
                (-0.015, side * 0.189, 0.274, 0.012),
                (0.033, side * 0.188, 0.27, 0),
            ],
            s.GOLD,
            16,
            8,
        )
        for x, y, z, r in [(0.064, 0.187, 0.251, 0.027), (0.037, 0.131, 0.36, 0.023), (-0.019, 0.095, 0.414, 0.019)]:
            verts = [(x, side * (y + 0.012), z)]
            for i in range(10):
                a = tau * i / 10
                w = r if i % 2 == 0 else r * 0.46
                verts.append((x + w * sin(a), side * (y - 0.65 * w * cos(a)), z + w * cos(a)))
            verts.append((x, side * (y - 0.016), z))
            s.mesh(verts, [(k, i + 1, (i + 1) % 10 + 1) for k in (0, 11) for i in range(10)], s.GOLD)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Sky-blue bent cone with celestial gold appliqués and a cyan tip'])
