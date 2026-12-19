"""Neon Alley prize helmets and lenses, in socket space."""
from kit import ball, rod, ring, PLUM as ink, GOLD as gold, CYAN as ice, CORAL as red, LAVENDER as white

pink, mint, blue = 'F477DC', '75E6BF', '475288'
sides = (-1, 1)


def shell(color, trim=ink):
    ball((0,.015,.137),(.253,.246,.048),trim,16,5)
    ball((0,.017,.184),(.236,.229,.115),color,16,7)


def cat_ear_helmet():
    shell(pink)
    for s in sides:
        rod((s*.117,.123,.222),(s*.191,.116,.411),.104,ink,.009,4)
        rod((s*.123,.155,.237),(s*.188,.132,.391),.079,pink,.005,4)
        rod((s*.236,.04,.144),(s*.24,.072,-.125),.023,ink)
        rod((s*.24,.072,-.125),(0,.073,-.239),.022,ink)
        ball((s*.254,.06,-.076),(.026,.039,.036),gold,8,4)


def racing_cap():
    shell(red)
    ball((0,.02,.19),(.049,.236,.119),white,12,8)
    ball((0,.25,.193),(.238,.112,.024),ink,16,5,.68)
    ball((0,.259,.183),(.226,.103,.024),red,16,5,.68)
    ball((0,.018,.304),(.034,.034,.019),ink)


def bucket_hat():
    rod((0,0,.152),(0,0,.31),.232,mint,.174,16)
    rod((0,0,.144),(0,0,.199),.239,'215167',.218,16)
    brim = ball((0,0,.141),(.323,.31,.027),mint,20,5)
    for v in brim.data.vertices:
        v.co.z += .34*v.co.x*v.co.y + .032*v.co.x
    for i in range(-4,5):
        x = i*.043
        y = (.233**2-x*x)**.5
        rod((x-.01,y+.01*x/y,.162),(x+.01,y-.01*x/y,.162),.005,white,n=4)
    ball((.102,.209,.203),(.061,.022,.054),gold,8,4)
    rod((.08,.235,.182),(.118,.233,.226),.009,ink)


def mohawk_helmet():
    shell(blue)
    for i in range(-3,4):
        y = i*.061
        rod((0,y,.259-1.65*y*y),(0,1.53*y-.066,.514-4*y*y),
            .068,pink if i%2 else 'EE398D',.004,5)
    for s in sides:
        for i in range(3):
            ball((s*.209,.024+i*.043,.195),(.027,.013,.046),ink,6,4,-.48)


def crown_helmet():
    from math import sin, cos, pi
    shell('823F95')
    def point(i,z,r):
        a = i*pi/4
        return (r*sin(a),r*cos(a),z+.033*sin(a))
    for i in range(8):
        rod(point(i,.282,.145),point(i+1,.282,.145),.042,gold,n=6)
        rod(point(i,.273,.143),point(i,.405+.038*(i%2),.193),.067,gold,.009,5)
        ball(point(i,.303,.19),(.027,)*3,ice if i%2 else red,6,4)


def halo_helmet():
    shell(white,'8799CE')
    ring((0,0,.408),.186,.026,gold,n=20,k=6)
    ring((0,0,.417),.202,.012,white,n=20,k=4)
    for s in sides:
        for i in range(3):
            rod((s*.203,.123,.148),(s*(.324+.039*i),.137,.165+.067*i),
                .045,white if i!=1 else 'D0E7FF',.01,6)


def jet_visor():
    shell(red)
    ball((0,.191,.183),(.242,.097,.09),ink,16,6)
    ball((0,.206,.189),(.225,.094,.077),blue,16,6)
    rod((-.111,.287,.21),(.084,.294,.232),.012,ice,.003)
    for s in sides:
        x = s*.251
        rod((x,.116,.092),(x,-.212,.087),.054,white,.079)
        rod((x,-.201,.087),(x,-.237,.087),.083,ink,.071)
        rod((x,-.233,.087),(x,-.324,.087),.057,red,.002)
        rod((x,-.091,.119),(s*.335,-.207,.245),.049,red,.004,4)


def glasses(hud):
    ring((0,0,.047),.251,.022,ink,n=16,k=4)
    for s in sides:
        rod((s*.179,.235,.062),(s*.265,.032,.044),.024,ice if hud else white,n=5)
    ball((0,.218,.042),(.269,.091,.108),ink if hud else white,16,6)
    if hud:
        ball((0,.231,.039),(.26,.09,.089),'168FAB',16,6)
        ball((0,.244,.055),(.239,.082,.056),ice,16,5)
        rod((.26,.063,.04),(.286,.005,.257),.012,ink)
        ball((.286,.005,.257),(.03,)*3,red,8,4)
        for i in range(5):
            x = .041*i
            y = .328-.8*x*x
            rod((x,y,.047),(x,y,.066+.021*(i%2)),.006,white,n=4)
    else:
        for i,c in enumerate(('453682','A548B6',pink,ice)):
            ball((0,.238+i*.006,.03+i*.017),(.256-i*.009,.086,.089-i*.016),c,14,5)
    for s in sides:
        rod((s*.103,.33,.092),(s*.157,.306,.011),.012,white,.004,5)


def mirror_shades():
    glasses(False)


def visor_hud():
    glasses(True)


def ace_goggles():
    shell('965039','532F38')
    rod((-.1,.264,.043),(.1,.264,.043),.021,gold)
    for s in sides:
        ball((s*.239,.035,.003),(.049,.109,.161),'824331',10,5)
        ball((s*.281,.041,-.067),(.016,.04,.039),gold,8,4)
        x = s*.123
        for y,r,c in ((.219,.125,ink),(.244,.113,gold),(.264,.091,'175379'),(.277,.078,ice)):
            ball((x,y,.038),(r,.048,r*.95),c,8,5)
        rod((x-.032,.321,.079),(x+.018,.329,.015),.012,white,.005,5)
