import bpy as b, math, random, os
from math import sin,cos,pi
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='BLENDER_WORKBENCH'
s.render.resolution_x=1600
s.render.resolution_y=1000
s.view_settings.view_transform='Standard'
sh=s.display.shading
sh.light='FLAT'
sh.color_type='OBJECT'
sh.show_object_outline=True
sh.show_specular_highlight=False
def rgb(c):
    return tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))
ink='180F24'; wall='352754'; blue='50447F'; orange='FFA45E'; red='FF786A'; cyan='54DDF0'; gold='FFE595'; road='594572'
sh.object_outline_color=rgb(ink)
s.world=b.data.worlds.new('Midnight')
s.world.color=rgb('30297A')
def obj(mesh,c,p):
    o=b.data.objects.new(c,mesh)
    s.collection.objects.link(o)
    o.location=p
    o.color=(*rgb(c),1)
    return o
def mesh(v,f):
    m=b.data.meshes.new('Form')
    m.from_pydata(v,[],f)
    m.update()
    return m
b.ops.mesh.primitive_cube_add(size=1)
cube=b.context.object.data
b.data.objects.remove(b.context.object,do_unlink=True)
def box(x,y,z,w,d,h,c,a=0):
    o=obj(cube,c,(x,y,z))
    o.scale=w,d,h
    o.rotation_euler.z=a
    return o
def bar(p,q,r,c):
    v=Vector(q)-Vector(p)
    o=box(*((Vector(q)+Vector(p))/2),r,r,v.length,c)
    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
def ball(x,y,z,w,d,h,c):
    b.ops.mesh.primitive_ico_sphere_add(subdivisions=2,location=(x,y,z))
    o=b.context.object
    o.scale=w,d,h
    o.color=(*rgb(c),1)
def strip(points,width,z,c):
    v=[]
    for x,y,a in points:
        for k in [-1,1]:v.append((x-k*width*sin(a)/2,y+k*width*cos(a)/2,z))
    obj(mesh(v,[(i,i+1,i+3,i+2) for i in range(0,len(v)-2,2)]),c,(0,0,0))
box(0,34,-.35,600,600,.5,'241B40')
path=[(-55,0,0)]
def line(d):
    x,y,a=path[-1]
    path.append((x+d*cos(a),y+d*sin(a),a))
def turn(r,deg):
    x,y,a=path[-1]
    r=math.copysign(r,deg)
    for i in range(1,65):
        t=a+math.radians(deg)*i/64
        path.append((x+r*(sin(t)-sin(a)),y+r*(cos(a)-cos(t)),t))
line(120)
turn(43,90)
line(26)
turn(25,90)
line(82)
turn(24,60)
line(10/math.sin(pi/3))
turn(24,-60)
line(path[-1][0]+55)
turn(27,90)
line(6)
turn(27,90)
def distance(points):
    return sum(math.dist(a,b) for a,b in zip(points,points[1:]))
for k,w,z,c in [(0,12,0,road),(-5.55,.36,.04,orange),(5.55,.36,.04,orange)]:
    strip([(x-k*sin(a),y+k*cos(a),a) for x,y,a in path],w,z,c)
total=0
for (x,y,a),(u,v,t) in zip(path,path[1:]):
    d=math.hypot(u-x,v-y)
    for j in range(math.ceil(total/6),math.ceil((total+d)/6)):
        f=(6*j-total)/d
        box(x+f*(u-x),y+f*(v-y),.025,2,.16,.03,'B9ACC9',a)
    total+=d
green='98FF38'
L=53*math.sqrt(2)
A=pi/4
def height(t):
    return .085+9*sin(pi*t/L)**2
def pos(t,k=0,h=0):
    return (55+(t-k)*cos(A),(t+k)*sin(A),height(t)+h)
samples=[pos(i*L/300) for i in range(301)]
print('LENGTHS',total,20+43*pi/2,distance(samples),flush=True)
def deck(start,end,k,w,h,c):
    v=[pos(start+(end-start)*i/100,k+j*w/2,h) for i in range(101) for j in (-1,1)]
    obj(mesh(v,[(i,i+1,i+3,i+2) for i in range(0,200,2)]),c,(0,0,0))
deck(0,L,0,6.6,0,blue)
deck(23,47,0,6,.08,green)
for k in [-1,1]:
    deck(0,L,k*3.14,.31,.12,cyan)
    for t in range(13,64,2):
        bar(pos(t,k*3.2,.32),pos(t+2,k*3.2,.32),.45,orange if t%4==1 else ink)
    for t in range(15,64,5):
        x,y,z=pos(t,k*2.7)
        box(x,y,z/2,1,1,z,wall,A)
    for i in range(8):
        bar(pos(10,k*(2.55+i*.27),1+i*.11),pos(10,k*(2.82+i*.27),1.11+i*.11),.4,ink if i%2 else orange)
    bar(pos(10,k*3.55,-1.6),pos(10,k*3.55,2),.36,red)
    for i in range(4):
        bar(pos(10,k*(2.8+i*.39),1+i*.16),pos(10,k*(2.8+i*.39),.4+i*.12),.14,green)
for t in [14,19,53,58]:
    for k in [-1,1]:bar(pos(t,k*1.5,.08),pos(t+1,0,.08),.22,orange)
for t,k in [(11,-4),(26,3.6)]:
    bar(pos(t,k,0),pos(t,k,3.6),.18,ink)
    for h,r,c in [(0,1.95,ink),(-.07,1.7,orange)]:
        o=box(*pos(t+h,k,3.6),.13,r,r,c,A)
        o.rotation_euler.x=pi/4
    bar(pos(t-.2,k,3.47),pos(t-.2,k,4.18),.22,ink)
    ball(*pos(t-.2,k,3.14),.14,.14,.14,ink)
random.seed(7)
for i in range(75):
    t=random.uniform(23,47)
    k=random.uniform(-2.8,2.8)
    r=random.uniform(.08,.41)
    ball(*pos(t,k,.12),r,r,r*.7,'CFFF85')
    if i%4==0:ball(*pos(t,k,random.uniform(.5,1.6)),.12,.12,.12,green)
random.seed(9)
def block(x,y,w,d,h,c=wall):
    box(x,y,h/2,w,d,h,c)
    box(x,y,h,w+.5,d+.5,.55,blue)
    box(x,y,h+1,w*.52,d*.6,2,c)
    for j in range(3,int(h),4):
        for i in range(-int(w/2)+2,int(w/2),3):
            box(x+i,y-d/2-.05,j,1.8,.15,1,random.choice([orange,blue,red]))
for i in range(42):
    x=random.uniform(-140,140)
    block(x,random.uniform(124,165),12,12,random.randrange(12,45),'423C81')
for x in range(132,190,14):
    for y in range(-46,80,16):block(x,y,13,14,random.randrange(10,36),'393574')
for x,y,h in [(-48,22,13),(-32,26,19),(-13,30,10),(5,30,14),(42,34,11),(60,32,15),(-58,44,8),(8,67,10),(25,68,16),(42,68,9),(59,68,12)]:
    block(x,y,14,11,h)
for x,y,h in [(-48,33,24),(-40,34,28),(-32,35,22),(53,43,24),(61,44,29)]:
    for z,r,l,c in [(h/2,2.3,h,wall),(h-5,2.4,2,red),(h,2.6,1,orange),(h+1,2.2,1,ink)]:
        b.ops.mesh.primitive_cylinder_add(vertices=12,radius=r,depth=l,location=(x,y,z))
        b.context.object.color=(*rgb(c),1)
# Foundry
block(-61,27,14,14,16)
for y,w,h,c in [(19.8,12,11,ink),(19.5,10,9,red),(19.3,8,8,orange),(19,6,6,gold)]:
    box(-61,y,h/2,w,.4,h,c)
for i in range(5):box(-61,17-i*1.8,.1,7-i,.95,.12,orange)
# Rail yard
for y in [106,113]:
    for dy in [-1,1]:box(42,y+dy,.1,126,.22,.2,'B9ACC9')
    for x in range(-60,61,3):box(x+42,y,.04,.6,4,.12,blue)
    for x in range(-50 if y==106 else -16,55,14):
        x+=42
        box(x,y,2,12,4,3.5,wall if y==106 else 'A34662')
        box(x,y,3.6,12,4.2,.3,orange)
        for i in [-4,4]:box(x+i,y, .6,2,4.3,1,ink)
# Conveyor
for x in [91,122]:block(x,64,8,9,10)
box(106,64,8,34,5,1,wall)
box(106,64,12,34,5,1,blue)
for x in range(90,122,4):
    bar((x,61.5,8),(x+4,61.5,12),.6,orange)
    bar((x,61.5,12),(x+4,61.5,8),.45,red)
# Gantry
for y in [-6,6]:box(-38,y,4,1,1,8,red)
box(-38,0,8,2,15,3,ink)
box(-38,0,9.6,2,15,.2,red)
for i in range(14):
    for j in range(2):
        if (i+j)%2:box(-36.9,i-6.5,7.5+j,.2,1,1,'F5F0FA')
        else:box(-38+j,i-6.5,.055,.92,.93,.05,'F5F0FA')
# Tunnel
box(21,0,8,42,15,1.5,wall)
for k in [-1,1]:
    box(21,k*6.8,4,42,1.6,8,'291B38')
    box(21,k*7,8.8,42,.5,.35,cyan)
    box(15,k*5.85,.36,54,.45,.72,ink)
    box(15,k*5.85,.74,54,.28,.12,orange)
    for x in range(0,43,5):
        for dx,r,c in [(0,.95,'B84748'),(-.36,.55,orange),(-.62,.23,gold)]:
            for p,q in [((5.7,0),(5.7,4.8)),((5.7,4.8),(4,6.55)),((4,6.55),(0,6.55))]:
                bar((x+dx,k*p[0],p[1]),(x+dx,k*q[0],q[1]),r,c)
        for j,c in enumerate(['BA5157','904561','704065']):
            box(x,k*(5.1-.55*j),.05,2-j*.5,.48,.04,c)
    for x in range(3,42,5):box(x,k*5.9,2,3,.32,.22,cyan)
    for x in [5,15,25,35] if k==1 else []:box(x,0,9.4,5,8,1.3,blue)
for i in [-1,0,1]:
    for k in [-1,1]:bar((-.65,2*i+k*.65,7.55),(-.65,2*i,8.25),.27,orange)
def dog(x,y,c):
    ball(x,y,.07,1.2,.47,.035,ink)
    for a in [-.68,.68]:
        for r,t,col in [(.34,.1,ink),(.28,.075,cyan)]:
            b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,location=(x+a,y,.45),rotation=(pi/2,0,0))
            b.context.object.color=(*rgb(col),1)
        ball(x+a-.42,y,.45,.035,.05,.18,cyan)
        bar((x+a,y,.45),(x,y,1),.11,c)
    bar((x+.68,y,.45),(x+.5,y,1.36),.09,c)
    bar((x+.5,y-.5,1.36),(x+.5,y+.5,1.36),.09,ink)
    ball(x,y,1.28,.39,.37,.49,wall)
    for k in [-1,1]:
        bar((x,y+k*.3,1.5),(x+.5,y+k*.47,1.36),.17,'FFDBAC')
        ball(x,y+k*.32,.94,.23,.17,.31,ink)
        ball(x,y+k*.35,.72,.2,.13,.12,'FFDBAC')
        bar((x+.13,y+k*.24,2.08),(x+.08,y+k*.47,2.58 if k==1 else 2.4),.29,wall)
    ball(x+.12,y,2,.49,.52,.48,wall)
    ball(x-.32,y,2.08,.07,.105,.27,"FFDBAC")
    ball(x+.1,y,1.66,.5,.52,.14,c)
    bar((x,y,1.68),(x-.72,y+.67,1.83),.18,c)
    bar((x-.72,y+.67,1.83),(x-1,y+.95,1.74),.14,c)
    bar((x-.2,y,1.12),(x-.66,y-.38,1.38),.16,wall)
    ball(x-.68,y-.4,1.41,.13,.12,.16,'FFDBAC')
def rider(t,a,k):
    before=set(s.objects)
    dog(0,0,red)
    from mathutils import Matrix
    m=Matrix.Translation(Vector(pos(t,k))) @ Matrix.Rotation(a,4,'Z') @ Matrix.Rotation(-math.atan(9*pi/L*sin(2*pi*t/L)),4,'Y')
    b.context.view_layer.update()
    for o in set(s.objects)-before:o.matrix_world=m@o.matrix_world
cam=b.data.cameras.new('Lens')
s.camera=obj(cam,ink,(0,0,0))
for name,p,target,lens in [('overview',(39,-145,235),(10,46,1),39),('chase',(46,2,2.5),(62,9,2.7),18),('shortcut',pos(15,-1.35,3.35),pos(31,0,.4),20)]:
    if name=='chase':
        dog(52,3,red)
        dog(65,-2,cyan)
    if name=='shortcut':rider(21,A,.6)
    s.camera.location=p
    s.camera.rotation_euler=(Vector(target)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    cam.lens=lens
    s.render.filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)),'concept-'+name+'.png')
    b.ops.render.render(write_still=True)
