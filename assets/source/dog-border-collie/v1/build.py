import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "riders"))
from smooth import *
from rider_coats import limbs, snout

INK, SNOW, MINT = "302039", "FFF6ED", "A1FFE4"


def build(k):
    skin(
        [
            ball((0, -0.22, 0.94), (0.18, 0.165, 0.15), INK),
            ball((0, -0.1, 1.07), (0.168, 0.17, 0.28), INK, rot=(-0.65, 0, 0)),
            ball((0, 0.02, 1.18), (0.17, 0.154, 0.155), INK),
            neck(INK),
        ],
        lambda p: SNOW if p.z > 1.22 else INK,
        0.014,
        800,
    )
    ball((0, 0.083, 1.146), (0.13, 0.118, 0.187), SNOW, 14, 9, (-0.43, 0, 0))
    ruff = ball((0, 0.022, 1.23), (0.195, 0.176, 0.113), SNOW, 16, 9, (-0.35, 0, 0))
    for j in range(18):
        a = tau * j / 18
        n = V((cos(a), sin(a), 0))
        p, _ = surface(ruff)((0, 0.022, 1.23), n)
        lock(p, (0, -0.35, -1), n, 0.152 + 0.033 * (j % 2), 0.053, SNOW, 0.31)
    finish("Body")
    tube(
        [
            (0, -0.3, 0.95, 0.085),
            (0, -0.49, 1, 0.107),
            (0, -0.71, 0.951, 0.112),
            (0, -0.9, 0.864, 0.093),
            (0, -1.066, 0.856, 0.06),
            (0, -1.19, 0.927, 0),
        ],
        lambda p: SNOW if p.y < -0.92 else INK,
        18,
        12,
    )
    for i, (y, z, r) in enumerate([(-0.5, 1, 0.104), (-0.67, 0.97, 0.106), (-0.84, 0.89, 0.094), (-0.98, 0.85, 0.073)]):
        for j in range(6):
            a = tau * (j + 0.5 * (i % 2)) / 6
            n = V((cos(a), 0, sin(a)))
            lock(
                V((0, y, z)) + n * r,
                (0, -1, 0.25 if i == 3 else -0.32),
                n,
                0.169,
                0.052,
                SNOW if i == 3 else COAT_LIT if j % 2 else INK,
                0.21,
            )
    joint("Tail", TAIL)

    def blaze(p):
        return SNOW if p.y > 0.22 and abs(p.x) < 0.035 + 0.36 * abs(p.z - 1.676) else INK

    coat = skin([skull(INK), ball((0, 0.245, 1.49), (0.195, 0.148, 0.122), INK)], blaze, 0.012, 1230)
    cheek = surface(coat)
    snout(SNOW, 0.597, 0.11, 0.101, 0.055)
    for s in (-1, 1):
        rot = (0, -s * 0.29, -s * 0.38)
        ball((s * 0.119, 0.344, 1.612), (0.083, 0.048, 0.049), PLUM, 12, 8, rot)
        ball((s * 0.12, 0.358, 1.61), (0.069, 0.043, 0.035), MINT, 14, 8, rot)
        ball((s * 0.11, 0.388, 1.608), (0.026, 0.022, 0.033), PLUM, 10, 7, rot)
        ball((s * 0.12, 0.408, 1.619), (0.009, 0.005, 0.009), WHITE, 6, 4)
        tube(
            [
                (s * 0.042, 0.382, 1.616, 0.01),
                (s * 0.103, 0.39, 1.643, 0.019),
                (s * 0.17, 0.355, 1.666, 0.016),
                (s * 0.202, 0.292, 1.67, 0),
            ],
            INK,
            7,
            7,
        )
        for j in range(5):
            p, n = cheek((0, 0.184, 1.606 - 0.04 * j), (s, 0, 0))
            lock(p, (s, -0.72, -0.42 - 0.21 * j), n, 0.136, 0.047, INK if j % 2 else COAT_LIT, 0.48)
    head = finish_head()
    jaw(head, 0.551, 0.098, SNOW)
    for s in (-1, 1):
        root = (s * 0.15, 0.1, 1.69)
        ear(
            [
                (*root, 0.083),
                (s * 0.239, 0.085, 1.8, 0.101),
                (s * 0.293, 0.102, 1.936, 0.068),
                (s * 0.319, 0.178, 1.924, 0.057),
                (s * 0.348, 0.226, 1.829, 0),
            ],
            (1, -s * 0.4, 0),
            INK,
            "BB7488",
            10,
        )
        finish_ear(head, s, root, INK)
    limbs(INK, SNOW, 0.096, True)


if __name__ == "__main__":
    single(
        __file__, build, changes=["Full white ruff and feathered legs", "Mint stare, tipped ears and low brush tail"]
    )
