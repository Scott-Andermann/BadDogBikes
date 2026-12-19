import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from compact_dogs import *


def build(k):
    red = 'CE5028'
    torso(red, CREAM, (-.23, .933, (.182, .18, .155), 0),
          (.018, 1.17, (.179, .15, .166), -.4), (-.116, 1.063, (.17, .176, .266), -.64), True)
    tube([(0, -.3, .95, .072), (0, -.478, 1.028, .095), (0, -.555, 1.19, .106),
          (0, -.451, 1.32, .108), (0, -.302, 1.298, .097), (0, -.292, 1.18, .078),
          (0, -.386, 1.155, .055), (0, -.413, 1.207, 0)], lambda p: CREAM if p.y > -.407 and p.z > 1.105 else red, 32, 14)
    joint('Tail', TAIL)
    long_face(red, CREAM, .532, .071)
    for s in (-1, 1):
        ball((s * .16, .231, 1.494), (.105, .121, .088), CREAM, 14, 9, (0, -.23 * s, 0))
        for j in range(3):
            lock((s * .233, .219, 1.531 - j * .035), (s * .48, -1, -.1 - j * .24),
                 (s, .42, 0), .091, .036, CREAM)
        ball((s * .117, .358, 1.652), (.081, .057, .043), red, 14, 8, (0, -.27 * s, -.35 * s))
        tube([(s * .036, .397, 1.609, .005), (s * .114, .406, 1.622, .009),
              (s * .197, .331, 1.654, 0)], PLUM, 8, 7)
        ball((s * .112, .34, 1.69), (.048, .029, .021), CREAM, 12, 7, (0, -.28 * s, -.45 * s))
    head = finish_head()
    jaw(head, .48, .088)
    for s in (-1, 1):
        ear([(s * .155, .1, 1.685, .087), (s * .208, .083, 1.771, .092),
             (s * .25, .079, 1.859, .053), (s * .277, .077, 1.957, 0)], (.94, -.34 * s, 0), red, '772F38')
        for layer in loose():
            for v in layer.data.vertices:
                if v.co.z > 1.86:
                    t = min(1, (v.co.z - 1.86) / .097)
                    v.co.y += (.077 - v.co.y) * t
        finish_ear(head, s, (s * .155, .1, 1.685), red)
    arms(red, CREAM)
    legs(red, CREAM, False)


if __name__ == '__main__':
    single(__file__, build, changes=['Red coat and cream cheeks', 'Sharp ears, sly eyes and curled brush'])
