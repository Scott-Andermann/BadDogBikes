"""Trophy bikes. Profiles are drawn in the YZ plane."""
from math import sin, cos, tau
import bpy
from mathutils import Matrix
from kit import (PLUM as P, AUBERGINE as D, CREAM as W, GOLD as G, CYAN as C,
                 CORAL as R, SEAT as seat, BAR as bar, CRANK as cr, objects,
                 empty, finish, group, rod, ball, ring, key, pedal)

chrome = 'BFCFEB'
navy = '304978'
sides = (-1, 1)


def panel(points, color, x=0, width=.08):
    n = len(points)
    if sum(y*b-z*a for (y,z),(a,b) in zip(points, points[1:]+points[:1])) < 0:
        points = points[::-1]
    verts = [(x+s*width/2,y,z) for s in sides for y,z in points]
    faces = [tuple(reversed(range(n))), tuple(range(n,2*n))]
    for i in range(n):
        j = (i+1)%n
        faces.append((i,j,j+n,i+n))
    mesh = bpy.data.meshes.new('Profile')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('Profile', mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    finish(color)


def wheel(y, name, style, paint):
    p = (0,y,.34)
    empty('wheel_'+name,p)
    start = objects()
    ring(p,.285,.055,D,True,24,8)
    for s in sides:
        ring((s*.042,y,.34),.246,.016,paint,True,24,4)
    if style == 'moon':
        ring(p,.225,.032,'503690',True,24,6)
        ring(p,.194,.012,C,True,24,4)
    elif style == 'city':
        rod((-.028,y,.34),(.028,y,.34),.255,navy,n=24)
        for i in range(24):
            a = tau*i/24
            h = [.06,.105,.045,.14,.08,.045,.1][i%7]
            def tower(r,t):
                return y+r*cos(a)-t*sin(a), .34+r*sin(a)+t*cos(a)
            panel([tower(r,t) for r,t in [(.245,-.021),(.245,.021),(.245-h,.021),(.245-h,-.021)]],
                  C if i%3 else paint,width=.065)
            if i%2:
                panel([tower(r,t) for r,t in [(.22,-.009),(.22,.009),(.202,.009),(.202,-.009)]],navy,width=.069)
    else:
        for i in range(6):
            a = tau*i/6
            rod(p,(0,y+.25*cos(a),.34+.25*sin(a)),.033,chrome if style=='king' else navy,.016,5)
    for i in range(3):
        a = .24*i+.5
        rod((-.054,y+.29*cos(a),.34+.29*sin(a)),(.054,y+.29*cos(a),.34+.29*sin(a)),
            .017,W if i==0 else paint,n=5)
    if style!='moon':
        rod((-.104,y,.34),(.104,y,.34),.049,paint)
    group(start,name+' wheel',p)


def saddle(y,paint):
    ball((0,y,.743),(.115,.16,.035),P)
    ball((0,y,.765),(.11,.155,.025),paint,8,4)


def drive(paint):
    rod((-.14,-.06,.35),(.14,-.06,.35),.034,D)
    rod((-.103,-.06,.35),(.103,-.06,.35),.095,P,n=12)
    ring((.106,-.06,.35),.073,.012,paint,True,12,4)
    start=objects()
    for s in (-1,1):
        p=pedal(s,1)
        rod((s*.136,-.06,.35),(s*.136,p.y,p.z),.023,paint)
        rod((s*.136,p.y,p.z),p,.018,P)
    o=group(start,'Crank arms',cr)
    for f in range(1,26):
        o.rotation_euler.x=-(f-1)*tau/24;key(o,f)
    for s in (-1,1):
        start=objects()
        ball(pedal(s,1),(.073,.083,.021),paint,8,4)
        o=group(start,'Pedal',pedal(s,1))
        for f in range(1,26):o.location=pedal(s,f);key(o,f)


def build_bike(style,paint):
    rear = {'stall':-1.28,'port':-1.24}.get(style,-.59)
    front = .91 if style=='king' else .59
    for name,p in zip(('saddle','bars','crank_center','socket_trail'),(seat,bar,cr,(0,rear-.34,.33))):
        empty(name,p)
    wheel(rear,'rear',style,paint)
    wheel(front,'front',style,paint)
    saddle(-.24,paint)
    drive(paint)
    top = (0,-.21,.68)
    fork = (0,.45,.78)
    rod(cr,(0,-.24,.744),.032,chrome)
    rod(cr,top,.043,paint)
    rod(fork,(0,.43,.92),.049,paint)
    for s in sides:
        axle = (s*.079,rear,.34)
        if style=='moon':
            axle = (s*.068,-.376,.47)
            rod((s*.064,.48,.56),(s*.04,.45,.8),.045,paint)
            rod(axle,(s*.05,-.06,.35),.039,paint)
        else:
            for dest in (cr,(0,-.88,.68) if style=='port' else top):
                rod(axle,(s*.047,*dest[1:]),.026,paint)
            rod((s*.08,front,.34),(s*.046,.45,.8),.034,chrome if style=='king' else paint)
            rod((.108,rear,.34+s*.04),(.108,-.06,.35+s*.087),.011,D,n=5)
        if style=='king':
            rod((0,.43,.91),(s*.16,.49,.91),.024,chrome)
            rod((s*.16,.49,.91),(s*.15,.39,1.08),.026,G)
        else:
            rod((0,.43,.91),(s*.145,.39,1.08),.028,paint)
        rod((s*.136,.39,1.08),(s*.314,.39,1.08),.037,D)
        rod((s*.29,.39,1.08),(s*.318,.39,1.08),.039,paint)
    if style=='moon':
        arc = [(-.39,.75),(-.23,.47),(-.04,.36),(.16,.39),(.34,.55),(.48,.83),
               (.26,.6),(.1,.54),(-.06,.53),(-.2,.59)]
        panel(arc,paint)
        for s in sides:
            for a,b in zip(arc,arc[1:6]):
                rod((s*.043,*a),(s*.043,*b),.017,C,n=5)
        panel([(.18,.52),(.55,.9),(.39,.86)],'6552B7')
    elif style=='city':
        panel([(-.32,.71),(.25,.61),(.53,.86),(.41,.59),(-.07,.29),(.08,.52)],paint)
        panel([(-.19,.65),(.23,.59),(.39,.68),(.18,.52)],navy,width=.09)
        panel([(-.06,.34),(.32,.58),(.03,.45)],C,width=.1)
    elif style=='king':
        panel([(-.25,.71),(.32,.82),(.48,.78),(.27,.6),(.04,.59)],G)
        panel([(-.16,.7),(.18,.72),(.05,.76),(.4,.74),(.25,.64),(.09,.62),(.17,.67)],'E55335',width=.09)
        rod(cr,(0,.44,.74),.036,G)
        for s in sides:
            rod((s*.085,rear,.34),(s*.09,-.89,1.03),.026,chrome)
            panel([(y-.19,z) for y,z in [(-.83,1.15),(-.77,.96),(-.6,.96),(-.55,1.15),(-.64,1.08),(-.69,1.22),(-.74,1.08)]],G,s*.09,.033)
            ball((s*.111,-.88,1.04),(.018,.039,.039),R,6,3)
            rod((s*.071,-.13,.39),(s*.071,-.79,.5),.029,chrome,.046)
    else:
        rod(top,fork,.036,paint)
        rod(cr,fork,.045,paint)
        if style=='stall':
            before = objects()
            stall()
            for part in objects() - before:
                part.data.transform(Matrix.Translation((0,-.24,0)))
        else:
            tandem(paint)


def stall():
    for s in sides:
        for y in (-1.32,-.78):
            rod((s*.079,-1.04,.34),(s*.14,y,.71),.022,'FFA45E')
        rod((s*.14,-.78,.71),(s*.045,.03,.68),.021,'FFA45E')
    panel([(-1.4,.69),(-.72,.69),(-.72,.76),(-1.4,.76)],'A64B36',width=.42)
    for y in (-1.34,-.78):
        for s in sides:
            rod((s*.16,y,.74),(s*.16,y,1.31),.018,G,n=5)
    for i in range(7):
        y = -1.41+.1*i
        color = W if i%2 else R
        panel([(y,1.29),(y+.1,1.29),(y+.1,1.37),(y,1.37)],color,width=.52)
        for s in sides:
            panel([(y,1.32),(y,1.23),(y+.05,1.2),(y+.1,1.23),(y+.1,1.32)],color,s*.25,.02)
            ball((s*.25,y+.05,1.185),(.026,.028,.036),C if i%2 else G,6,3)
    for y in (-1.28,-1.1):
        panel([(y-.086,.76),(y+.086,.76),(y+.086,.92),(y-.086,.92)],'D47639',width=.34)
        for z in (.78,.89):
            panel([(y-.09,z),(y+.09,z),(y+.09,z+.025),(y-.09,z+.025)],G,width=.36)
    rod((0,-.9,.76),(0,-.9,.92),.095,navy,.127,10)
    ring((0,-.9,.92),.12,.018,chrome,n=12,k=4)
    for y in (-.94,-.87):
        panel([(y,.93),(y+.04,1.01),(y,1.06),(y+.02,1.15),(y-.024,1.06),(y+.01,1.01)],W,width=.023)


def tandem(paint):
    saddle(-.88,navy)
    rod((0,-.88,.76),(0,-.72,.34),.037,paint)
    rod((0,-.88,.68),(0,-.21,.68),.041,navy)
    rod((0,-.72,.34),(0,-.21,.68),.033,paint)
    rod((0,-.88,.68),(0,-.06,.35),.03,W)
    rod((-.17,-.72,.34),(.17,-.72,.34),.04,navy)
    for s in sides:
        rod((s*.14,-.72,.34),(s*.14,-.72,.34+s*.134),.022,chrome)
        rod((s*.14,-.72,.34+s*.134),(s*.23,-.72,.34+s*.134),.03,navy)
        x = s*.13
        ring((x,-1.23,.73),.147,.038,R,True,16,6)
        for i in range(4):
            a = i*tau/4
            y,z = -1.23+.147*cos(a),.73+.147*sin(a)
            rod((x,y-.035*sin(a),z+.035*cos(a)),(x,y+.035*sin(a),z-.035*cos(a)),.042,W)
        ring((x,-1.23,.73),.2,.012,G,True,16,4)
        rod((s*.08,-1.24,.34),(x,-1.35,.86),.02,navy)
    rod((0,-1.24,.34),(0,-1.41,1.25),.017,W)
    panel([(-1.41,1.24),(-1.68,1.16),(-1.38,1.06)],R,width=.025)
    panel([(-1.45,1.225),(-1.51,1.21),(-1.49,1.1),(-1.43,1.08)],W,width=.03)
