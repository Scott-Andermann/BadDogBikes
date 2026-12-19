import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from compact_dogs import *


def build(k):
    fawn, mask, black = 'EDBE80', '493340', '302438'
    torso(fawn, PEACH, (-.22, .94, (.185, .17, .157), 0),
          (.013, 1.167, (.159, .147, .155), -.4), (-.1, 1.04, (.202, .2, .239), -.62))
    curl = [(0, -.3, .965, .045), (0, -.428, 1.004, .049)]
    for i in range(36):
        a = i * pi / 10
        r = .145 - .00365 * i
        curl.append((0, -.434 - r * sin(a), 1.158 - r * cos(a), .042 - .00075 * i))
    tube(curl, fawn, 52, 10)
    joint('Tail', TAIL)
    head = skin([skull(fawn), ball((0, .219, 1.505), (.238, .163, .15), fawn)], fawn, .012, 1440)
    wrinkles(head, 'BC814F')
    ball((0, .312, 1.503), (.182, .097, .119), mask)
    for s in (-1, 1):
        rot = (0, 0, -.39 * s)
        ball((s * .119, .306, 1.591), (.111, .076, .111), mask, 16, 10, rot)
        ball((s * .122, .348, 1.606), (.089, .068, .084), black, 16, 10, rot)
        ball((s * .121, .359, 1.606), (.081, .065, .074), WHITE, 16, 10, rot)
        ball((s * .112, .39, 1.614), (.061, .044, .063), PLUM, 14, 9, rot)
        ball((s * .125, .429, 1.636), (.017, .008, .017), WHITE, 8, 5)
        ball((s * .098, .431, 1.6), (.007, .005, .007), LILAC, 7, 4)
        tube([(s * .024, .37, 1.707, .005), (s * .075, .36, 1.693, .016),
              (s * .17, .314, 1.664, .006)], black, 8, 7)
        ball((s * .054, .387, 1.485), (.079, .057, .059), black, 14, 8, (0, .31 * s, 0))
    nose(.435, 1.529, .053)
    parent = finish_head()
    jaw(parent, .432, .109, mask)
    for s in (-1, 1):
        tube([(s * .15, .1, 1.69, .053), (s * .225, .113, 1.726, .079),
              (s * .269, .159, 1.672, .077), (s * .262, .205, 1.568, .009)], black, 12, 12, .46, (-.4 * s, 1, 0))
        finish_ear(parent, s, (s * .15, .1, 1.69), black)
    arms(fawn, PEACH, radius=.085)
    legs(fawn, PEACH, False)


if __name__ == '__main__':
    single(__file__, build, changes=['Dark mask, button ears and worried eyes', 'Double spiral tail'])
