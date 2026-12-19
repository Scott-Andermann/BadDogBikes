import sys
from pathlib import Path
from math import cos, sin, tau

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band


def build(k):

    def pleat(x, y, z, a, j):
        f = 1 + 0.032 * cos(24 * a)
        return x * f, y * f, z

    crown([(0.19, 0.177), (0.21, 0.18), (0.21, 0.197), (0.19, 0.31), (0.154, 0.334)], s.WHITE, 96, pleat)
    band(0.21, 0.179, 0.023, 'DED6EE')
    s.ball((0, 0, 0.391), (0.2, 0.206, 0.108), s.WHITE)
    for i in range(9):
        a = tau * i / 9
        s.ball(
            (0.154 * cos(a), 0.154 * sin(a), 0.39 + 0.015 * cos(3 * a)),
            (0.086, 0.086, 0.092),
            s.WHITE,
            12,
            8,
        )
    for x, z, r in [(0.018, 0.258, 0.024), (0.038, 0.277, 0.012), (-0.011, 0.286, 0.007), (0.01, 0.23, 0.009)]:
        s.ball((x, 0.202 - 2 * x * x, z), (r, 0.009, r * 1.15), s.CORAL, 10, 6)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Pleated toque with a splash of tomato sauce'])
