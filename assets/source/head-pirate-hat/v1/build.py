import sys
from pathlib import Path
from math import cos, sin, pi

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, bone


def build(k):

    crown([(0.2, 0.18), (0.21, 0.225), (0.18, 0.3), (0.12, 0.34), (0, 0.36)], s.COAT)

    def fold(u, v):
        t = 2 * u - 1
        return t * (0.205 + 0.065 * v), 0.223 - 0.075 * t * t, 0.183 + v * (0.21 - 0.105 * sin(pi * t * 0.79) ** 2)

    def back(side):
        # The other two flaps of the tricorn, meeting in a point behind.
        def flap(u, v):
            a = 0.5 - (0.5 + pi / 2) * u
            r = 0.235 + 0.06 * (2 * u - 1) ** 2 + 0.02 * v
            return side * r * cos(a), r * sin(a), 0.183 + v * (0.075 + 0.095 * (2 * u - 1) ** 2)

        return flap

    for shape, steps in ((fold, 32), (back(1), 14), (back(-1), 14)):
        s.sheet(shape, steps, 4, s.COAT, s.PLUM, 0.02)
        s.tube([(*shape(i / 24, 1), 0.012) for i in range(25)], s.LILAC, 18, 6)
    for i in (-1, 1):
        bone(0, 0.24, 0.233, i * 0.36, 0.124, s.WHITE)
    s.ball((0, 0.237, 0.313), (0.055, 0.021, 0.046), s.WHITE, 14, 8)
    s.ball((0, 0.247, 0.283), (0.035, 0.018, 0.026), s.WHITE, 12, 6)
    for i in (-1, 1):
        s.ball((i * 0.024, 0.256, 0.318), (0.014, 0.008, 0.017), s.PLUM, 10, 6)
        s.ball((i * 0.046, 0.237, 0.333), (0.017, 0.012, 0.029), s.WHITE, 10, 6, (0, i * 0.55, 0))
    s.ball((0, 0.264, 0.288), (0.012, 0.006, 0.009), s.PLUM, 8, 5)
    s.tube(
        [(0.12, 0.167, 0.235, 0.008), (0.145, 0.165, 0.353, 0.046), (0.197, 0.15, 0.431, 0.036), (0.258, 0.148, 0.452, 0)],
        s.CORAL,
        14,
        8,
        0.26,
        (1, 0, 0),
    )


if __name__ == '__main__':
    s.single(__file__, build, changes=['Lilac tricorn with hound skull, crossbones and plume'])
