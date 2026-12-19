import sys
from pathlib import Path
from math import cos, sin, tau

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band


def build(k):

    def knit(x, y, z, a, j):
        puff = 1 + 0.035 * cos(24 * a)
        return x * puff, y * puff - 0.07 * max(0, (z - 0.26) / 0.14), z

    crown(
        [
            (0.19, 0.18),
            (0.213, 0.23),
            (0.21, 0.28),
            (0.188, 0.33),
            (0.14, 0.365, -0.012),
            (0.08, 0.39, -0.023),
            (0, 0.398, -0.027),
        ],
        'AC8AFF',
        96,
        knit,
    )
    band(0.215, 0.174, 0.07, '8661D7', n=96, shape=knit)
    s.ball((-0.033, -0.09, 0.437), (0.073, 0.078, 0.068), 'D9BFFF')
    for i in range(8):
        a = tau * i / 8
        s.ball((-0.033 + 0.05 * cos(a), -0.09 + 0.049 * sin(a), 0.439 + 0.017 * cos(3 * a)), (0.031,) * 3, 'D9BFFF', 8, 5)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Ribbed lavender cuff and slouched pom-pom'])
