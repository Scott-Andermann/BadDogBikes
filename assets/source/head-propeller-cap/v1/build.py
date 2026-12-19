import sys
from pathlib import Path
from math import pi

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band


def build(k):

    for i, c in enumerate([s.BLUE, s.CORAL, s.GOLD, '65E3BE'] * 2):
        crown(
            [(0.21, 0.185), (0.21, 0.22), (0.185, 0.264), (0.14, 0.302), (0.08, 0.32), (0, 0.327)],
            c,
            8,
            arc=((i - 0.5) * pi / 4, (i + 0.5) * pi / 4),
        )
    band(0.213, 0.174, 0.036, s.BLUE)
    s.tube([(0, 0, 0.315, 0.014), (0, 0, 0.414, 0.012)], s.COAT)
    for i in (-1, 1):
        s.ball((0.104 * i, 0.04 * i, 0.411), (0.116, 0.044, 0.012), s.CORAL, 16, 7, (0.27, 0, 0.37))
    s.ball((0, 0, 0.417), (0.033, 0.033, 0.027), s.GOLD)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Four-color panels and twin rotor blades'])
