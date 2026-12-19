"""Articulated riders in the shared saddle pose."""

from math import sqrt
from mathutils import Vector as V


def build(k, breed):
    def ball(p, size, color, n=8, r=5, tilt=0):
        return k.ball(p, size, color, n, r, tilt)

    rod, empty, group = k.rod, k.empty, k.group
    P, W, F, L = k.PLUM, k.LAVENDER, k.CREAM, k.LILAC
    t, g, c, h, d, w = [
        breed == name
        for name in ("terrier", "greyhound", "corgi", "husky", "dalmatian", "whippet")
    ]
    coat, bib, width, length = {
        "terrier": ("483253", F, 0.188, 0.127),
        "greyhound": ("59668E", "DCE6FF", 0.149, 0.218),
        "corgi": ("EB8037", F, 0.224, 0.12),
        "husky": ("58617B", W, 0.198, 0.154),
        "dalmatian": (W, "FFF9F3", 0.17, 0.163),
        "whippet": ("9584B4", "F8EAFE", 0.134, 0.197),
    }[breed]
    slim = g or w
    socket = empty("socket_head", k.HEAD)
    empty("socket_neck", k.NECK)
    empty("seat_anchor", k.SEAT)
    ball((0, -0.224, 0.918), (max(width, 0.16), 0.19 if c else 0.154, 0.15), coat)
    ball((0, -0.103, 1.065), (width, width + 0.016, 0.328), coat, 12, 8, -0.55)
    ball((0, 0.027, 1.15), (width * 0.85, width * 0.88, 0.194), bib, 10, 6, -0.52)
    rod((0, 0.047, 1.2), (0, 0.128, 1.4), 0.128, coat, 0.15)
    ball(k.NECK, (0.146, 0.147, 0.149), coat)
    for s in (-1, 1):
        if h or t:
            for j in range(3):
                rod(
                    (s * 0.075, 0.063, 1.24 - 0.045 * j),
                    (s * (0.23 if h else 0.12), 0.18, 1.16 - 0.065 * j),
                    0.078 if h else 0.045,
                    bib,
                    0.001,
                    5,
                )
        if d:
            for x, y, z, r in [
                (0.16, -0.11, 1.07, 0.058),
                (0.131, -0.22, 1.04, 0.037),
                (0.155, -0.227, 0.94, 0.054),
                (0.127, -0.045, 1.18, 0.04),
            ]:
                ball((s * x, y, z), (0.022, r, r * 0.88), P, 6, 3)
    start = k.objects()
    root = (0, -0.313, 0.966)
    path = {
        "terrier": [(-0.49, 1.03, 0.08), (-0.68, 1.22, 0.066), (-0.79, 1.39, 0.003)],
        "greyhound": [(-0.5, 1.04, 0.046), (-0.73, 0.94, 0.025), (-0.92, 0.91, 0.004)],
        "corgi": [(-0.43, 1.028, 0.081), (-0.505, 1.096, 0.016)],
        "husky": [
            (-0.546, 1.06, 0.107),
            (-0.65, 1.23, 0.107),
            (-0.584, 1.39, 0.093),
            (-0.437, 1.415, 0.073),
            (-0.37, 1.296, 0.013),
        ],
        "dalmatian": [
            (-0.54, 1.045, 0.046),
            (-0.723, 1.21, 0.029),
            (-0.77, 1.377, 0.006),
        ],
        "whippet": [
            (-0.53, 0.982, 0.031),
            (-0.78, 0.84, 0.021),
            (-0.99, 0.837, 0.012),
            (-1.106, 0.94, 0.002),
        ],
    }[breed]
    a, r = root, 0.045 if slim else 0.086
    for j, (y, z, end) in enumerate(path):
        color = (
            P if d and j == 1 else bib if j == len(path) - 1 or h and j >= 3 else coat
        )
        rod(a, (0, y, z), r, color, end)
        if end > 0.02:
            ball((0, y, z), (end,) * 3, color, 8, 4)
        a, r = (0, y, z), end
    if t:
        for s in (-1, 1):
            rod(
                (0, path[-2][0], path[-2][1]),
                (s * 0.073, a[1] - 0.012, a[2] - 0.061),
                0.052,
                bib,
                0.001,
                5,
            )
    group(start, "Tail", root)

    start = k.objects()
    ball(k.HEAD, (0.257, 0.235, 0.245), coat, 18, 12)
    ball((0, 0.136, 1.413), (0.146, 0.149, 0.157), coat)
    if t or c or h:
        ball((0, 0.367, 1.623), (0.06 if c else 0.043, 0.037, 0.136), bib, 10, 6, 0.31)
    nose = 0.394 + length
    spread = 0.118 if slim else 0.15
    ball((0, 0.38, 1.501), (spread, length, 0.079), bib, 14, 7)
    ball((0, nose, 1.53), (0.074, 0.051, 0.052), P)
    ball((0.018, nose + 0.04, 1.553), (0.026, 0.012, 0.009), L, 8, 4)
    for s in (-1, 1):
        if h:
            ball((s * 0.111, 0.329, 1.578), (0.118, 0.061, 0.119), W, 10, 6)
        if d:
            for x, y, z, r in [
                (0.232, 0.214, 1.622, 0.051),
                (0.242, 0.147, 1.54, 0.031),
                (0.21, 0.09, 1.46, 0.047),
                (0.226, 0.097, 1.651, 0.026),
            ]:
                ball((s * x, y, z), (0.022, r, r * 1.17), P, 6, 3)
            if s < 0:
                ball((-0.116, 0.342, 1.607), (0.096, 0.044, 0.095), P)
        if w:
            for a, b in [
                ((0.21, 0.295, 1.599), (0.243, 0.236, 1.55)),
                ((0.243, 0.236, 1.55), (0.249, 0.182, 1.582)),
                ((0.249, 0.182, 1.582), (0.221, 0.071, 1.493)),
            ]:
                rod((s * a[0], *a[1:]), (s * b[0], *b[1:]), 0.021, "FFF099", 0.006, 5)
        eye = 0.034 if g else 0.069 if w else 0.052
        ball((s * 0.119, 0.354, 1.602), (0.068, 0.042, eye + 0.011), P)
        ball((s * 0.115, 0.373, 1.602), (0.057, 0.032, eye), W)
        if h:
            ball(
                (s * 0.109, 0.395, 1.6),
                (0.044, 0.02, 0.048),
                "52DEFF" if s > 0 else "B76B30",
                8,
                5,
            )
        ball((s * 0.105, 0.398, 1.601), (0.026 if h else 0.033, 0.019, eye * 0.84), P)
        ball((s * 0.113, 0.414, 1.601 + eye * 0.35), (0.011, 0.007, 0.011), W, 8, 4)
        brow = P if d or h or g else bib
        high = w or c or (d and s > 0)
        rod(
            (s * 0.044, 0.393, 1.701 if high else 1.631),
            (s * 0.19, 0.33, 1.675 if high else 1.64 if g else 1.71),
            0.024,
            brow,
            0.012,
        )
        ball((s * 0.109, 0.328, 1.481), (0.086 if slim else 0.108, 0.099, 0.079), bib)
        if t or h:
            for j in range(3):
                rod(
                    (s * 0.183, 0.266, 1.547 - 0.044 * j),
                    (s * (0.327 - 0.019 * j), 0.151 + 0.019 * j, 1.54 - 0.079 * j),
                    0.059,
                    coat if j == 0 else bib,
                    0.002,
                    5,
                )
        rod(
            (s * 0.175, 0.386, 1.522 if c else 1.49),
            (s * spread * 0.82, 0.453, 1.445),
            0.017,
            P,
            0.012,
        )
        rod((s * spread * 0.82, 0.453, 1.445), (0, nose - 0.015, 1.457), 0.014, P, 0.01)
        rod((s * 0.082, 0.437, 1.459), (s * 0.08, 0.442, 1.407), 0.019, W, 0.002, 6)
    if t:
        rod((0.118, 0.365, 1.7), (0.17, 0.376, 1.624), 0.014, k.SCAR, 0.004, 5)
        rod((0.125, 0.378, 1.658), (0.162, 0.367, 1.679), 0.006, P, 0.004, 5)
    head = group(start, "Head", k.NECK)
    k.parent(socket, head)
    start = k.objects()
    center = (0.302 + nose) / 2
    ball((0, center, 1.426), (spread * 0.91, center - 0.29, 0.044), bib, 12, 5)
    ball((0, center, 1.447), (spread * 0.94, center - 0.288, 0.023), P, 12, 5)
    ball(
        (0.028 if d else 0, center + (0.055 if d else -0.009), 1.455),
        (0.067 if d else 0.05, center - 0.301, 0.021),
        k.CORAL,
        10,
        5,
    )
    k.parent(group(start, "Jaw", (0, 0.302, 1.45)), head)
    for s, side in [(-1, "L"), (1, "R")]:
        start = k.objects()
        ear = (s * 0.155, 0.115, 1.71)
        if d or (t and s < 0):
            color = P if t or s > 0 else coat
            peak = (s * 0.304, 0.13, 1.799 if d else 1.906)
            rod(ear, peak, 0.107, color, 0.082, 6)
            end = (s * 0.323, 0.192, 1.48) if d else (-0.393, 0.242, 1.76)
            rod(peak, end, 0.093, color, 0.076 if d else 0.027, 6)
            if d:
                ball(end, (0.079, 0.076, 0.105), color, 8, 5)
                if s < 0:
                    ball((-0.386, 0.21, 1.513), (0.023, 0.049, 0.056), P, 6, 3)
        elif slim:
            peak = (s * 0.316, -0.219, 1.816) if g else (s * 0.309, -0.057, 1.92)
            rod(ear, peak, 0.103, coat, 0.014 if g else 0.059, 6)
            rod(
                (s * 0.238, 0.119, 1.756),
                peak,
                0.048,
                "72B8FF" if g else "FF98AA",
                0.004,
                5,
            )
            if w:
                rod(peak, (s * 0.346, -0.145, 1.775), 0.064, "594378", 0.009, 5)
        else:
            peak = (
                s * (0.382 if c else 0.35 if t else 0.263),
                0.089,
                2.077 if c else 2.045 if t else 1.99,
            )
            mid = V(ear).lerp(V(peak), 0.48)
            rod(ear, mid, 0.121, coat, 0.122 if c else 0.084, 6)
            rod(mid, peak, 0.122 if c else 0.084, coat, 0.021 if c else 0.003, 6)
            rod(
                (s * 0.192, 0.217, 1.764),
                V(ear).lerp(V(peak), 0.88) + V((0, 0.039, 0)),
                0.081 if c else 0.062,
                k.CORAL,
                0.003,
                5,
            )
        k.parent(group(start, "Ear " + side, ear), head)
        start = k.objects()
        hand = (s * 0.225, 0.39, 1.08)
        empty("paw_left" if s < 0 else "paw_right", hand)
        shoulder = (s * 0.097, 0.01, 1.207)
        elbow = (s * 0.214, 0.132, 1.036)
        radius = 0.068 if slim else 0.112 if c else 0.09
        ball(shoulder, (radius,) * 3, coat, 7, 4)
        rod(shoulder, elbow, radius, coat, radius * 0.7)
        ball(elbow, (radius * 0.72,) * 3, coat, 7, 4)
        rod(elbow, hand, radius * 0.7, bib, radius * 0.52)
        if d:
            ball((s * 0.265, 0.208, 1.05), (0.017, 0.038, 0.032), P, 6, 3)
        ball(hand, (0.078, 0.069, 0.064), bib)
        for x in (-0.037, 0, 0.037):
            ball((hand[0] + x, 0.432, 1.071), (0.024, 0.034, 0.04), bib, 6, 4)
        group(start, "Arm " + side, shoulder)
        sc, pedal, key = k.m.sc, k.pedal, k.key
        F = bib
        hip = V((s * 0.175, -0.243, 0.936))
        for j in range(3):
            start = set(sc.objects)
            if j == 2:
                ball((0, 0.02, 0), (0.071, 0.112, 0.052), F)
            else:
                rod(
                    (0, 0, 0),
                    (0, 0, 1),
                    0.097 if not j else 0.063,
                    coat if not j else F,
                    0.066 if not j else 0.042,
                )
            if j == 1:
                ball((0, 0, 0), (0.067, 0.067, 0.17), coat, 7, 4)
            o = group(start, ["Haunch", "Shin", "Foot"][j], (0, 0, 0))
            for f in range(1, 26):
                foot = pedal(s, f) + V((0, 0, 0.064))
                delta = foot - hip
                knee = (hip + foot) / 2 + V((0, -delta.z, delta.y)).normalized() * sqrt(
                    max(0, 0.382**2 - delta.length_squared / 4)
                )
                knee.x = s * 0.204
                o.location = [hip, knee, foot][j]
                if j < 2:
                    v = [knee - hip, foot - knee][j]
                    o.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
                    o.scale.z = v.length
                key(o, f)
