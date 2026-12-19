"""Rear-wheel effects, frozen mid-flight for the Garage."""
from math import sin, cos, pi

BANDS = ('AC8AFF', '54DDF0', '75E6BF', 'F2CB68', 'FF786A', 'F477DC')


def build(k, style):
    violet, cyan, mint, gold, coral, pink = BANDS
    cream = 'FFF6DA'

    def star(p, size, color):
        k.ball(p, (size*.5, size*.5, size*1.5), color, 4, 2)
        k.ball(p, (size, size, size*.29), cream, 4, 2)

    for i in range(16):
        u = i / 16
        s = 1 - u
        y = -2*u
        z = .25*sin(i*2.4)
        p = (.15*cos(i*7), y, z)

        def beam(color, width, height=lambda j: 0):
            k.rod((0, y, height(i)), (0, y-.125, height(i+1)), width*s, color, width*(s-.0625))

        if style == 'cyan-streak':
            beam(cyan, .113)
            beam('A6FAFF', .064, lambda j: .25)
        elif style == 'rainbow-wake':
            for n, color in enumerate(BANDS):
                beam(color, .078, lambda j: (n-2.5)*.128*(1-j/16)+.1*sin(j*.4))
        elif style == 'spark-trail':
            h = abs(sin(u*7))*.65*s
            k.rod((p[0], y, h), (p[0], y-.25, h+z*.48), .06, gold if i%3 else cream, 0, 5)
        elif style == 'bubble-trail' and i%3==0:
            r = .17+.05*sin(i)
            h = u*.85+z
            k.ring((0,y,h), r, .034, cyan, True, 12)
            k.ball((0,y-.4*r,h+.46*r), (.04,)*3, cream)
        elif style == 'comet-tail':
            beam(gold, .21)
            if not i:
                k.ball((0,0,0), (.28,)*3, cream)
            star((0,y,z*1.65), .07, gold)
        elif style == 'laser-ribbon':
            beam('FF345D', .105, lambda j: (j%5)*.115)
        elif style == 'mist-trail':
            k.ball(p, (.28*s+.09,)*3, 'A7D6FF' if i%2 else 'D3E9FF', 8, 5)
        elif style == 'thunder-trail':
            beam(gold, .115, lambda j: .22*sin(j*2.3))
            if i%4==0:
                k.rod((0,y,.22*sin(i*2.3)), (0,y-.38,.45), .055, cream, 0)
        elif style == 'glitter-wake' and i%2==0:
            star(p, .16*s+.06, pink if i%3 else gold)
        elif style == 'aurora-trail':
            for n, color in enumerate((mint,cyan,'72B8FF',violet)):
                beam(color, .135, lambda j: (n*.2+.18*sin(j*.57))*(1-j/16))
        elif style == 'fire-trail':
            color = ('FFA45E',coral,'C24757','59204B')[i//4]
            beam(color,.18)
            k.rod((0,y,0), (0,y-.32,(.65+z)*s), .16*s, color, 0)
            k.rod((.12,y,0), (.12,y-.25,(.38+z)*s), .09*s, gold, 0)
        elif style == 'supernova-trail':
            if i%5==0:
                ring = k.ring((0,0,0), .22+.3*u, .048, coral, n=12)
                ring.rotation_euler.x = pi/2
                ring.location.y = y
            k.ball(p, (.06,.15,.08), gold if i%2 else pink, 4, 2)
