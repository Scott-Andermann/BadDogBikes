from smooth import *


def torso(coat, bib, width, rump, shaggy=False):
    parts = [neck(coat), ball((0, -.22, .956), (rump, rump, .176), coat),
             ball((0, -.09, 1.062), (width, width, .292), coat, rot=(-.68, 0, 0)),
             ball((0, .01, 1.172), (width, .17, .15), coat)]
    body = surface(skin(parts, coat, .014, 960))
    ball((0, .064, 1.091), (width * .76, .154, .23), bib, 16, 10, (-.59, 0, 0))
    if shaggy:
        for side in (-1, 1):
            for j in range(5):
                p, n = body((0, .025 - j * .025, 1.26 - j * .035), (side, -.3, .15))
                lock(p, (side * .6, -.8, -.65), n, .16, .068, bib, .4)
    finish('Body')


def snout(color, end, width):
    parts = [ball((0, end - .13, 1.516), (width, .14, .079), color),
             tube([(0, .33, 1.6, .05), (0, end - .08, 1.56, .06), (0, end, 1.54, .04)], color)]
    for side in (-1, 1):
        parts.append(ball((side * .106, .31, 1.49), (.116, .123, .092), color))
    return mouth_surface(skin(parts, color, .011, 1060))


def nose(y, size=1):
    ball((0, y, 1.558), (.061 * size, .044, .045 * size), PLUM, 14, 9)
    ball((0, y + .018, 1.558 + .033 * size), (.028 * size, .014, .009), LILAC, 8, 5, (-.6, 0, 0))


def blaze(color, width):
    tube([(0, .38, 1.568, width), (0, .371, 1.644, width * .74),
          (0, .32, 1.732, width), (0, .238, 1.789, width * .38)],
         color, 12, 10, flat=.35, side=(1, 0, 0))
