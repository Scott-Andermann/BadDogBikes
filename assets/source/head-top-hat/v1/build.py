import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band, brim, bone


def build(k):

    crown(
        [
            (0.207, 0.18),
            (0.208, 0.238),
            (0.205, 0.25),
            (0.19, 0.31, 0.011),
            (0.203, 0.451, 0.042),
            (0.221, 0.487, 0.05),
            (0.219, 0.506, 0.05),
            (0, 0.506, 0.05),
        ],
        'AC8AFF',
        48,
        lambda x, y, z, a, j: (x, y, z - 0.21 * x if j >= 3 else z),
    )
    brim('7951BF', s.COAT, 0.013)
    band(0.211, 0.21, 0.06, s.CYAN)
    bone(-0.054, 0.208, 0.288, 0.98, 0.116, s.GOLD)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Tilted violet silk, cyan ribbon and a gold bone'])
