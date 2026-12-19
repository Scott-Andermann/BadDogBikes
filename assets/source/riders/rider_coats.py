import smooth as s


def limbs(coat, light, radius, shaggy=False, lit=None):
    """Arms and legs with `light` paws; `lit` colors the fur tufts."""
    lit = lit or light
    previous = s.CREAM
    try:
        s.CREAM = light
        s.arms(coat, lit, shaggy, radius)
        s.legs(coat, lit, shaggy)
    finally:
        s.CREAM = previous


def snout(color, end, width, cheek, dip):
    muzzle = s.skin(
        [
            s.ball((0, 0.38, 1.516), (width, end - 0.38, 0.076), color),
            s.ball((0, 0.375, 1.47), (width, end - 0.41, 0.062), color),
            *[s.ball((side * 0.079, 0.32, 1.498), (cheek, 0.116, 0.09), color) for side in (-1, 1)],
            s.tube([(0, 0.33, 1.599, 0.05), (0, 0.45, 1.563, 0.05), (0, end - 0.025, 1.539, 0.04)], color),
        ],
        color,
        0.01,
        960,
    )
    face = s.mouth_surface(muzzle)
    for side in (-1, 1):
        s.smirk(face, side, 0.235, end - 0.045, 1.55, dip)
    s.ball((0, end, 1.553), (width * 0.59, 0.043, 0.046), s.PLUM, 14, 9)
    s.ball((0, end + 0.019, 1.585), (0.026, 0.014, 0.009), s.LILAC, 8, 5, (-0.6, 0, 0))
