import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import smooth as s
from millinery import crown, band


def build(k):

    crown([(0.219, 0.174), (0.236, 0.209), (0.23, 0.273), (0.19, 0.336), (0.125, 0.376), (0, 0.394)], s.WHITE, 48)
    band(0.24, 0.184, 0.027, s.CORAL, n=48)

    def shield(u, v):
        t = 2 * u - 1
        return 0.172 * t, 0.271 - 0.052 * v * v - 0.109 * t * t, 0.199 + 0.121 * v - 0.018 * t * t

    s.sheet(shield, 24, 7, s.BRONZE, s.GOLD, 0.016)
    for v in (0, 1):
        s.tube([(*shield(i / 12, v), 0.01) for i in range(13)], s.COAT, 24, 8)
    s.tube([(*shield(u, 0.78), 0.008) for u in (0.55, 0.64, 0.73, 0.8)], s.CREAM, 8, 6)
    for i in (-1, 1):
        s.lathe(
            (i * 0.212, 0.1, 0.235), (i, 0, 0), [(0, 0), (0.057, 0), (0.06, 0.037), (0.05, 0.051), (0, 0.051)], s.SLATE, 16
        )
        s.ball((i * 0.265, 0.1, 0.235), (0.011, 0.039, 0.039), s.WHITE, 12, 8)
        s.ball((i * 0.275, 0.1, 0.235), (0.006, 0.021, 0.021), s.CYAN, 10, 6)
    s.tube([(0.244, 0.1, 0.262, 0.014), (0.262, 0.1, 0.42, 0.009)], s.COAT)
    s.ball((0.262, 0.1, 0.421), (0.024,) * 3, s.CORAL, 12, 7)


if __name__ == '__main__':
    s.single(__file__, build, changes=['Open white flight shell with raised gold shield, radio and antenna'])
