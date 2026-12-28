import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from smooth import *


COAT = '3D2E40'
COAT_LIT = '4E3A4C'
EAR_PINK = 'EF9284'
NOSE_LIGHT = '8C7187'


def mouth_seam(face):
    points = []
    for i in range(9):
        x = -.095 + .19 * i / 8
        hit, normal = face((x, .35, 1.479), (0, 1, 0))
        point = hit + normal * .003
        points.append((*point, .0035 if 0 < i < 8 else 0))
    tube(points, '89706B', 12, 6)


def terrier_eye(s):
    ball((s * .115, .343, 1.612), (.075, .044, .067), PLUM, 12, 8, (0, 0, -s * .35))
    ball((s * .117, .355, 1.608), (.059, .036, .046), WHITE, 14, 8, (0, 0, -s * .35))
    ball((s * .112, .38, 1.609), (.035, .019, .037), PLUM, 10, 7, (0, 0, -s * .3))
    ball((s * .122, .397, 1.623), (.009, .005, .009), WHITE, 6, 4)


def shape_haunch(haunch):
    # The upper thigh meets the rump at full width. The outside narrows toward the knee.
    side = copysign(1, haunch.location.x)
    for vertex in haunch.data.vertices:
        x, y, z = vertex.co
        taper = min(1, max(0, (z + .015) / .32))
        blend = min(1, max(0, (.19 - z) / .20))
        vertex.co.x = x * (.90 - .25 * taper) - side * .023 * blend
        vertex.co.y = y * (.87 - .12 * taper) - .012 * taper
    haunch.data.update()


def ear_fur(s):
    for j in range(3):
        lock((s * (.22 + .012 * j), .075, 1.69 + .045 * j), (s * .9, -.5, -.1 + .25 * j), (s * .3, -.9, .1), .1, .033, COAT_LIT if j == 1 else COAT, .1)


def build(k):
    parts = [ball((0, -.225, .925), (.161, .153, .136), COAT), ball((0, -.1, 1.07), (.165, .175, .28), COAT, rot=(-.6, 0, 0)),
             ball((0, .03, 1.2), (.165, .135, .15), COAT),
             neck(COAT)]
    body = surface(skin(parts, COAT, .014, 720))
    bib = ball((0, .085, 1.16), (.114, .119, .187), CREAM, 14, 10, (-.45, 0, 0))
    for s in (-1, 1):
        # Shoulder, rump and bib fur.
        for j, (o, d) in enumerate([((0, .0, 1.22), (s, -.5, .25)), ((0, -.05, 1.13), (s, -.55, .1)), ((0, -.12, 1.05), (s, -.6, .1)), ((0, -.17, .99), (s, -.6, .3))]):
            got = body(o, d)
            lock(got[0], (s * .1, -.85, -.5), got[1], .13, .045, COAT_LIT if j % 2 else COAT, .22)
        for j in range(3):
            got = surface(bib)((0, .085, 1.24 - .055 * j), (s * .85, .5, 0))
            if got:
                lock(got[0], (s * .5, 0, -1), got[1], .09, .03, CREAM, .12)
    for j in range(3):
        got = body((0, -.02 - .05 * j, 1.22 - .07 * j), (.2 * (-1) ** j, -1, .65))
        lock(got[0], (.1 * (-1) ** j, -.55, -.8), got[1], .13, .045, COAT_LIT if j % 2 else COAT, .3)
    finish('Body')

    tail = [(0, -.285, .95, .057), (0, -.397, .974, .048), (0, -.513, 1.027, .054),
            (0, -.61, 1.102, .063), (0, -.674, 1.205, .073), (0, -.697, 1.318, .067),
            (0, -.668, 1.42, .035), (0, -.607, 1.498, 0)]
    tube(tail[:5], COAT)
    tube([(0, -.631, 1.14, .046), *tail[4:]], CREAM, 10)
    for i in range(1, len(tail) - 1):
        _, y, z, radius = tail[i]
        along = (V(tail[i + 1][:3]) - V(tail[i - 1][:3])).normalized()
        around = V((1, 0, 0)).cross(along)
        for j in range(5):
            angle = tau * (j + .5 * (i % 2)) / 5
            outward = V((cos(angle), 0, 0)) + around * sin(angle)
            root = V((0, y, z)) + outward * (radius * .94)
            color = (COAT, COAT_LIT)[j % 2] if i < 4 else (CREAM, CREAM_LO)[j % 2]
            lock(root, along, outward, .080 + radius * .60, radius * .48, color, .18)
    joint('Tail', TAIL)

    parts = [skull(COAT), ball((0, .27, 1.5), (.183, .145, .127), COAT)]
    for s in (-1, 1):
        parts.append(ball((s * .17, .13, 1.5), (.112, .127, .135), COAT))
    coat = skin(parts, COAT, .014, 980)
    muzzle = skin([ball((0, .40, 1.515), (.142, .153, .088), CREAM, 24, 14), ball((0, .375, 1.452), (.145, .125, .073), CREAM),
                   ball((.08, .33, 1.49), (.126, .123, .093), CREAM), ball((-.08, .33, 1.49), (.126, .123, .093), CREAM),
                   tube([(0, .34, 1.6, .05), (0, .46, 1.565, .05), (0, .53, 1.545, .045)], CREAM)], CREAM, .011, 900)
    head = surface(coat, muzzle)
    face = mouth_surface(muzzle)

    # Nose, with a highlight.
    ball((0, .575, 1.556), (.069, .043, .046), PLUM, 14, 9)
    ball((0, .59, 1.588), (.03, .014, .009), NOSE_LIGHT, 8, 5, (-.6, 0, 0))

    mouth_seam(face)
    for s in (-1, 1):
        terrier_eye(s)
        tube([(s * .054, .365, 1.662, .009), (s * .104, .374, 1.677, .018),
              (s * .159, .349, 1.677, .017), (s * .205, .300, 1.658, 0)], CREAM, 7, 7)

        # Whiskered cheeks: cream over the muzzle edge, coat behind it.
        for j in range(4):
            z = 1.585 - .048 * j
            got = head((0, .26, z), (s, .16, 0))
            lock(got[0], (s * .35, -1, -.12 - .16 * j), got[1], .115 + .022 * (j % 2), .042, CREAM)
        for j in range(4):
            z = 1.65 - .065 * j
            got = head((0, .13, z), (s, .02, 0))
            lock(got[0], (s * .3, -1, -.25 - .12 * j), got[1], .13, .042, COAT_LIT if j % 2 else COAT)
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
    ear([(.15, .11, 1.69, .1), (.202, .10, 1.84, .138), (.265, .075, 2.01, .097), (.365, .045, 2.19, 0)], (.96, -.22, 0), COAT, EAR_PINK)
    ear_fur(1)
    finish_ear(parent, 1, (.15, .11, 1.69), COAT)
    ear([(-.15, .11, 1.69, .095), (-.2, .105, 1.82, .105), (-.24, .148, 1.94, .12), (-.306, .212, 1.91, .123), (-.363, .265, 1.81, .094), (-.38, .28, 1.74, 0)],
        (.93, -.1, 0), COAT, COAT_LIT)
    ear_fur(-1)
    finish_ear(parent, -1, (-.15, .11, 1.69), COAT)
    arms(COAT, COAT_LIT, True, .095)
    for haunch in legs(COAT, COAT_LIT, True):
        shape_haunch(haunch)


if __name__ == '__main__':
    single(__file__, build, changes=['Relaxed eyes and a closed, neutral mouth',
                                     'Tapered haunches and a narrower rump',
                                     'Slim tail root and fur along the full tail'],
           rim_tint=(.76, .66, .68), provenance='Blender refinement of the sheet-based Terrier')
