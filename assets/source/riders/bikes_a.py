from math import cos, sin, tau
import bpy
from kit import (PLUM as ink, AUBERGINE as plum, CREAM as cream, CRANK as crank,
                 BAR, SEAT, V, ball, empty, finish, group, key, objects, pedal, ring, rod)


def panel(points, width, color, x=0):
    n = len(points)
    verts = [(x+s*width, y, z) for s in (-1, 1) for y, z in points]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i, j, j+n, i+n))
    mesh = bpy.data.meshes.new('Enamel')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('Plate', mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    finish(color)


def wheel(y, name, style, paint, trim):
    p = (0, y, .34)
    empty('wheel_'+name, p)
    start = objects()
    trials = style == 'trials'
    tire = dict(trials=.063, tour=.045, furnace=.035, gravel=.058, aero=.038)[style]
    radius = .34-2*tire

    def at(a, r):
        return y+r*cos(a), .34+r*sin(a)

    def band(r, outer, a, span, depth, color, steps=3):
        angles = [a+span*j/steps for j in range(steps+1)]
        panel([at(t, outer) for t in angles]+[at(t, r) for t in reversed(angles)], depth, color)

    ring(p, .33-tire if trials else .34-tire, tire, ink, True, 24, 6)
    if trials:
        for i in range(24):
            band(.309, .34, i*tau/24-.08, .16, .057, '372B42', 1)
        for i in range(8):
            a = i*tau/8
            band(.153, .219, a, .776, .043, cream)
            band(.159, .207, a+.046, .68, .046, paint if i%3 else trim)
    elif style == 'furnace':
        ring(p, .224, .055, trim, True, 32, 4)
        for i in range(6):
            band(.215, .239, i*tau/6, .98, .056, paint if i else cream, 5)
    elif style == 'aero':
        if y < 0:
            rod((-.021,y,.34), (.021,y,.34), .274, '473580', n=32)
            for i in range(3):
                a = tau*i/3
                panel([at(a,.046), at(a+.55,.248), at(a+1,.248)], .025, paint)
                band(.176,.249,a+1.06,.2,.026,trim,2)
        else:
            for i in range(3):
                a = tau*i/3
                panel([at(a-1,.05),at(a+.17,.268),at(a+.5,.268),at(a+1,.067)],.032,paint)
                panel([at(a,.08),at(a+.23,.251),at(a+.34,.251)],.034,trim)
        ring(p,.244,.029,paint,True,32,5)
    else:
        ring(p,radius,.024,paint,True,24,5)
        for i in range(3):
            band(radius-.016,radius+.016,i*tau/3,.31,.026,trim,2)
    if style != 'aero':
        count = dict(trials=8, tour=10, furnace=4, gravel=6)[style]
        for i in range(count):
            a = i*tau/count
            rod(p,(0,*at(a,radius-.015)),.034 if count<=6 else .018,
                plum if style!='tour' else '495D80',.012,5)
    rod((-.092,y,.34),(.092,y,.34),.046,paint)
    group(start,name+' wheel',p)


def lantern(x,y,z):
    rod((x,y-.033,z+.092),(x,y,z),.009,ink,n=5)
    ball((x,y,z-.061),(.065,.066,.082),'FFD394',8,5)
    for h in (0,-.122):
        rod((x,y,z+h-.011),(x,y,z+h+.011),.046,'A52E45',n=8)
    ring((x,y,z-.061),.064,.006,'FF8050',False,8,4)
    rod((x,y,z-.13),(x,y+.018,z-.187),.009,'FA4A43',.022,5)


def luggage(paint, trim):
    for y in (-.59,.59):
        for j in range(9):
            a = .34+j*.31
            def point(t):
                return (0,y+.36*cos(t),.34+.36*sin(t))
            rod(point(a),point(a+.32),.028,paint,n=5)
    for s in (-1,1):
        x = s*.132
        rod((s*.078,-.59,.34),(x,-.74,.757),.017,ink)
        panel([(-.88,.424),(-.57,.424),(-.46,.684),(-.895,.684)],.084,'36568B',x)
        panel([(-.906,.609),(-.516,.57),(-.46,.706),(-.906,.706)],.092,paint,x)
        for y in (-.82,-.61):
            rod((s*.229,y,.542),(s*.229,y,.705),.022,trim,n=4)
    panel([(-.895,.69),(-.458,.69),(-.458,.72),(-.895,.72)],.195,ink)
    rod((-.255,-.69,.815),(.255,-.69,.815),.107,trim,n=10)
    for s in (-1,1):
        rod((s*.13,-.69,.815),(s*.168,-.69,.815),.114,ink)
        ring((s*.256,-.69,.815),.063,.012,'B35738',True,10,4)
    rod((0,.45,.912),(0,.611,.912),.061,ink,.087)
    rod((0,.611,.912),(0,.627,.912),.074,cream)


def bike(style, paint, trim):
    for name,p in zip(('saddle','bars','crank_center','socket_trail'),(SEAT,BAR,crank,(0,-.93,.33))):
        empty(name,p)
    for y,name in [(-.59,'rear'),(.59,'front')]:
        wheel(y,name,style,paint,trim)
    trials = style == 'trials'
    aero = style == 'aero'
    furnace = style == 'furnace'
    frame = '413C51' if furnace else paint
    top = (0,-.127,.504) if trials else (0,-.21,.692)
    fork = (0,.45,.78)
    rod(crank,SEAT,.032,plum)
    rod(crank,top,.052,frame)
    if trials:
        bend = (0,.183,.458)
        rod(crank,bend,.058,paint)
        rod(bend,fork,.058,paint,.039)
        rod(top,(0,.246,.535),.027,trim)
    elif aero:
        panel([(-.114,.31),(.461,.715),(.46,.835),(.112,.65)],.048,paint)
        panel([(-.13,.35),(-.017,.35),(-.123,.763),(-.254,.763)],.043,trim)
        panel([(-.22,.645),(.44,.734),(.476,.859),(-.22,.724)],.04,paint)
    else:
        rod(crank,fork,.046,frame)
        rod(top,(0,.45,.86 if furnace else .78),.038,frame)
        for i,c in enumerate([trim,cream,trim]):
            t = .56+i*.047
            rod(V(crank).lerp(V(fork),t),V(crank).lerp(V(fork),t+.032),.049,c)
    if furnace:
        for j in range(6):
            a = V(crank).lerp(V(SEAT),.22+.09*j)
            rod(a,a+V((0,-.01,.024)),.088-j*.004,paint if j%2 else '93889C')
    if style == 'tour':
        luggage(paint,trim)
    if style == 'gravel':
        panel([(-.192,.68),(-.11,.476),(.118,.532),(.369,.752)],.058,'A04247')
        rod((0,-.178,.65),(0,.333,.713),.062,trim,n=6)
        lantern(0,.134,.473)
        for x in (-.264,.264):
            rod((x,.39,1.08),(x,.558,1.066),.016,trim)
            lantern(x,.59,.974)
    ball((0,-.24,.76),(.094,.086 if trials else .15,.03),ink,8,4)
    rod((0,.47,.706),(0,.39,1.08),.048,frame)
    rod((-.314,.39,1.08),(.314,.39,1.08),.026,frame)
    for s in (-1,1):
        rear = (s*.081,-.59,.34)
        for dest in (top,crank):
            rod(rear,(s*.044,*dest[1:]),.028,frame)
        rod((s*.081,.59,.34),(s*.052,.45,.78),.032,frame,.046)
        for j, color in enumerate((trim, cream, plum)):
            ball((s*.104,.523-.011*j,.529+.029*j),(.009,.013,.018 if j==0 else .009),color,5,3,.31)
        x = s*.28
        if style in ('tour','furnace'):
            path = [(x,.39,1.08),(x,.54,1.044),(x,.55,.934),(x,.403,.904)]
            for a,b in zip(path,path[1:]):
                rod(a,b,.027,paint,n=6)
        if aero:
            rod((s*.093,.36,1.08),(s*.093,.738,1.135),.028,trim)
        if trials:
            rod((s*.034,.412,.927),(s*.177,.39,1.08),.027,trim)
        rod((s*.137,.39,1.08),(s*.32,.39,1.08),.038,ink)
        for x in (.156,.289):
            rod((s*x,.39,1.08),(s*(x+.024),.39,1.08),.04,trim)
        rod((.109,-.59,.34+s*.04),(.109,-.06,.35+s*.092),.012,ink)
    rod((-.14,-.06,.35),(.14,-.06,.35),.034,plum)
    rod((.09,-.06,.35),(.12,-.06,.35),.1,ink,n=16)
    ring((.122,-.06,.35),.078,.01,paint,True,16,4)
    start = objects()
    for s in (-1,1):
        p = pedal(s,1)
        rod((s*.136,-.06,.35),(s*.136,p.y,p.z),.023,paint)
        rod((s*.136,p.y,p.z),p,.018,ink)
    arms = group(start,'Crank arms',crank)
    for f in range(1,26):
        arms.rotation_euler.x = -(f-1)*tau/24
        key(arms,f)
    for s in (-1,1):
        start = objects()
        ball(pedal(s,1),(.073,.083,.021),paint,8,4)
        platform = group(start,'Pedal',pedal(s,1))
        for f in range(1,26):
            platform.location = pedal(s,f)
            key(platform,f)
