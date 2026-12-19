import sys
from pathlib import Path
from math import cos, pi, tau

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band, peak


def build(k):

    crown(
        [(0.217, 0.18), (0.218, 0.239), (0.196, 0.296), (0.147, 0.352), (0.08, 0.384), (0, 0.39)],
        s.RED,
        48,
        lambda x, y, z, a, j: (x, y, z + 0.008 * cos(12 * a)),
    )
    for j in range(3):
        r, z = 0.227 + 0.019 * j, 0.21 - 0.045 * j
        arc = (pi + 0.6, tau - 0.6)
        crown([(r - 0.026, z + 0.041), (r, z), (r, z - 0.025), (r - 0.014, z - 0.025), (r - 0.026, z + 0.041)], s.COAT, 18, arc=arc)
        band(r, z - 0.024, 0.014, s.RED_LO, n=18, arc=arc)
    peak(s.COAT, s.PLUM, 0.067)
    band(0.218, 0.187, 0.041, s.RED_LO)
    for i in (-1, 1):
        s.tube(
            [
                (0, 0.246, 0.257, 0.034),
                (0.091 * i, 0.241, 0.277, 0.034),
                (0.178 * i, 0.225, 0.351, 0.025),
                (0.212 * i, 0.212, 0.466, 0),
            ],
            s.GOLD,
            14,
            8,
            0.35,
            (0, 0, 1),
        )
        for x, y in [(0.065, 0.212), (0.115, 0.181)]:
            s.ball((i * x, y, 0.211), (0.012,) * 3, s.GOLD, 8, 5)
    s.ball((0, 0.26, 0.254), (0.046, 0.022, 0.046), s.BRONZE)
    s.ball((0, 0.28, 0.254), (0.031, 0.011, 0.031), s.GOLD, 12, 7)
    s.ball((0, 0, 0.39), (0.04, 0.04, 0.018), s.GOLD, 12, 6)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Crimson kabuto, layered plum neck armor and gold crescent'])
