from smooth import *


def torso(coat, bib, rump, chest, middle, belly=False):
    parts = [neck(coat)]
    for y, z, radii, angle in (rump, chest, middle):
        parts.append(ball((0, y, z), radii, coat, rot=(angle, 0, 0)))
    skin(parts, coat, .013, 1050)
    ball((0, .073, 1.145), (.108, .12, .19), bib, 14, 9, (-.49, 0, 0))
    if belly:
        ball((0, -.045, 1.005), (.123, .115, .212), bib, 14, 9, (-.76, 0, 0))
    finish('Body')


def nose(y, z, width):
    ball((0, y, z), (width, .038, .039), PLUM, 14, 8)
    ball((0, y + .018, z + .029), (width * .47, .012, .008), LILAC, 8, 5, (-.6, 0, 0))


def wrinkles(head, shade):
    hit = surface(head)
    for j in range(2):
        points = []
        for i in range(-4, 5):
            x = i * (.032 - j * .007)
            z = 1.704 + j * .033 + .013 * sin(abs(i)) - .005 * abs(i)
            p, n = hit((x, 0, z), (0, 1, 0))
            points.append((*(p + .002 * n), .009 * (1 - abs(i / 4) ** 3)))
        tube(points, shade, 10, 6)


def long_face(coat, bib, end, width):
    skin([skull(coat), ball((0, .27, 1.51), (.16, .13, .115), coat)], coat, .013, 1350)
    parts = [tube([(0, .26, 1.513, .135), (0, .38, 1.514, .108),
                   (0, end - .055, 1.512, width), (0, end, 1.526, width * .56)], bib, 14, 16, .72)]
    for s in (-1, 1):
        parts.append(ball((s * .093, .303, 1.495), (.099, .129, .084), bib))
    face = mouth_surface(skin(parts, bib, .01, 1250))
    nose(end, 1.544, .057)
    for s in (-1, 1):
        smirk(face, s, .24, end - .06, 1.555, .069)
        eye(s)
