import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band


def build(k):

    crown([(0.21, 0.18), (0.212, 0.24), (0.185, 0.302), (0.125, 0.351), (0.06, 0.37), (0, 0.375)], s.SLATE_LIT)
    band(0.217, 0.178, 0.054, s.GOLD)
    s.tube(
        [
            (0, 0.217, 0.21, 0.018),
            (0, 0.187, 0.302, 0.018),
            (0, 0, 0.375, 0.018),
            (0, -0.187, 0.302, 0.018),
            (0, -0.217, 0.21, 0.018),
        ],
        s.GOLD,
        24,
        8,
    )
    for i in (-1, 1):
        s.tube(
            [
                (0.077 * i, 0.15, 0.286, 0.061),
                (0.173 * i, 0.16, 0.302, 0.057),
                (0.254 * i, 0.164, 0.376, 0.036),
                (0.266 * i, 0.168, 0.485, 0),
            ],
            s.CREAM,
            16,
            12,
        )
        s.tube([(0.079 * i, 0.15, 0.286, 0.07), (0.121 * i, 0.156, 0.291, 0.068)], s.GOLD, 4, 14)
        for j in (-1, 1):
            for x, y in [(0, 0.222), (0.045, 0.215), (0.088, 0.192)]:
                if (x or i == 1) and (j > 0 or x < 0.06):
                    s.ball((i * x, j * y if j > 0 else -(0.221 - 15 * x * x), 0.204), (0.012,) * 3, s.COAT, 8, 5)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Gilt riveted steel and upswept ivory horns'])
