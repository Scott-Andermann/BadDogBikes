import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from smooth import *


def ear_fur(s):
    for j in range(3):
        lock((s * (.22 + .012 * j), .075, 1.69 + .045 * j), (s * .9, -.5, -.1 + .25 * j), (s * .3, -.9, .1), .1, .033, COAT_LIT if j == 1 else COAT, .1)


def build(k):
    parts = [ball((0, -.225, .925), (.178, .16, .145), COAT), ball((0, -.1, 1.07), (.165, .175, .28), COAT, rot=(-.6, 0, 0)),
             ball((0, .03, 1.2), (.165, .135, .15), COAT),
             neck(COAT)]
    body = surface(skin(parts, COAT, .014, 720))
    bib = ball((0, .085, 1.16), (.098, .108, .17), CREAM, 14, 10, (-.45, 0, 0))
    for s in (-1, 1):
        # Shoulder, rump and bib fur.
        for j, (o, d) in enumerate([((0, .0, 1.22), (s, -.5, .25)), ((0, -.05, 1.13), (s, -.55, .1)), ((0, -.12, 1.05), (s, -.6, .1)), ((0, -.17, .99), (s, -.6, .3))]):
            got = body(o, d)
            lock(got[0], (s * .1, -.85, -.5), got[1], .13, .045, COAT_LIT if j % 2 else COAT, .22)
        for j in range(3):
            got = surface(bib)((0, .085, 1.24 - .055 * j), (s * .85, .5, 0))
            if got:
                lock(got[0], (s * .5, 0, -1), got[1], .09, .03, CREAM, .12)
    for j in range(5):
        got = body((0, -.02 - .05 * j, 1.22 - .07 * j), (.2 * (-1) ** j, -1, .65))
        lock(got[0], (.1 * (-1) ** j, -.55, -.8), got[1], .13, .045, COAT_LIT if j % 2 else COAT, .3)
    finish('Body')

    tube([(0, -.3, .95, .09), (0, -.42, .98, .075), (0, -.56, 1.06, .075), (0, -.65, 1.17, .07)], COAT)
    tube([(0, -.6, 1.1, .05), (0, -.67, 1.2, .078), (0, -.7, 1.33, .07), (0, -.66, 1.44, .036), (0, -.6, 1.5, 0)], CREAM, 10)
    tail = [(-.58, 1.09), (-.66, 1.19), (-.7, 1.31), (-.68, 1.41)]
    for j, (y, z) in enumerate(tail):
        for q in range(5):
            a = tau * (q + .5 * (j % 2)) / 5
            along = V((0, [-.6, -.3, .1, .45][j], 1)).normalized()
            n = V((cos(a), 0, 0)) + V((1, 0, 0)).cross(along) * sin(a)
            lock(V((0, y, z)) + n * [.07, .07, .062, .04][j], along, n, [.13, .12, .12, .1][j], [.042, .036, .034, .026][j],
                 COAT if j == 0 and q % 2 else COAT_LIT if j == 0 else CREAM if q % 2 else CREAM_LO, .25)
    joint('Tail', TAIL)

    parts = [skull(COAT), ball((0, .27, 1.5), (.17, .13, .12), COAT)]
    for s in (-1, 1):
        parts.append(ball((s * .17, .13, 1.5), (.1, .12, .13), COAT))
    coat = skin(parts, COAT, .014, 980)
    muzzle = skin([ball((0, .40, 1.515), (.118, .165, .078), CREAM, 24, 14), ball((0, .375, 1.452), (.125, .13, .07), CREAM),
                   ball((.08, .33, 1.49), (.105, .115, .085), CREAM), ball((-.08, .33, 1.49), (.105, .115, .085), CREAM),
                   tube([(0, .34, 1.6, .05), (0, .46, 1.565, .05), (0, .53, 1.545, .045)], CREAM)], CREAM, .011, 900)
    head = surface(coat, muzzle)
    face = mouth_surface(muzzle)

    # Nose, with a highlight.
    ball((0, .575, 1.556), (.06, .043, .045), PLUM, 14, 9)
    ball((0, .59, 1.588), (.03, .014, .009), LILAC, 8, 5, (-.6, 0, 0))

    for s in (-1, 1):
        smirk(face, s, .22, .49, 1.55, .066)
        eye(s)
        # Heavy brows
        tube([(s * .03, .392, 1.628, .012), (s * .085, .405, 1.65, .021), (s * .15, .372, 1.668, .019), (s * .2, .318, 1.672, .008)], PLUM, 6, 6)
        tube([(s * .03, .395, 1.643, .013), (s * .085, .402, 1.667, .022), (s * .15, .364, 1.687, .018), (s * .215, .305, 1.685, 0)], CREAM, 7, 7)

        # Whiskered cheeks: cream over the muzzle edge, coat behind it.
        for j in range(5):
            z = 1.585 - .042 * j
            got = head((0, .26, z), (s, .16, 0))
            lock(got[0], (s * .35, -1, -.12 - .16 * j), got[1], .125 + .012 * (j % 2), .034, CREAM)
        for j in range(5):
            z = 1.64 - .052 * j
            got = head((0, .13, z), (s, .02, 0))
            lock(got[0], (s * .3, -1, -.25 - .12 * j), got[1], .13, .042, COAT_LIT if j % 2 else COAT)
        # Moustache off the nose
        for j in range(2):
            got = face((0, .51 - .03 * j, 1.515 - .006 * j), (s, .5, .1))
            if got:
                lock(got[0], (s * .5, -.35, -.75), got[1], .075, .026, CREAM, .3)
    # Blaze up the forehead, low enough to sit under a cap.
    for j, (x, z) in enumerate([(0, 1.65), (0, 1.695), (0, 1.74)]):
        got = head((0, .16, 1.57), (x, .225, z - 1.57))
        lock(got[0], (x * 3, -.5, .8), got[1], .1, .036, CREAM, .06)
    parent = finish_head()
    for s in (-1, 1):
        # Beard
        for j in range(4):
            root = V((s * .055, .47 - .05 * j, 1.414))
            lock(root, (s * .18, -.15 + .12 * (j == 0), -1), V((s * .6, .2, -.8)), .085 + .015 * (j % 2), .032, CREAM if j % 2 else CREAM_LO, .1)
    jaw(parent)
    # One ear up, one flopped.
    ear([(.15, .11, 1.69, .1), (.195, .1, 1.82, .118), (.245, .075, 1.96, .078), (.29, .04, 2.1, 0)], (.93, -.35, 0), COAT, CORAL)
    ear_fur(1)
    finish_ear(parent, 1, (.15, .11, 1.69), COAT)
    ear([(-.15, .11, 1.69, .095), (-.2, .105, 1.82, .105), (-.225, .14, 1.925, .118), (-.265, .235, 1.91, .118), (-.29, .3, 1.8, .09), (-.3, .31, 1.69, 0)],
        (.93, -.1, 0), COAT, COAT_LIT)
    ear_fur(-1)
    finish_ear(parent, -1, (-.15, .11, 1.69), COAT)
    arms(COAT, COAT_LIT, True, .095)
    legs(COAT, COAT_LIT, True)


if __name__ == '__main__':
    single(__file__, build, changes=['Articulated head, ears, jaw, tail and shoulders', 'Tongue and mouth lining'])
