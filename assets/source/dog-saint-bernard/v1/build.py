import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from heavy_dogs import *
from rider_coats import limbs


def build(k):
    rust, dark = 'B74B2D', '442438'
    torso(WHITE, WHITE, .265, .24, True)
    ball((0, -.193, 1.063), (.265, .228, .258), rust, 18, 12, (-.79, 0, 0))
    finish('Saddle patch')
    tube([(*TAIL, .095), (0, -.48, 1.002, .098), (0, -.693, .948, .117),
          (0, -.856, .87, .086)], rust, 12, 12)
    tube([(0, -.767, .916, .08), (0, -.89, .858, .095), (0, -1.012, .878, .067),
          (0, -1.09, .952, 0)], WHITE, 9)
    for s in (-1, 1):
        for j in range(5):
            lock((s * .055, -.532 - j * .078, .928 - j * .029), (0, -1, -.55), (s, 0, -.6),
                 .16, .057, rust if j < 3 else WHITE)
    joint('Tail', TAIL)

    skin([skull(rust), ball((0, .185, 1.493), (.29, .194, .17), WHITE)],
         lambda p: WHITE if p.z < 1.48 else rust, .013, 1140)
    blaze(WHITE, .079)
    ball((0, .416, 1.508), (.17, .144, .094), WHITE)
    nose(.552, 1.46)
    for s in (-1, 1):
        ball((s * .144, .283, 1.59), (.121, .099, .124), dark, 14, 9, (0, 0, -s * .4))
        eye(s)
        ball((s * .116, .353, 1.661), (.077, .052, .039), dark, 14, 8, (.1, s * .18, -s * .35))
        tube([(s * .054, .387, 1.677, .009), (s * .106, .374, 1.685, .019),
              (s * .18, .325, 1.654, .005)], PEACH, 6, 7)
        tube([(s * .116, .352, 1.498, .09), (s * .105, .447, 1.471, .105),
              (s * .098, .517, 1.453, .084), (s * .084, .553, 1.474, .038),
              (s * .08, .56, 1.478, 0)], WHITE, 10, 14, flat=1.19, side=(1, 0, 0))
    head = finish_head()
    jaw(head, .526, .147, WHITE)
    for s in (-1, 1):
        root = (s * .163, .104, 1.696)
        tube([(*root, .068), (s * .26, .106, 1.711, .105), (s * .322, .119, 1.601, .122),
              (s * .342, .151, 1.436, .136), (s * .334, .178, 1.347, .089),
              (s * .32, .19, 1.313, 0)], dark, 16, 12, flat=.49, side=(-s * .22, 1, 0))
        finish_ear(head, s, root, dark)
    limbs(WHITE, WHITE, .128, True)


if __name__ == '__main__':
    single(__file__, build, changes=['Rust saddle and dark mask', 'Hanging jowls and ears', 'Feathered tail', 'Articulated rider'])
