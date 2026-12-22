"""Draws the six made-up tracks in ../2026-12-22-tracks-and-environments-design.md as GPX files. No real place or ride is in here.

    python3 concepts.py <new folder>
"""
import math, sys
from pathlib import Path

LIGHTHOUSE_SCALE = 1.03766  # as long as the importer's 20 km limit allows

def interp(keys,f):
    for (a,u),(b,v) in zip(keys,keys[1:]):
        if f<=b:
            t=(f-a)/(b-a); return u+(v-u)*t
    return keys[-1][1]
def along(p):
    s=[0]
    for a,b in zip(p,p[1:]): s.append(s[-1]+math.dist(a,b))
    return s
def lift(p,keys):
    s=along(p); return [(x,y,interp(keys,d/s[-1])) for (x,y),d in zip(p,s)]
def spline(c,n=24):
    out=[];N=len(c)
    for i in range(N):
        a,b,d,e=(c[(i+k)%N] for k in(-1,0,1,2))
        for k in range(n):
            t=k/n; out.append(tuple(.5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t**3) for p,q,r,s in zip(a,b,d,e)))
    return out+[out[0]]
class Pen:
    def __init__(s,h=0): s.p=[(0,0,0)]; s.h=math.radians(h)
    def go(s,L,g,turn=0):
        n=max(1,math.ceil(L/4)); a=math.radians(turn)/n
        for _ in range(n):
            x,y,z=s.p[-1]; s.p.append((x+math.cos(s.h+a/2)*L/n,y+math.sin(s.h+a/2)*L/n,z+g*L/n)); s.h+=a
        return s
    def arc(s,r,turn,g): return s.go(abs(math.radians(turn))*r,g,turn)

def barricade():
    c=[(0,0),(330,-40),(640,40),(840,-90),(1130,-60),(1260,190),(1150,430),(1190,700),(960,830),(700,700),(560,860),(300,900),(70,760),(120,520),(-60,330),(-130,120)]
    c=[(x*1.05,y*1.05) for x,y in c]
    return lift(spline(c),[(0,6),(.12,2),(.22,8),(.31,14),(.355,34),(.395,68),(.43,88),(.47,92),(.56,60),(.63,38),(.69,36),(.72,50),(.755,77),(.78,86),(.83,80),(.93,20),(1,6)])
def tailspin():
    c=[(0,0),(260,10),(520,30),(700,-60),(760,-250),(620,-330),(470,-240),(330,-300),(300,-470),(420,-640),(640,-700),(830,-800),(800,-960),(640,-960),(590,-1040),(480,-1035),(430,-930),(300,-860),(130,-900),(-40,-780),(-60,-560),(-190,-400),(-330,-250),(-260,-50)]
    c=[(x*.82,y*.82) for x,y in c]
    return lift(spline(c),[(0,8),(.14,4),(.25,9),(.37,20),(.50,46),(.575,63),(.60,63),(.625,55),(.66,37),(.72,24),(.80,20),(.9,10),(1,8)])
def dog_bone():
    c=[(-330,24),(0,20),(330,24),(400,70),(425,150),(500,185),(570,135),(560,50),(520,0),(560,-50),(570,-135),(500,-185),(425,-150),(400,-70),(330,-24),(0,-20),(-330,-24),(-400,-70),(-425,-150),(-500,-185),(-570,-135),(-560,-50),(-520,0),(-560,50),(-570,135),(-500,185),(-425,150),(-400,70)]
    c=[(x*.95,y*.95) for x,y in c[1:]+c[:1]]
    return lift(spline(c),[(0,1),(.15,2),(.25,7),(.35,2),(.5,1),(.65,2),(.75,5),(.85,2),(1,1)])
def caldera():
    pts=[];T=2.45*2*math.pi;n=1200
    for k in range(n+1):
        t=k/n; a=-2.2+T*t
        r=600-395*t**.92                                   # uneven spacing between laps
        r*=1+.10*math.sin(2*a+.7)+.055*math.sin(3*a+2.1)    # the mountain's own lumpy shape, shared by every lap
        r+=(26*math.sin(5.3*a+1)+15*math.sin(8.7*a+.3)+9*math.sin(13.1*a))*(1-.45*t)  # kinks that differ on each lap
        pts.append((r*math.cos(a)+40*t,r*math.sin(a)*.88-55*t))
    s=along(pts); z=lift(pts,[(0,0),(.08,14),(.13,14),(.24,66),(.29,60),(.41,122),(.47,132),(.53,178),(.60,184),(.68,240),(.73,238),(.90,326),(1,352)])
    p=Pen(0); p.p=[z[-1]]; (x0,y0,_),(x1,y1,_)=z[-3],z[-1]; p.h=math.atan2(y1-y0,x1-x0)
    p.go(30,.02).arc(26,125,-.03).go(60,-.10).arc(22,-150,-.09).go(75,-.11).arc(22,165,-.08).go(80,-.05)
    return z+p.p[1:]

def rattlesnake():
    p=Pen(-15); p.go(260,0).arc(200,40,0).go(300,0)
    down=[(170,-50,240),(32,140,330),(120,-75,260),(30,-140,380),(150,80,240),(28,150,320),(130,-70,300),(34,-135,340),(110,70,260),(30,125,300)]
    up=[(160,-85,380),(90,60,300),(140,-70,420),(75,80,260),(120,-75,360),(90,65,340),(150,-60,300)]
    for r,t,L in down+up: p.arc(r,t,0).go(L,0)
    for q in (1,-1,1,-1,1,-1): p.arc(48,100*q,0).go(34,0)
    p.go(220,0)
    return lift([(x,y) for x,y,_ in p.p],[(0,222),(.05,226),(.15,186),(.21,170),(.33,102),(.38,92),(.50,14),(.55,4),(.60,10),(.69,72),(.74,80),(.84,150),(.88,158),(.96,212),(1,220)])

def lighthouse_road():
    n=4200; pts=[]
    for k in range(n+1):
        t=k/n
        y=900*math.sin(2*math.pi*t*1.3+.3)+430*math.sin(2*math.pi*t*3.4)+210*math.sin(2*math.pi*t*9+1)+115*math.sin(2*math.pi*t*19.5+.4)
        pts.append((13500*LIGHTHOUSE_SCALE*t,y*LIGHTHOUSE_SCALE))
    return lift(pts,[(0,6),(.035,8),(.065,42),(.09,46),(.125,10),(.17,7),(.20,36),(.225,30),(.255,66),(.28,68),(.325,12),(.37,6),(.40,40),(.43,15),(.465,60),(.49,57),(.53,9),(.57,8),(.60,48),(.62,40),(.66,88),(.685,90),(.74,14),(.79,6),(.82,34),(.845,16),(.88,54),(.90,50),(.935,12),(.955,14),(.985,78),(1,84)])


TRACKS = {'Barricade': barricade, 'Tailspin': tailspin, 'Rattlesnake': rattlesnake, 'Dog Bone': dog_bone, 'Lighthouse Road': lighthouse_road, 'Caldera': caldera}

if __name__ == '__main__':
    folder = Path(sys.argv[1])
    folder.mkdir()
    for name, draw in TRACKS.items():
        rows = '\n'.join(f'<trkpt lat="{y / 110574.28:.8f}" lon="{x / 111319.49:.8f}"><ele>{z + 20:.2f}</ele></trkpt>' for x, y, z in draw())
        (folder / f"route-{name.lower().replace(' ', '-')}.gpx").write_text(
            f'<gpx version="1.1" creator="Bad Dog Bikes"><trk><name>{name}</name><trkseg>\n{rows}\n</trkseg></trk></gpx>\n', encoding='utf-8')
