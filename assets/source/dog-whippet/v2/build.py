import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "riders"))
from smooth import *
from rider_coats import limbs, snout

MAUVE, PALE, TIP = "9584B4", "F8EAFE", "47345F"


def build(k):
    skin(
        [
            ball((0, -0.232, 0.92), (0.16, 0.148, 0.136), MAUVE),
            tube([(0, -0.24, 0.93, 0.113), (0, -0.13, 1.054, 0.103), (0, -0.02, 1.16, 0.139)], MAUVE),
            ball((0, 0.018, 1.18), (0.145, 0.148, 0.174), MAUVE),
            neck(MAUVE),
        ],
        MAUVE,
        0.012,
        1100,
    )
    ball((0, 0.089, 1.16), (0.088, 0.099, 0.166), PALE, 16, 10, (-0.47, 0, 0))
    finish("Body")
    tube(
        [
            (0, -0.3, 0.95, 0.053),
            (0, -0.53, 0.997, 0.03),
            (0, -0.78, 0.867, 0.022),
            (0, -1.01, 0.846, 0.016),
            (0, -1.16, 0.983, 0.012),
            (0, -1.13, 1.12, 0),
        ],
        MAUVE,
        26,
        9,
    )
    joint("Tail", TAIL)

    coat = skin([skull(MAUVE), ball((0, 0.265, 1.506), (0.16, 0.135, 0.113), MAUVE)], MAUVE, 0.011, 1650)
    cheek = surface(coat)
    snout("C4AFDA", 0.572, 0.088, 0.078, 0.056)
    for s in (-1, 1):
        rot = (0, 0, -s * 0.39)
        ball((s * 0.115, 0.343, 1.613), (0.081, 0.055, 0.082), TIP, 16, 10, rot)
        ball((s * 0.117, 0.357, 1.613), (0.071, 0.05, 0.072), WHITE, 16, 10, rot)
        ball((s * 0.113, 0.39, 1.617), (0.044, 0.029, 0.057), PLUM, 14, 9, rot)
        ball((s * 0.128, 0.416, 1.642), (0.014, 0.008, 0.016), WHITE, 8, 5)
        tube(
            [(s * 0.061, 0.342, 1.704, 0.004), (s * 0.108, 0.32, 1.728, 0.014), (s * 0.159, 0.285, 1.708, 0.003)],
            TIP,
            6,
            7,
        )
        # Project the two edges of the zigzag along the cheek.
        rows = [(0.163, 0.228, 1.642), (0.211, 0.272, 1.582), (0.159, 0.226, 1.563), (0.257, 0.258, 1.472)]

        def bolt(u, v):
            a, b, z = spline(rows, 18)[round(u * 18)]
            p, n = cheek((0, a + (b - a) * v, z), (s, 0, 0))
            return p + n * 0.005

        sheet(bolt, 18, 3, "FFDF39", "FFDF39", 0.004)
    head = finish_head()
    jaw(head, 0.538, 0.082, PALE)
    for s in (-1, 1):
        root = (s * 0.15, 0.1, 1.69)
        ear(
            [
                (*root, 0.062),
                (s * 0.235, 0.06, 1.785, 0.078),
                (s * 0.293, -0.014, 1.9, 0.082),
                (s * 0.342, -0.105, 1.884, 0.064),
                (s * 0.35, -0.164, 1.788, 0),
            ],
            (1, s * 0.45, 0),
            lambda p: TIP if p.y < -0.077 else MAUVE,
            "F8A2AC",
            12,
        )
        finish_ear(head, s, root, MAUVE)
    limbs(MAUVE, PALE, 0.077)


if __name__ == "__main__":
    single(__file__, build, changes=["Folded rose ears and wide eyes", "Yellow cheek bolts and long whip tail"])
