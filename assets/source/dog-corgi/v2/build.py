import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from heavy_dogs import *


def build(k):
    coat, lit = 'EB8037', 'FFA454'
    torso(coat, CREAM, .217, .223)
    ball((0, -.435, 1.045), (.088, .092, .094), coat)
    ball((0, -.465, 1.078), (.072, .072, .068), CREAM)
    joint('Tail', TAIL)

    skin([skull(coat), ball((0, .177, 1.51), (.267, .19, .15), coat)], coat, .012, 1350)
    blaze(CREAM, .046)
    face = snout(CREAM, .497, .151)
    nose(.505)
    for s in (-1, 1):
        ball((s * .181, .22, 1.488), (.092, .119, .089), CREAM)
        smirk(face, s, .266, .467, 1.569, .089)
        eye(s)
        tube([(s * .053, .364, 1.68, .006), (s * .107, .343, 1.705, .021),
              (s * .17, .302, 1.686, .009)], CREAM, 7, 8)
    head = finish_head()
    jaw(head, .487, .128)
    for s in (-1, 1):
        root = (s * .156, .1, 1.69)
        ear([(*root, .078), (s * .249, .084, 1.799, .135), (s * .323, .077, 1.942, .128),
             (s * .347, .081, 2.017, .085), (s * .355, .082, 2.047, .046),
             (s * .357, .082, 2.054, 0)],
            (1, -s * .32, 0), coat, CORAL, 12)
        finish_ear(head, s, root, coat)
    arms(coat, lit, radius=.1)
    legs(coat, lit, False)


if __name__ == '__main__':
    single(__file__, build, changes=['Rounded coral ears', 'Cream blaze and grin', 'Barrel body and nub tail', 'Articulated rider'])
