import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from compact_dogs import *


def build(k):
    coat, white, shade = 'D79456', 'FFF0D9', '975239'
    torso(coat, white, (-.23, .936, (.209, .18, .159), 0),
          (.007, 1.146, (.276, .176, .169), -.23), (-.12, 1.05, (.22, .18, .26), -.6))
    tube([(0, -.318, .956, .063), (0, -.432, .977, .052), (0, -.477, 1.035, .035),
          (0, -.463, 1.065, 0)], coat)
    joint('Tail', TAIL)
    parts = [skull(coat)]
    for s in (-1, 1):
        parts.append(ball((s * .158, .201, 1.491), (.143, .16, .155), coat))
    head = skin(parts, coat, .012, 1600)
    wrinkles(head, shade)
    tube([(0, .372, 1.539, .057), (0, .382, 1.624, .037), (0, .344, 1.703, .028),
          (0, .281, 1.765, 0)], white, 10, 9, .51, (1, 0, 0))
    for s in (-1, 1):
        eye(s)
        ball((s * .11, .352, 1.662), (.111, .058, .044), coat, 16, 9, (0, -.38 * s, -.34 * s))
        tube([(s * .018, .397, 1.602, .012), (s * .089, .409, 1.631, .019),
              (s * .156, .37, 1.665, .017), (s * .221, .295, 1.677, 0)], PLUM, 9, 8)
        ball((s * .124, .349, 1.463), (.123, .109, .114), white, 18, 12, (0, .57 * s, 0))
        tube([(s * .062, .433, 1.536, .009), (s * .161, .426, 1.502, .014),
              (s * .217, .397, 1.407, 0)], 'E5BB94', 9, 7)
        for x, y, z in ((.125, .457, 1.474), (.151, .455, 1.45), (.157, .448, 1.479)):
            ball((s * x, y, z), (.007, .005, .007), shade, 7, 4)
    nose(.435, 1.537, .08)
    parent = finish_head()
    ball((0, .368, 1.396), (.175, .132, .073), white, 16, 9)
    ball((0, .42, 1.443), (.132, .075, .031), PLUM, 16, 8)
    for s in (-1, 1):
        tube([(s * .082, .478, 1.431, .021), (s * .083, .48, 1.466, .016),
              (s * .079, .477, 1.5, 0)], WHITE, 6, 9)
    jaw(parent, .459, .14, white)
    for s in (-1, 1):
        ear([(s * .153, .1, 1.69, .063), (s * .233, .077, 1.767, .086),
             (s * .314, .073, 1.739, .059), (s * .299, .109, 1.654, 0)],
            (.65, -.74 * s, 0), shade, CORAL, 9)
        finish_ear(parent, s, (s * .153, .1, 1.69), coat)
    for s in (-1, 1):
        shoulder = (s * .115, .02, 1.2)
        skin([ball(shoulder, (.143, .133, .126), coat),
              tube([(*shoulder, .127), (s * .208, .047, 1.123, .128),
                    (*elbow(s), .105), (s * .236, .193, 1.037, .083)], coat)], coat, .012, 440)
        ball((s * .235, .235, 1.051), (.086, .133, .082), white, 14, 9, (.16, 0, 0))
        arm(s, coat, white, False)
        joint('Arm L' if s < 0 else 'Arm R', shoulder)
    legs(coat, white, False)


if __name__ == '__main__':
    single(__file__, build, changes=['Broad shoulders and folded rose ears', 'Heavy jowls and two-tooth underbite'])
