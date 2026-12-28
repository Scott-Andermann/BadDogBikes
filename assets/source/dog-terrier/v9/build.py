import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from smooth import *


COAT = '3D2E40'
COAT_LIT = '4E3A4C'
EAR_PINK = 'EF9284'
NOSE_LIGHT = '8C7187'


def terrier_eye(side, head):
    # One lens for every layer keeps the pupils seated under the lids in oblique views.
    def lens(x, z, offset):
        u = (x - .113) / .077
        v = (z - 1.62) / .052
        depth = .363 - .025 * u - .018 * u * u - .008 * v * v
        depth -= .034 * max(0, u) ** 3
        return (side * x, depth + offset, z)

    def lids(t):
        arch = (4 * t * (1 - t)) ** .8
        center = 1.612 + .018 * t
        return center - .035 * arch, center + (.027 + .009 * t) * arch

    def panel(points, faces, color):
        obj = mesh(points, faces, color)
        if sum(f.normal.y for f in obj.data.polygons) < 0:
            obj.data.flip_normals()

    for border, offset, color in [(True, 0, PLUM), (False, .002, 'FFF7E7')]:
        points, faces = [], []
        columns, rows = 15, 5
        for i in range(columns):
            t = i / (columns - 1)
            x = .114 + (t - .5) * (.156 if border else .133)
            bottom, top = lids(t)
            if border:
                bottom -= .005 * sin(pi * t)
                top += .010 * sin(pi * t)
            for j in range(rows):
                points.append(lens(x, bottom + (top - bottom) * j / (rows - 1), offset))
                if i and j:
                    n = len(points) - 1
                    faces.append((n - rows - 1, n - 1, n, n - rows))
        if border:
            # Return the rim into the skull so the outer corners sit flush in profile.
            start = len(points)
            edge = list(range(0, start, rows)) + list(range(start - rows - 1, rows - 1, -rows))
            for i, a in enumerate(edge):
                x, y, z = points[a]
                hit, _ = head((x, .15, z), (0, 1, 0))
                points.append((x, min(y - .003, hit.y - .004), z))
                b = (i + 1) % len(edge)
                faces.append((a, edge[b], start + b, start + i))
        panel(points, faces, color)

    def disc(cx, cz, radius, offset, color, rings, segments):
        points = [lens(cx, cz, offset)]
        faces = []
        for i in range(rings):
            r = radius * (i + 1) / rings
            for j in range(segments):
                angle = tau * j / segments
                x = cx + r * cos(angle)
                bottom, top = lids(.5 + (x - .114) / .133)
                z = max(bottom, min(top, cz + r * sin(angle)))
                points.append(lens(x, z, offset))
                a = 1 + i * segments + j
                b = 1 + i * segments + (j + 1) % segments
                if i:
                    faces.append((a - segments, b - segments, b, a))
                else:
                    faces.append((0, b, a))
        panel(points, faces, color)

    disc(.109, 1.624, .034, .004, '50313D', 2, 18)
    disc(.109, 1.625, .027, .006, '170E1C', 2, 18)
    disc(.120, 1.635, .0075, .008, WHITE, 1, 10)
    disc(.100, 1.616, .003, .008, WHITE, 1, 8)


def terrier_brow(side, head):
    for color, lift, thickness in [(PLUM, 0, .015), (CREAM, .018, .019)]:
        ridge = []
        for x, z, scale in [(.029, 1.639, .36), (.053, 1.639, .94), (.106, 1.657, 1),
                            (.157, 1.682, .85), (.193, 1.679, .4), (.215, 1.662, 0)]:
            point, normal = head((side * x, .15, z + lift), (0, 1, 0))
            ridge.append((*(point + normal * .012), scale * thickness))
        tube(ridge, color, 11, 7)
    point, normal = head((side * .14, .15, 1.699), (0, 1, 0))
    lock(point, (side, -.4, .09), normal, .069, .015, CREAM, .2)


def muzzle_details(side, head):
    ball((side * .032, .598, 1.554), (.012, .005, .008), '100915', 9, 5, (0, side * .35, -side * .44))
    for x, z in [(.065, 1.502), (.086, 1.505), (.078, 1.488)]:
        point, normal = head((side * x, .22, z), (0, 1, 0))
        ball(point, (.005, .005, .004), 'A27865', 6, 4)
    for x, z, length in [(.088, 1.531, .095), (.123, 1.510, .103), (.148, 1.485, .078)]:
        point, normal = head((side * x, .22, z), (0, 1, 0))
        lock(point, (side, -.5, -.26), normal, length, .024, CREAM, .15)


def contours(rows, count, color, sides=32):
    """Horizontal sections specify height, half-width, back, face and muzzle projection."""
    vertices, faces = [], []
    for z, width, back, front, reach in spline(rows, count):
        bridge = max(0, min(1, (z - 1.55) / .036))
        for j in range(sides):
            angle = tau * j / sides
            x, y = sin(angle), cos(angle)
            # Slightly flattened flanks and a narrow crest along the bridge of the nose.
            depth = (front - back) * .5
            y = (front + back) * .5 + depth * y * (1 + .19 * x * x) + reach * max(y, 0) ** (7 + 24 * bridge)
            vertices.append((x * width, y, z))
    for i in range(count):
        for j in range(sides):
            a = i * sides + j
            b = i * sides + (j + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.extend([tuple(range(sides)), tuple(range(count * sides, (count + 1) * sides))])
    return mesh(vertices, faces, color)


def face_color(p):
    x, y, z = p
    if y > .19 and abs(x) < .023 + .024 * max(0, (z - 1.69) / .11) and z > 1.54:
        return CREAM
    if y > .20 and z < 1.535 + .025 * (abs(x) / .24) ** 2 + .05 * max(0, 1 - abs(x) / .095):
        return CREAM
    return COAT


def shape_haunch(haunch):
    side = copysign(1, haunch.location.x)
    for vertex in haunch.data.vertices:
        x, y, z = vertex.co
        # Recess the joint inside the pelvis, then sweep the thigh out to the pedal line.
        t = max(0, min(1, (z + .045) / .35))
        inset = .064 * (1 - t) ** 2
        vertex.co.x = x * (.74 + .075 * sin(pi * t) - .08 * t) - side * inset
        vertex.co.y = y * (.76 + .13 * sin(pi * t)) - .014 * t
    haunch.data.update()


def riding_arm(s):
    shoulder = (s * .115, .02, 1.2)
    hand = V((s * .225, .39, 1.08))
    sleeve = tube([(s * .065, -.018, 1.235, .061), (*shoulder, .081),
                   (s * .16, .046, 1.161, .077), (s * .197, .075, 1.091, .062),
                   (s * .215, .117, 1.05, .056), (s * .222, .179, 1.046, .058),
                   (s * .226, .265, 1.066, .049), (s * .226, .341, 1.088, .043),
                   (s * .225, .385, 1.091, .054)], COAT, 22, 14, side=(1, 0, 0), flat=1.08)
    palm = ball(hand + V((0, -.008, .012)), (.073, .062, .054), CREAM, 12, 7)
    skin([sleeve, palm], lambda p: CREAM if p.y > .19 + .017 * sin(70 * p.z) else COAT,
         .008, 610, smooth=7)
    for j in range(4):
        x = hand.x + (j - 1.5) * .035
        tube([(x, .375, 1.128, .017), (x, .418, 1.122, .022),
              (x, .443, 1.087, .021), (x, .428, 1.052, .016)], CREAM, 5, 7)
    tube([(hand.x - s * .06, .36, 1.09, .02), (hand.x - s * .078, .395, 1.07, .022),
          (hand.x - s * .07, .42, 1.05, .015)], CREAM, 5, 8)
    empty('paw_left' if s < 0 else 'paw_right', hand)
    joint('Arm L' if s < 0 else 'Arm R', shoulder)


def ear_fur(s):
    for j in range(3):
        lock((s * (.22 + .012 * j), .075, 1.69 + .045 * j), (s * .9, -.5, -.1 + .25 * j), (s * .3, -.9, .1), .1, .033, COAT_LIT if j == 1 else COAT, .1)


def build(k):
    torso = contours([
        (.788, .091, -.303, -.175, 0), (.817, .159, -.344, -.105, 0),
        (.878, .191, -.369, -.061, 0), (.95, .192, -.354, -.038, 0),
        (1.01, .18, -.316, .021, 0), (1.075, .147, -.24, .086, 0),
        (1.16, .166, -.165, .166, 0), (1.22, .164, -.101, .195, 0),
        (1.29, .121, -.045, .203, 0), (1.34, .105, .008, .198, 0)
    ], 20, COAT)
    body = surface(skin([torso, neck(COAT)],
                        lambda p: CREAM if p.y > .03 and abs(p.x) < .098 * min(1, (p.z - 1.01) / .14) else COAT,
                        .011, 1080, smooth=7))
    for side in (-1, 1):
        for z, y in [(1.23, .01), (1.17, -.055), (1.02, -.17), (.985, -.20)]:
            root, normal = body((0, y, z), (side, -.45, 0))
            lock(root, (side * .12, -.85, -.6), normal, .116, .039, COAT, .095)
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

    skull_mesh = contours([
        (1.358, .091, .065, .253, .008), (1.386, .157, .011, .320, .026),
        (1.43, .209, -.021, .357, .067), (1.465, .241, -.04, .379, .147),
        (1.505, .258, -.052, .392, .16), (1.55, .254, -.061, .371, .181),
        (1.585, .245, -.063, .352, .052), (1.62, .237, -.059, .349, .012),
        (1.67, .228, -.043, .346, .008), (1.72, .20, -.012, .322, 0),
        (1.77, .149, .039, .276, 0), (1.799, .073, .10, .217, 0),
        (1.805, .022, .139, .18, 0)
    ], 28, face_color, 40)
    for vertex in skull_mesh.data.vertices:
        x, y, z = vertex.co
        if y < .11:
            fan = min(1, (.11 - y) / .13) * max(0, 1 - abs(z - 1.554) / .17)
            vertex.co.x += x * .25 * fan
            vertex.co.y -= (.017 + .011 * cos(46 * x)) * fan
    skull_mesh.data.update()
    head = surface(skull_mesh)

    contours([(1.521, .012, .52, .567, 0), (1.542, .048, .515, .598, 0),
              (1.57, .067, .487, .602, 0), (1.589, .056, .519, .593, 0),
              (1.596, .026, .534, .576, 0)], 7, PLUM, 14)
    ball((0, .581, 1.589), (.023, .009, .005), NOSE_LIGHT, 8, 5, (-.6, 0, 0))

    for s in (-1, 1):
        terrier_eye(s, head)
        terrier_brow(s, head)
        muzzle_details(s, head)

        # Whiskered cheeks: cream over the muzzle edge, coat behind it.
        for j in range(4):
            z = 1.555 - .036 * j
            got = head((0, .26, z), (s, .16, 0))
            lock(got[0], (s * .35, -1, -.12 - .16 * j), got[1], .116 + .022 * (j % 2), .041, CREAM, .17)
        for j in range(4):
            z = 1.637 - .061 * j
            got = head((0, .13, z), (s, .02, 0))
            lock(got[0], (s * .3, -1, -.25 - .12 * j), got[1], .13, .042, COAT_LIT if j % 2 else COAT)
    for x, z, drift in [(-.02, 1.729, -.37), (.013, 1.753, .26), (.03, 1.718, .59)]:
        point, normal = head((x, .15, z), (0, 1, 0))
        lock(point, (drift, -.45, .9), normal, .084, .024, CREAM, .12)
    parent = finish_head()
    for s in (-1, 1):
        # Beard
        for j in range(4):
            root = V((s * .055, .47 - .05 * j, 1.414))
            lock(root, (s * .18, -.15 + .12 * (j == 0), -1), V((s * .6, .2, -.8)), .085 + .015 * (j % 2), .032, CREAM if j % 2 else CREAM_LO, .1)
    contours([(1.373, .047, .29, .41, 0), (1.398, .107, .242, .474, 0),
              (1.429, .13, .246, .509, 0), (1.454, .119, .265, .516, 0),
              (1.463, .095, .284, .49, 0)], 8, CREAM, 18)
    ball((0, .411, 1.456), (.11, .115, .013), PLUM, 14, 6)
    ball((0, .444, 1.468), (.058, .062, .012), RED, 10, 5)
    joint('Jaw', (0, .275, 1.46), parent)
    # One ear up, one flopped.
    ear([(.15, .11, 1.69, .1), (.202, .10, 1.84, .138), (.265, .075, 2.01, .097), (.365, .045, 2.19, 0)], (.96, -.22, 0), COAT, EAR_PINK)
    ear_fur(1)
    finish_ear(parent, 1, (.15, .11, 1.69), COAT)
    ear([(-.15, .11, 1.69, .095), (-.2, .105, 1.82, .105), (-.24, .148, 1.94, .12), (-.306, .212, 1.91, .123), (-.363, .265, 1.81, .094), (-.38, .28, 1.74, 0)],
        (.93, -.1, 0), COAT, COAT_LIT)
    ear_fur(-1)
    finish_ear(parent, -1, (-.15, .11, 1.69), COAT)
    for side in (-1, 1):
        riding_arm(side)
    for haunch in legs(COAT, COAT_LIT, True):
        shape_haunch(haunch)


if __name__ == '__main__':
    single(__file__, build, changes=['Almond-shaped lids and round irises seated on a shared curved eye surface'],
           rim_tint=(.76, .66, .68), provenance='Blender refinement of the sheet-based Terrier')
