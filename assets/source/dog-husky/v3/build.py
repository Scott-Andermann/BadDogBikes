import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from heavy_dogs import *
from rider_coats import limbs


def build(k):
    torso(SLATE, WHITE, .183, .178, True)
    tube([(*TAIL, .074), (0, -.522, 1.063, .101), (0, -.608, 1.281, .129),
          (0, -.497, 1.465, .125), (0, -.315, 1.49, .083)], SLATE, 12, 10)
    tube([(0, -.522, 1.454, .095), (0, -.37, 1.499, .119),
          (0, -.262, 1.439, .077), (0, -.232, 1.335, 0)], WHITE, 10, 12)
    for s in (-1, 1):
        for j in range(4):
            lock((s * .087, -.562, 1.14 + j * .075), (0, -.6 + .35 * j, 1),
                 (s, -.3, 0), .15, .06, SLATE_LIT, .32)
    # Fringe along the outer curve, so the plume reads as fur rather than a tube.
    for j, (y, z, dy, dz, ny, nz) in enumerate([(-.6, 1.06, -.35, 1, -1, 0), (-.68, 1.2, -.05, 1, -1, .1), (-.7, 1.34, .3, 1, -1, .4),
                                                (-.61, 1.49, 1, .75, -.5, 1), (-.47, 1.57, 1, .05, 0, 1)]):
        for x in (-.055, .055):
            lock((x, y, z), (x * 3, dy, dz), (x * 9, ny, nz), .23, .085, WHITE if j > 3 else SLATE_LIT if x > 0 else SLATE, .22)
    # Sweep the plume to the left of the streaming bandana.
    for part in loose():
        for vertex in part.data.vertices:
            vertex.co.x -= .27 * min(1, max(0, (vertex.co.z - .96) / .34))
    joint('Tail', TAIL)

    skull(SLATE)
    ball((0, .179, 1.502), (.248, .158, .13), SLATE, 12, 8)
    face = snout(WHITE, .561, .115)
    nose(.571)
    for s in (-1, 1):
        ball((s * .124, .287, 1.59), (.119, .093, .135), WHITE, 16, 10, (0, s * .32, -s * .38))
        for j in range(4):
            lock((s * .192, .211, 1.593 - j * .046), (s, -.7, -.26 - j * .25),
                 (s * .55, .85, 0), .145, .055, WHITE, .15)
        smirk(face, s, .26, .503, 1.531, .048)
        eye(s)
        ball((s * .108, .399, 1.604), (.033, .016, .037), CYAN if s < 0 else 'FFAE36', 12, 7)
        ball((s * .105, .411, 1.603), (.018, .009, .025), PLUM, 10, 6)
        ball((s * .116, .418, 1.617), (.009, .005, .01), WHITE, 6, 4)
        tube([(s * .023, .383, 1.617, .013), (s * .082, .402, 1.638, .027),
              (s * .153, .375, 1.673, .024), (s * .212, .316, 1.68, .003)], PLUM, 8, 8)
        # Frost-tipped cheek tufts and a split lightning blaze.
        for j in range(3):
            lock((s * .215, .24, 1.57 - j * .043), (s, -.46, -.35 - j * .3),
                 (s * .5, .87, 0), .156 - j * .012, .045, SLATE_LIT if j == 1 else WHITE, .19)
        tube([(s*.011,.373,1.61,.019), (s*.035,.358,1.67,.025),
              (s*.085,.319,1.724,.001)], WHITE, 7, 6)
        for j in range(3):
            ball((s*(.09 + .009*j), .527 - j*.022, 1.553 + .009*(j%2)), (.009,.009,.009), SLATE, 6, 4)
    head = finish_head()
    jaw(head, .532, .106, WHITE)
    for s in (-1, 1):
        root = (s * .15, .1, 1.69)
        ear([(*root, .088), (s * .209, .084, 1.808, .103), (s * .248, .067, 1.93, .06),
             (s * .273, .048, 2.051, 0)], (1, -s * .3, 0), SLATE, LILAC)
        for j in range(2):
            lock((s*.269,.064,1.79+j*.053), (s*.58,-.5,1), (s,.4,0),
                 .116,.043,SLATE_LIT,.22)
        finish_ear(head, s, root, SLATE)
    limbs(SLATE, WHITE, .1, True, SLATE_LIT)


if __name__ == '__main__':
    single(__file__, build, changes=['Split frost blaze and tufted ears', 'Two-tone eyes and white mask', 'Swept ruff', 'Curled plume', 'Articulated rider'])
