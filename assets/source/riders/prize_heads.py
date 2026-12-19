"""Smooth prize headgear, in head socket coordinates."""

from math import cos, sin, pi, tau, sqrt
from smooth import ball, tube, sheet, loop, lathe, PLUM, WHITE, GOLD, CYAN, CORAL, CREAM

PINK, MINT, BLUE = "F477DC", "75E6BF", "475288"
SIDES = (-1, 1)


def shell(color, trim=PLUM, bucket=False):
    # A full dome, so it still reads as a hat from behind; ears come out through it.
    def point(a, t, scale=1):
        y = 0.038 + 0.229 * sin(a) * scale
        return 0.222 * cos(a) * scale, y, t

    def dome(u, v):
        a = tau * u
        r = cos(v * pi / 2) ** (0.23 if bucket else 0.86)
        return point(a, 0.161 + 0.154 * sin(v * pi / 2), r)

    sheet(dome, 40, 9, color, trim, 0.012)
    tube([(*point(tau * i / 48, 0.161), 0.014) for i in range(49)], trim, 48, 6, cap=False)


def cat_ear_helmet():
    shell(PINK)
    for d in SIDES:
        for y, w, h, c in ((0.124, 0.078, 0.416, PLUM), (0.147, 0.057, 0.385, PINK)):
            tube(
                [(d * 0.095, y, 0.244, w), (d * 0.126, y, 0.317, w * 0.72), (d * 0.169, y - 0.01, h, 0.006)],
                c,
                8,
                10,
                flat=0.39,
                side=(1, 0, 0),
            )
        tube(
            [
                (d * 0.169, 0.122, 0.166, 0.016),
                (d * 0.223, 0.098, 0.075, 0.017),
                (d * 0.239, 0.075, -0.058, 0.017),
                (d * 0.167, 0.075, -0.166, 0.017),
                (0, 0.075, -0.226, 0.017),
            ],
            PLUM,
            14,
            8,
        )
        ball((d * 0.246, 0.076, -0.054), (0.019, 0.032, 0.031), GOLD, 10, 6)


def racing_cap():
    shell(CORAL)
    sheet(
        lambda u, v: ((u - 0.5) * 0.065, 0.038 + 0.24 * cos(pi * v), 0.163 + 0.165 * sin(pi * v)),
        3,
        24,
        CREAM,
        CREAM,
        0.006,
    )
    sheet(
        lambda u, v: (
            (u - 0.5) * 0.37,
            0.126 + 0.117 * sin(pi * u) + 0.112 * v * sin(pi * u) ** 0.5,
            0.16 + 0.087 * v * sin(pi * u) ** 0.6,
        ),
        24,
        5,
        PLUM,
        CORAL,
        0.018,
    )
    ball((0, 0.038, 0.322), (0.032, 0.032, 0.015), PLUM)


def bucket_hat():
    shell(MINT, "215167", True)

    def brim(u, v):
        a = pi * u
        return (
            (0.19 + 0.075 * v) * cos(a),
            0.099 + (0.154 + 0.109 * v) * sin(a),
            0.17 - 0.04 * v + 0.014 * cos(4 * a) * v,
        )

    sheet(brim, 28, 5, "215167", MINT, 0.016)
    sheet(
        lambda u, v: (0.212 * cos(pi * u), 0.104 + 0.175 * sin(pi * u), 0.17 + 0.042 * v),
        24,
        2,
        "215167",
        "215167",
        0.009,
    )
    ball((0.067, 0.274, 0.207), (0.047, 0.015, 0.045), GOLD, 12, 6)
    tube([(0.047, 0.285, 0.189, 0.006), (0.084, 0.282, 0.228, 0.006)], PLUM, 3, 6)


def mohawk_helmet():
    shell(BLUE)
    for i in range(-3, 4):
        y = 0.061 * i
        z = 0.512 - 3.7 * y * y
        tube(
            [
                (0, y + 0.038, 0.262 - 2 * y * y, 0.048),
                (0, y, 0.34 - 2 * y * y, 0.047),
                (0, y * 1.45 - 0.068, z, 0.004),
            ],
            PINK if i % 2 else "FF4489",
            9,
            10,
            flat=0.65,
            side=(1, 0, 0),
        )


def crown_helmet():
    shell("823F95")

    def crown(u, v):
        a = tau * u
        r = 0.115 + 0.028 * v
        return r * cos(a), 0.082 + r * sin(a), 0.266 + 0.014 * cos(a) + v * (0.077 + 0.083 * cos(4 * a) ** 6)

    sheet(crown, 64, 3, GOLD, "BD7535", 0.016)
    for i in range(8):
        a = i * pi / 4
        ball(
            (0.13 * cos(a), 0.082 + 0.13 * sin(a), 0.312 + 0.014 * cos(a)),
            (0.021,) * 3,
            CYAN if i % 2 else CORAL,
            10,
            6,
        )


def halo_helmet():
    shell(WHITE, "8799CE")
    loop(0.16, 0.135, 0.427, 0.022, 0.022, GOLD, 36)
    loop(0.164, 0.139, 0.443, 0.007, 0.007, WHITE, 36, k=6)
    for d in SIDES:
        for i in range(3):
            tube(
                [
                    (d * 0.142, 0.157, 0.17, 0.031),
                    (d * (0.215 + 0.018 * i), 0.157, 0.182 + 0.036 * i, 0.034),
                    (d * (0.274 + 0.032 * i), 0.164, 0.209 + 0.067 * i, 0.002),
                ],
                WHITE if i != 1 else "CDD5FF",
                8,
                8,
            )


def jet_visor():
    shell(CORAL)
    ball((0, 0.216, 0.189), (0.214, 0.087, 0.077), PLUM, 24, 10)
    ball((0, 0.231, 0.191), (0.198, 0.081, 0.063), BLUE, 24, 10)
    tube([(-0.112, 0.297, 0.21, 0.009), (0, 0.312, 0.22, 0.007), (0.072, 0.30, 0.224, 0.002)], CYAN)
    for d in SIDES:
        at = (d * 0.27, 0.114, 0.053)
        lathe(at, (0, -1, 0), [(0, 0), (0.042, 0.031), (0.052, 0.21), (0.061, 0.291)], WHITE, 16)
        lathe(at, (0, -1, 0), [(0.062, 0.276), (0.066, 0.306), (0.049, 0.319), (0, 0.319)], PLUM, 16)
        lathe(at, (0, -1, 0), [(0.045, 0.316), (0.036, 0.353), (0, 0.411)], CORAL, 16)
        tube(
            [
                (d * 0.156, 0.213, 0.175, 0.023),
                (d * 0.236, 0.149, 0.137, 0.025),
                (d * 0.27, 0.078, 0.076, 0.025),
            ],
            CORAL,
        )


def glasses(hud):
    loop(0.252, 0.229, 0.039, 0.019, 0.01, PLUM, 32, 2.55, 6.88)

    def lens(u, v, offset=0):
        x = (u - 0.5) * 0.514
        edge = sqrt(max(0, 1 - (x / 0.26) ** 6))
        bottom = -0.019 + 0.066 * max(0, 1 - abs(x) / 0.092) ** 1.5
        z = 0.06 + edge * ((bottom - 0.06) * (1 - v) + 0.074 * v)
        return x, 0.32 - 1.88 * x * x - 0.038 * (v - 0.5) ** 2 + offset, z

    sheet(lens, 32, 6, PLUM if hud else WHITE, PLUM, 0.017)
    colors = ["168FAB", CYAN] if hud else ["453682", "A548B6", PINK, CYAN]
    for i, c in enumerate(colors):
        sheet(
            lambda u, v: lens(0.024 + 0.952 * u, 0.09 + 0.82 * (i + v) / len(colors), 0.013),
            28,
            2,
            c,
            c,
            0.007,
        )
    for d in SIDES:
        tube(
            [
                (d * 0.206, 0.132, 0.04, 0.018),
                (d * 0.238, 0.163, 0.058, 0.019),
                (d * 0.249, 0.202, 0.068, 0.02),
            ],
            CYAN if hud else WHITE,
        )
        tube(
            [
                (*lens(0.5 + d * 0.25 + 0.075 * t, 0.78 - 0.47 * t, 0.021), 0.01 - 0.006 * t)
                for t in (0, 0.5, 1)
            ],
            WHITE,
            5,
            6,
        )
    if hud:
        tube([(0.252, 0.16, 0.065, 0.013), (0.29, 0.128, 0.249, 0.009)], PLUM)
        ball((0.29, 0.128, 0.249), (0.026,) * 3, CORAL, 10, 6)
        for i in range(-2, 3):
            tube(
                [(*lens(0.5 + i * 0.061, v, 0.022), 0.005) for v in (0.5, 0.65 + 0.12 * (i % 2))], WHITE, 3, 6
            )


def mirror_shades():
    glasses(False)


def visor_hud():
    glasses(True)


def ace_goggles():
    shell("965039", "532F38")
    tube([(-0.063, 0.29, 0.079, 0.015), (0, 0.302, 0.092, 0.019), (0.063, 0.29, 0.079, 0.015)], GOLD)
    for d in SIDES:
        ball((d * 0.228, 0.089, 0.021), (0.042, 0.078, 0.154), "824331", 14, 8)
        ball((d * 0.272, 0.079, -0.041), (0.014, 0.034, 0.034), GOLD, 10, 6)
        at, axis = (d * 0.111, 0.213, 0.054), (d * 0.32, 1, 0)
        lathe(at, axis, [(0.086, -0.056), (0.112, 0.019), (0.11, 0.061), (0.086, 0.076)], PLUM, 20, 0.82)
        lathe(
            at,
            axis,
            [(0.109, 0.048), (0.114, 0.065), (0.103, 0.083), (0.083, 0.085), (0.078, 0.072)],
            GOLD,
            20,
            0.82,
        )
        lathe(at, axis, [(0.085, 0.078), (0.072, 0.092), (0.044, 0.104), (0, 0.11)], CYAN, 20, 0.82)
        tube([(d * 0.122, 0.326, 0.091, 0.009), (d * 0.164, 0.319, 0.042, 0.004)], WHITE, 4, 6)
