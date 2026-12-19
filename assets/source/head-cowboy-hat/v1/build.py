import sys
from pathlib import Path
from math import sin

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band, brim, bone


def build(k):

    def pinch(x, y, z, a, j):
        return x, y, z - 0.046 * sin(a) ** 2 * max(0, (z - 0.304) / 0.08)

    crown(
        [(0.2, 0.185), (0.213, 0.23), (0.206, 0.25), (0.2, 0.312), (0.181, 0.375), (0.15, 0.389), (0.09, 0.374), (0, 0.325)],
        s.PEACH_LO,
        48,
        pinch,
    )
    brim(s.PEACH_LO, s.BRONZE, 0.115)
    band(0.214, 0.209, 0.051, s.COAT)
    bone(0, 0.226, 0.237, 0, 0.091, s.GOLD)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Rolled brim, pinched felt and bone buckle'])
