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
lit=False
def obj(mesh,c,p):
    o=b.data.objects.new(c,mesh)
    s.collection.objects.link(o)
    o.location=p
    o["lit"]=lit or c in (cyan,"98FF38","CFFF85",gold)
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
    b.ops.mesh.primitive_ico_sphere_add(subdivisions=1,location=(x,y,z))
    o=b.context.object
    o["lit"]=lit or c in ("CFFF85","98FF38")
    o.scale=w,d,h
    o.color=(*rgb(c),1)
def strip(points,width,z,c):
    v=[]
    for x,y,a in points:
        for k in [-1,1]:v.append((x-k*width*sin(a)/2,y+k*width*cos(a)/2,z))
    obj(mesh(v,[(i,i+2,i+3,i+1) for i in range(0,len(v)-2,2)]),c,(0,0,0))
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
    lit=k!=0
    strip([(x-k*sin(a),y+k*cos(a),a) for x,y,a in path],w,z,c)
lit=False
total=0
for (x,y,a),(u,v,t) in zip(path,path[1:]):
    d=math.hypot(u-x,v-y)
    for j in range(math.ceil(total/6),math.ceil((total+d)/6)):
        f=(6*j-total)/d
        box(x+f*(u-x),y+f*(v-y),.025,2,.16,.03,'B9ACC9',a)
    total+=d
green='98FF38'
from pathlib import Path
import json,bisect
src=Path(__file__).resolve().parent
out=src.parents[2]/'runtime'/src.parent.name/'v3'
out.mkdir(parents=True,exist_ok=True)
def sample(points,closed=False):
    ds=[0.]
    for a,bp in zip(points,points[1:]):ds.append(ds[-1]+math.dist(a,bp))
    n=round(ds[-1])
    result=[]
    for i in range(n+1-int(closed)):
        d=i*ds[-1]/n
        j=min(len(ds)-2,bisect.bisect_right(ds,d)-1)
        result.append(list(Vector(points[j]).lerp(Vector(points[j+1]),(d-ds[j])/(ds[j+1]-ds[j]))))
    return ds[-1],result
lap,main=sample([(-38,0,0)]+[(x,y,0) for x,y,a in path[1:]]+[(-38,0,0)],True)
def station(x,y):
    best=float('inf')
    for i,a in enumerate(main):
        delta=Vector(main[(i+1)%len(main)])-Vector(a)
        f=max(0,min(1,(Vector((x,y,0))-Vector(a)).dot(delta)/delta.length_squared))
        error=math.dist(Vector(a)+delta*f,(x,y,0))
        if error<best:
            best=error
            meters=(i+f)*lap/len(main)
    return meters
routes=[]
def bridge(name,x,y,u,v,rise):
    L=math.hypot(u-x,v-y)
    A=math.atan2(v-y,u-x)
    def pos(t,k=0,h=0):
        return (x+t*cos(A)-k*sin(A),y+t*sin(A)+k*cos(A),.06+rise*sin(pi*t/L)**2+h)
    length,pts=sample([pos(i*L/300) for i in range(301)])
    routes.append(dict(id=name,entryMeters=station(x,y),exitMeters=station(u,v),lengthMeters=length,points=pts))
    def deck(start,end,k,w,h,c):
        verts=[pos(start+(end-start)*i/100,k+j*w/2,h) for i in range(101) for j in (-1,1)]
        obj(mesh(verts,[(i,i+2,i+3,i+1) for i in range(0,200,2)]),c,(0,0,0))
    slag=name=='slag-bridge'
    pipe=name=='pipe-climb'
    deck(0,L,0,6.6,0,blue if slag else '675481' if pipe else '874457')
    if slag:
        deck(23,47,0,6,.08,green)
    elif pipe:
        deck(.38*L,.63*L,0,5.8,.08,ink)
        for j in range(7):
            deck((.4+j*.02)*L,(.44+j*.02)*L,1.8*sin(j),.26,.11,'A586F0')
    else:
        for t,k in [(.31,-1),(.47,1),(.63,-.8)]:
            global lit
            lit=True
            for w,h,c in [(1.8,.09,red),(1.25,.14,orange),(.65,.19,gold)]:
                ball(*pos(t*L,k,h),w,w*.8,.075,c)
            lit=False
    for k in (-1,1):
        deck(0,L,k*3.14,.31,.12,cyan)
        for t in range(12,int(L)-12,2):
            bar(pos(t,k*3.2,.32),pos(t+2,k*3.2,.32),.45,orange if t%4 else ink)
            if pipe:
                bar(pos(t,k*3.65,-.35),pos(t+2,k*3.65,-.35),1.1,'98608B' if t%6 else red)
            elif not slag:
                ball(*pos(t,k*3.6,-.12),1.15,.95,random.uniform(.6,1.6),random.choice([ink,wall,blue]))
        for t in range(14,int(L)-11,5):
            px,py,z=pos(t,k*2.7)
            box(px,py,z/2,1,1,z,wall,A)
        for i in range(8):
            bar(pos(12,k*(2.55+i*.27),1+i*.11),pos(12,k*(2.82+i*.27),1.11+i*.11),.4,ink if i%2 else orange)
        bar(pos(12,k*3.55,-1.6),pos(12,k*3.55,2),.36,red)
        for i in range(4):
            bar(pos(12,k*(2.8+i*.39),1+i*.16),pos(12,k*(2.8+i*.39),.4+i*.12),.14,orange if not pipe else 'A586F0')
    for t in [14,18,L-19,L-15]:
        for k in [-1,1]:bar(pos(t,k*1.5,.08),pos(t+1,0,.08),.22,orange)
    for t,k in [(11,-4),(26,3.6)]:
        bar(pos(t,k,0),pos(t,k,3.6),.18,ink)
        for h,r,c in [(0,1.95,ink),(-.07,1.7,orange)]:
            o=box(*pos(t+h,k,3.6),.13,r,r,c,A)
            o.rotation_euler.x=pi/4
        bar(pos(t-.2,k,3.47),pos(t-.2,k,4.18),.22,ink)
        ball(*pos(t-.2,k,3.14),.14,.14,.14,ink)
    if slag:
        random.seed(7)
        for i in range(75):
            t=random.uniform(23,47)
            k=random.uniform(-2.8,2.8)
            r=random.uniform(.08,.41)
            ball(*pos(t,k,.12),r,r,r*.7,'CFFF85')
            if i%4==0:ball(*pos(t,k,random.uniform(.5,1.6)),.12,.12,.12,green)
bridge('slag-bridge',55,0,108,53,9)
bridge('pipe-climb',108,56,70,94,7.6)
bridge('foundry-ramp',-42,60,-82,29,4.8)
random.seed(9)
def block(x,y,w,d,h,c=wall):
    box(x,y,h/2,w,d,h,c)
    box(x,y,h,w+.5,d+.5,.55,blue)
    box(x,y,h+1,w*.52,d*.6,2,c)
    global lit
    lit=True
    for j in range(3,int(h),4):
        for i in range(-int(w/2)+2,int(w/2),3):
            box(x+i,y-d/2-.05,j,1.8,.15,1,random.choice([orange,red]))
    lit=False
for i in range(9):
    h=random.randrange(14,38)
    box(-122+i*32,144,h/2,17,17,h,'393574')
for x,y,h in [(-48,22,13),(-32,26,19),(-13,30,10),(5,30,14),(42,34,11),(60,32,15),(8,67,10),(25,68,16),(42,68,9),(59,68,12)]:
    block(x,y,14,11,h)
for x,y,h in [(-47,33,24),(-40,34,28),(-32,35,22),(53,43,24),(61,44,29)]:
    for z,r,l,c in [(h/2,2.3,h,wall),(h-5,2.4,2,red),(h,2.6,1,orange),(h+1,2.2,1,ink)]:
        b.ops.mesh.primitive_cylinder_add(vertices=12,radius=r,depth=l,location=(x,y,z))
        b.context.object.color=(*rgb(c),1)
# Foundry
block(-61,27,14,14,16)
lit=True
for y,w,h,c in [(19.8,12,11,ink),(19.5,10,9,red),(19.3,8,8,orange),(19,6,6,gold)]:
    box(-61,y,h/2,w,.4,h,c)
for i in range(5):box(-61,17-i*1.8,.1,7-i,.95,.12,orange)
lit=False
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
for x in [86,122]:block(x,64,8,9,10)
box(106,64,10,42,5,1,wall)
box(106,64,12,42,5,1,blue)
for x in range(90,122,4):
    bar((x,61.5,10),(x+4,61.5,12),.6,orange)
    bar((x,61.5,12),(x+4,61.5,10),.45,red)
# Gantry
for y in [-6,6]:box(-38,y,4,1,1,8,red)
box(-38,0,8,2,15,3,ink)
box(-38,0,9.6,2,15,.2,red)
for i in range(14):
    for j in range(2):
        if (i+j)%2:box(-36.9,i-6.5,7.5+j,.2,1,1,'F5F0FA')
        else:box(-38+j,i-6.5,.055,.92,.93,.05,'F5F0FA')
lit=True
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
landmarks=[dict(name=n,meters=station(x,y)) for n,x,y in [('start-finish',-38,0),('tunnel',0,0),('conveyor',108,64),('rail-yard',42,94),('foundry',-82,27)]]
data=dict(closed=True,lengthMeters=lap,points=main,shortcuts=routes,landmarks=landmarks)
(out/'racing-line.json').write_text(json.dumps(data,indent=2))
b.context.view_layer.update()
mats=[b.data.materials.new(n) for n in ('Base','Emissive')]
glow={tuple(round(v,4) for v in rgb(c)) for c in [orange,cyan,gold,green,'CFFF85',red]}
verts=[]; faces=[]; colors=[]; slots=[]
for o in list(s.objects):
    offset=len(verts)
    verts.extend(tuple(o.matrix_world@v.co) for v in o.data.vertices)
    for f in o.data.polygons:
        faces.append(tuple(offset+i for i in f.vertices))
        colors.extend([tuple(o.color)]*len(f.vertices))
        slots.append(int(o.get("lit",False) and tuple(round(v,4) for v in o.color[:3]) in glow))
    b.data.objects.remove(o,do_unlink=True)
m=mesh(verts,faces)
track=obj(m,wall,(0,0,0))
track.name='Furnace District'
for mat in mats:m.materials.append(mat)
m.polygons.foreach_set('material_index',slots)
col=m.color_attributes.new(name='Col',type='BYTE_COLOR',domain='CORNER')
for a,c in zip(col.data,colors):a.color=c
for i in (0,100,200):obj(None,ink,main[i]).name=f'rl_check_{i}'
tri=len(m.loop_triangles)
summary=[{k:v for k,v in r.items() if k!='points'} for r in routes]
meta=dict(id='track-furnace',revision='v3',role='race environment',bounds=dict(min=list(map(min,zip(*verts))),max=list(map(max,zip(*verts)))),triangles=tri,materials=[a.name for a in mats],shortcuts=summary,provenance='Blender script by GPT 6.3 Astra')
(src/'meta.json').write_text(json.dumps(meta,indent=2))
print(lap,meta,flush=True)
assert tri<=60000
fbx=str(out/'track.fbx')
b.ops.export_scene.fbx(filepath=fbx,axis_forward='-Z',axis_up='Y',apply_unit_scale=True,apply_scale_options='FBX_SCALE_UNITS',bake_space_transform=True,mesh_smooth_type='FACE',use_mesh_modifiers=True)
cam=b.data.cameras.new('Lens')
s.camera=obj(cam,ink,(-32,182,288))
s.camera.rotation_euler=(Vector((12,47,0))-s.camera.location).to_track_quat('-Z','Y').to_euler()
cam.type='ORTHO'
cam.ortho_scale=250
sh.color_type='VERTEX'
sh.show_object_outline=False
s.render.filepath=str(src/'preview.png')
b.ops.render.render(write_still=True)
for pts in [main+[main[0]]]+[r['points'] for r in routes]:
    steps=list(map(math.dist,pts,pts[1:]))
    print(min(steps),max(steps))
    assert min(steps)>=.95 and max(steps)<=1.05
for r in routes:
    assert r['lengthMeters']<r['exitMeters']-r['entryMeters']
    for idx,key in [(0,'entryMeters'),(-1,'exitMeters')]:
        t=r[key]*len(main)/lap
        pt=Vector(main[int(t)]).lerp(Vector(main[int(t)+1]),t%1)
        assert math.dist(r['points'][idx],pt)<.5
b.ops.wm.read_factory_settings(use_empty=True)
b.ops.import_scene.fbx(filepath=fbx,bake_space_transform=True)
o=next(o for o in b.context.scene.objects if o.type=='MESH')
assert {mat.name for mat in o.data.materials}=={'Base','Emissive'}
assert 'Col' in o.data.color_attributes and len(o.data.loop_triangles)==tri
for i in (0,100,200):
    p=b.data.objects[f'rl_check_{i}'].matrix_world.translation
    print(i,p,main[i])
    assert math.dist(p,main[i])<.001
print('Verified')
