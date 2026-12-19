import sys
from pathlib import Path
from math import cos, sin, tau

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'riders'))
import kit
from bikes_a import bike, panel


def build(k):
    bike('furnace', 'FFA45E', 'FF4823')
    for y, name in [(-.59, 'rear wheel'), (.59, 'front wheel')]:
        start = k.objects()
        for i in range(4):
            def point(r, angle):
                a = i*tau/4 + angle
                return y+r*cos(a), .34+r*sin(a)
            panel([point(.032,-.5), point(.19,-.12), point(.204,.5), point(.11,.22), point(.056,.75)], .022, 'C22B44')
            panel([point(.048,0), point(.198,.02), point(.204,.34)], .024, 'FFAB38')
        k.parent(k.group(start, name+' vanes', (0,y,.34)), k.b.data.objects[name])
    panel([(-.18,.681), (.41,.841), (.33,.68), (.08,.47)], .045, '752039')
    for side in (-1, 1):
        panel([(-.16,.68),(.12,.716),(.04,.65),(.36,.762),(.07,.51)], .004, 'FF4823', side*.047)
        panel([(-.06,.648),(.14,.632),(.075,.6),(.21,.652),(.07,.533)], .004, 'FFCC59', side*.052)


if __name__ == '__main__':
    kit.single(__file__, build, changes=['Swept turbine wheels', 'Layered flame fairing', 'Finned seat tube'])
