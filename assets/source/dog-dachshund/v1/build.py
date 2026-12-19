import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from compact_dogs import *


def build(k):
    coat, tan, dark = '713B39', 'F5A758', '502839'
    torso(coat, tan, (-.327, .938, (.168, .268, .15), .08),
          (.018, 1.173, (.148, .14, .16), -.5), (-.138, 1.057, (.145, .146, .32), -.88))
    tube([(0, -.48, .95, .047), (0, -.63, .968, .034), (0, -.81, 1.04, .023),
          (0, -.924, 1.182, .014), (0, -.94, 1.302, 0)], coat, 18)
    joint('Tail', (0, -.49, .95))
    long_face(coat, tan, .694, .069)
    tube([(0, .354, 1.578, .061), (0, .474, 1.575, .047), (0, .657, 1.554, .03)], coat, 10, 10, .55)
    for s in (-1, 1):
        ball((s * .112, .341, 1.69 + .012 * s), (.06, .032, .026), tan, 12, 7, (0, -.22 * s, -.46 * s))
        tube([(s * .042, .39, 1.63, .006), (s * .11, .386, 1.665 + .012 * s, .013),
              (s * .19, .313, 1.657, 0)], PLUM, 7, 7)
    head = finish_head()
    jaw(head, .65, .076, tan)
    for s in (-1, 1):
        tube([(s * .15, .105, 1.69, .05), (s * .236, .105, 1.694, .092),
              (s * .273, .095, 1.555, .116), (s * .288, .013, 1.35, .132),
              (s * .285, -.033, 1.263, .084), (s * .28, -.043, 1.237, 0)], dark, 20, 14, .39, (s * -.24, 1, 0))
        ball((s * .305, .13, 1.591), (.01, .026, .061), 'A55C4B', 9, 6, (-.26, 0, 0))
        finish_ear(head, s, (s * .15, .105, 1.69), dark)
    existing = set(bpy.context.scene.objects)
    arms(coat, tan, radius=.078)
    legs(coat, tan, False)
    for obj in set(bpy.context.scene.objects) - existing:
        if obj.name.startswith(('Foot', 'Shin', 'Arm')):
            for c in obj.data.color_attributes['Color'].data:
                if c.color_srgb[0] > .8:
                    c.color_srgb = (*rgb(tan), 1)


if __name__ == '__main__':
    single(__file__, build, changes=['Chocolate and tan points', 'Long saddle overhang, pendant ears and whip tail'])
