import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
from smooth import *


def build(k):
    coat, lit = SLATE, SLATE_LIT
    parts = [ball((0, -.225, .925), (.165, .15, .135), coat), ball((0, -.13, 1.03), (.125, .13, .2), coat, rot=(-.7, 0, 0)),
             ball((0, .015, 1.17), (.152, .15, .175), coat, rot=(-.4, 0, 0)),
             neck(coat)]
    skin(parts, coat, .014, 1100)
    ball((0, .075, 1.15), (.09, .115, .18), CREAM, 14, 10, (-.45, 0, 0))
    finish('Body')

    tube([(0, -.3, .95, .075), (0, -.42, .93, .046), (0, -.58, .885, .036), (0, -.72, .885, .031), (0, -.82, .95, .027)], coat)
    tube([(0, -.77, .907, .03), (0, -.83, .96, .034), (0, -.855, 1.03, .026), (0, -.84, 1.09, 0)], CREAM, 7, 8)
    joint('Tail', TAIL)

    parts = [skull(coat), ball((0, .28, 1.51), (.15, .14, .11), coat)]
    for s in (-1, 1):
        parts.append(ball((s * .14, .16, 1.51), (.09, .12, .11), coat))
    skin(parts, coat, .014, 1400)
    muzzle = skin([ball((0, .42, 1.515), (.1, .21, .068), CREAM, 24, 14), ball((0, .39, 1.468), (.095, .17, .05), CREAM),
                   ball((.065, .33, 1.5), (.1, .12, .075), CREAM), ball((-.065, .33, 1.5), (.1, .12, .075), CREAM),
                   tube([(0, .33, 1.6, .045), (0, .47, 1.562, .045), (0, .6, 1.532, .042)], CREAM)], CREAM, .011, 1300)
    # Slim blaze, flat on the skull
    tube([(0, .385, 1.62, .03), (0, .358, 1.69, .03), (0, .307, 1.753, .023), (0, .24, 1.792, 0)], CREAM, 9, 8, flat=.6, side=(1, 0, 0))
    ball((0, .645, 1.54), (.052, .04, .04), PLUM, 14, 9)
    ball((0, .66, 1.568), (.026, .013, .008), LILAC, 8, 5, (-.6, 0, 0))
    face = mouth_surface(muzzle)
    for s in (-1, 1):
        smirk(face, s, .24, .56, 1.54, .048)
        eye(s)
        # Half-lowered lid: cool, not cross
        ball((s * .117, .356, 1.643), (.074, .055, .041), coat, 14, 8, (.12, s * .1, -s * .35))
        tube([(s * .05, .4, 1.688, .01), (s * .105, .393, 1.702, .016), (s * .17, .343, 1.7, .012), (s * .205, .3, 1.688, 0)], CREAM, 6, 6)
    parent = finish_head()
    jaw(parent, .59, .089)
    for s in (-1, 1):
        # Swept-back ears, blue with a coral lining
        ear([(s * .155, .1, 1.69, .07), (s * .195, .03, 1.79, .082), (s * .235, -.09, 1.855, .062), (s * .265, -.235, 1.87, 0)], (s * .75, .3, -.45) if s > 0 else (.75, -.3, .45), BLUE, CORAL)
        finish_ear(parent, s, (s * .155, .1, 1.69), coat)
    arms(coat, lit, False, .083)
    legs(coat, lit, False)


if __name__ == '__main__':
    single(__file__, build, changes=['Articulated head, ears, jaw, tail and shoulders', 'Tongue and mouth lining'])
