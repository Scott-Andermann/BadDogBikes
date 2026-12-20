from pathlib import Path
from math import *
import sys,random,tempfile
import bpy as b
from mathutils import Vector as V
D=Path(__file__).resolve().parent
S=D.parents[1]
sys.path.insert(0,str(S/'riders'))
import kit as k
final='--final' in sys.argv
tmp=Path('/tmp/bdb-intro')
tmp.mkdir(exist_ok=True)
g=S/'kennel-garage/v1/build.py'
src=g.read_text().split('here = Path(__file__)')[0]
# Cut a real doorway in the back wall, so the pack can ride in from the street.
solid='box((WALL + .1, 0, 2.4), (.2, 18, 5), MORTAR)'
assert solid in src
src=src.replace(solid,'''for side in (-1, 1): box((WALL + .1, side * 5.33, 2.4), (.2, 7.34, 5), MORTAR)
box((WALL + .1, 0, 3.95), (.2, 3.4, 1.9), MORTAR)''')
for marker,name in [('# Roller door','room'),('for s in (-1, 1):','slats'),('for i in range(11):','trim'),('# Tool board','paw'),('# Bunting','props')]:
    src=src.replace(marker,f"k.group(before,'{name}',(0,0,0))\nbefore=k.objects()\n"+marker,1)
exec(src,dict(__file__=str(g)))
s=k.m.sc
r=s.render
r.engine='BLENDER_EEVEE'
s.eevee.taa_render_samples=6 if final else 1
s.view_settings.view_transform='Standard'
r.resolution_x,r.resolution_y=(1080,1920) if final else (225,400)
r.resolution_percentage=100
r.fps=30
r.dither_intensity=0
s.world=b.data.worlds.new('Blue Hour')
s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.02,.015,.16,1)
s.world.color=(.023,.045,.22)
def obj(n,data=None):
    o=b.data.objects.new(n,data);s.collection.objects.link(o);return o
def key(o,f,*paths):
    for p in paths or ('location','rotation_euler'):o.keyframe_insert(data_path=p,frame=f)
def rgb(c):
    return tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
def shader(m,strength=1,color=None,lit=True):
    m.use_nodes=True
    t=m.node_tree;t.nodes.clear()
    def node(n,*inputs):
        a=t.nodes.new('ShaderNode'+n)
        for i,x in enumerate(inputs):
            if isinstance(x,b.types.NodeSocket):t.links.new(x,a.inputs[i])
            elif x!=None:a.inputs[i].default_value=x
        return a
    col=rgb(color) if color else node('VertexColor').outputs[0]
    if strength==1 and not color:
        geo=node('NewGeometry')
        dot=node('VectorMath',geo.outputs['Normal'],(-.45,.25,.86));dot.operation='DOT_PRODUCT'
        ramp=node('ValToRGB',dot.outputs['Value']).color_ramp
        ramp.interpolation='CONSTANT'
        ramp.elements[0].color=(.54,.44,.68,1)
        ramp.elements[1].position=.14
        ramp.elements.new(.77).color=(1.17,1.15,1.15,1)
        mix=node('MixRGB',1,col,t.nodes.get('Color Ramp').outputs[0]);mix.blend_type='MULTIPLY'
        edge=node('Math',node('LayerWeight',.5).outputs['Facing'],.78);edge.operation='GREATER_THAN'
        rim=node('Math',dot.outputs['Value'],.48);rim.operation='GREATER_THAN'
        ink=node('MixRGB',rim.outputs[0],rgb('180F24'),rgb('79DEFF' if lit else '180F24'))
        col=node('MixRGB',edge.outputs[0],mix.outputs[0],ink.outputs[0]).outputs[0]
    node('OutputMaterial',node('Emission',col,strength).outputs[0])
    return m
shader(k.m.mat);shader(b.data.materials['Emissive'],2)
wallmat=shader(b.data.materials.new('Masonry'),lit=False)
for prop in s.objects:
    for slot in prop.material_slots:
        if slot.material==k.m.mat:slot.material=wallmat
rigs=[]
for i,(dog,bike) in enumerate(zip(['terrier','greyhound','husky','corgi'],['coral-bmx','paper-fixie','violet-aero','tangerine-trials'])):
    root=obj(dog)
    parts=k.make('dog-'+dog)|k.make('bike-'+bike)
    if not i:
        scarf=obj('Silk');scarf.parent=root;scarf.location=k.NECK
        for o in k.make('neck-red-bandana'):
            if not o.parent:o.parent=scarf
    for o in parts:
        if not o.parent:o.parent=root
        ad=o.animation_data
        if ad:
            act,slot=ad.action,ad.action_slot
            ad.action=None
            st=ad.nla_tracks.new().strips.new('ride',1,act)
            st.action_slot=slot;st.scale=.5 if i==3 else 1;st.repeat=12 if i==3 else 6
    rigs.append((root,parts))
s.frame_end=180
# The stand turns with the Rig in the app (KennelStage.cs): yaw 124, rollers .34 above the floor.
turn=obj('Turntable');turn.location.z=.34;turn.rotation_euler.z=radians(146)
for n in ['stand','rails','stand light','roller front','roller mid','roller back']:
    s.objects[n].parent=turn
# Backs the shutter, so the street never shows between its slats.
mesh=b.data.meshes.new('backing')
mesh.from_pydata([(2.74,-1.69,0),(2.74,1.69,0),(2.74,1.69,3.02),(2.74,-1.69,3.02)],[],[(0,1,2,3)])
obj('backing',mesh).data.materials.append(shader(b.data.materials.new('Backing'),1,'2A1A3A'))
# The app tints this ring to the player's Dog; a soft neutral suits them all.
ring=s.objects['stand light'].data.materials;ring.clear();ring.append(shader(b.data.materials.new('Ring'),1,'B9ACC9'))
random.seed(21)
for i,(root,parts) in enumerate(rigs):
    mat=shader(b.data.materials.new('Streak'),1,['FF786A','54DDF0','FF5FD2','FFE595'][i])
    for j in range(9):
        b.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
        a=b.context.object;a.parent=root;a.data.materials.append(mat)
        a.location=((j%2-.5)*(.18 if j<2 else .53),-.6-random.random()*.95,.16)
        for f,q in [(60,0),(61,1),(90,1),(91,0)]:
            a.scale=V((.036,1.05 if j<2 else .09,.03))*q;key(a,f,'scale')
    b.ops.mesh.primitive_circle_add(vertices=32,radius=1,fill_type='NGON')
    shadow=b.context.object;shadow.parent=root;shadow.location.z=.015;shadow.scale=(.27,.93,1)
    shadow.data.materials.append(shader(b.data.materials.new('Contact'),1,'160C24'))
# Batch the boulevard by paint color.
random.seed(8)
batch={}
def box(x,y,z,w,d,h,c):
    verts,faces=batch.setdefault(c,([],[]));n=len(verts)
    verts.extend((x+a*w/2,y+j*d/2,z+l*h/2) for a in (-1,1) for j in (-1,1) for l in (-1,1))
    faces.extend(tuple(n+p for p in face) for face in [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
def bend(y):return 1.36*sin((y-21)*.32) if 11.18<y<30.82 else 0
box(100,15,-.06,50,130,.12,'251437')
for j in range(-80,190):
    y=j*.25
    for a in [-1,1]:
        x=100+bend(y)+a*3.2
        box(x,y,.012,.09,.27,.02,'54DDF0')
        for n in range(3):
            box(x-a*random.uniform(.15,1.8),y,.004,random.uniform(.05,.65),.035,.005,random.choice(['613059','472359','AD4775','965032']))
for j in range(-9,15):
    y=j*4
    for a in (-1,1):
        x=100+a*(5.7+abs(bend(y)))
        c=random.choice(['FF5FD2','54DDF0','FFB066','FFE595'])
        box(x,y,5,4,3.96,10,'38205B' if j%2 else '242051')
        for z in range(1,11,2):
            for l in range(6):
                box(x-a*2,y-1.5+l*.59,z,.04,.48,1.3,random.choice([c,'583992','3452AF']))
            box(x-a*2.18,y,z+.76,.55,4,.18,'150E33')
            box(x-a*2.47,y,z+.76,.04,4,.065,c)
        box(x-a*2.35,y-1.94,3.7,.72,.15,2.8,c)
        for l in range(5):box(x-a*2.35,y-1.94,2.7+l*.48,.52,.18,.32,'461B62')
        for l in range(3):
            if y<12 or y>34:box(100,y+l*.25,5+j%3,14,.032,.032,'170D2D')
box(100,45,5,30,.2,12,'362153')
box(100,44.8,3,5,.2,6,'523670')
for a in (-1,1):box(100+a*2.5,44.6,3,.17,.2,6,'54DDF0')
box(100,44.6,6,5,.2,.2,'FF786A')
# The street seen through the garage door.
box(17,0,-.07,28,40,.12,'251437')
for j in range(26):
    box(3.4+j*.5,random.uniform(-3,3),0,.035,random.uniform(.2,.9),.01,random.choice(['613059','AD4775','965032']))
for j in range(-6,7):
    c=random.choice(['FF5FD2','54DDF0','FFB066','FFE595'])
    box(16,j*2.2,4,3,2.1,8+j%3*2,'38205B' if j%2 else '242051')
    for z in range(1,8):
        for l in (-.6,0,.6):box(14.45,j*2.2+l,z,.04,.4,.6,random.choice([c,'583992','3452AF']))
for c,(v,faces) in batch.items():
    mesh=b.data.meshes.new(c);mesh.from_pydata(v,[],faces);mesh.update()
    obj(c,mesh).data.materials.append(shader(b.data.materials.new(c),1,c))
cam=obj('Director',b.data.cameras.new('Portrait'));s.camera=cam
cam.data.lens=38
b.ops.mesh.primitive_grid_add(x_subdivisions=70,y_subdivisions=2,size=1)
for vert in b.context.object.data.vertices:
    vert.co.y+=.013*sin(vert.co.x*66)
wipe=b.context.object;wipe.parent=cam;wipe.location=(0,0,-.2)
wipe.data.materials.append(shader(b.data.materials.new('Coral'),1,'FF786A'))
# The pack's line through the garage: in at the door, left around the stand, out of frame.
line=[];px,py=2.95,1.0
for n in range(1400):
    q=n*.01
    th=min(q/1.41,1)*pi/2-min(max(q-2.0,0)/1.05,1)*radians(40)
    line.append((px,py,th));px-=.01*cos(th);py-=.01*sin(th)
def through(q):
    if q<0:return (2.95-q,1.0,0)
    return line[min(int(q*100),1399)]
def ease(t):return .5-.5*cos(pi*max(0,min(1,t)))
for f in range(1,181):
    y=f*.32 if f>60 else (f-61)*.32+7
    idle=sin(tau*(f-150)/30)
    for i,(o,parts) in enumerate(rigs):
        u=ease((f-61)/29);v=ease((f-91)/33)
        dy=[0,-2.2+4.6*u-3.5*v,-5+9*u-4.7*v,-3.5-6*v if f<91 else -9][i]
        x=[0,-.91,-1.94,1.05][i]
        if f>=61:x=[-.2-.25*sin(pi*v)+.25*v,-1.38+.4*v,1.12-.1*v,-.35][i]
        Y=y+dy
        o.location=(100+(bend(Y) if 61<=f<=90 else 0)+x,Y,0)
        o.rotation_euler=(0,.28*sin((Y-21)*.32) if 61<=f<=90 else 0,-.42*cos((Y-21)*.32) if 61<=f<=90 else 0)
        if f>=127:
            q=.6+.48*(f-127)-1.95*[0,2,1,3][i]
            gx,gy,th=through(q);slide=sin(pi*max(0,min(1,q/2.2)))
            o.location=(gx,gy,0 if f<150 else -50);o.rotation_euler=(0,-.3*slide,th+pi/2+.3*slide)
        key(o,f)
        for p in parts:
            n=p.name.split('.')[0]
            if n.endswith(' wheel'):
                p.rotation_euler.x=-(f*.32+dy if f<127 else 40+.48*f)/.34
            elif n=='Head':
                p.rotation_euler.z=(.35+.59*ease((f-4)/12) if f<22 else -.53 if f>=127 else .06*sin(f*.2)) if not i else 0
                p.rotation_euler.x=.028*sin(f*.53)
            elif n=='Jaw':p.rotation_euler.x=-.1*ease((f-8)/10)
            elif n.startswith('Ear') and i==3:p.rotation_euler.x=.28*sin(f*.8)
            else:continue
            key(p,f,'rotation_euler')
    scarf.rotation_euler.x=.13*sin(f*.65);key(scarf,f)
    for n in ['slats','paw','backing']:
        a=s.objects[n];shut=.02+.98*max(0,min(1,(f-141)/9))**2;a.location.z=3*(1-shut);a.scale.z=shut;key(a,f,'location','scale')
    a=s.objects['garage'];a.location.z=.025*idle;key(a,f)
    wipe.location.y=.68*ease((f-1)/11);wipe.rotation_euler.z=.25*sin(f*.5);key(wipe,f)
    if f<22:pos=(98.81,y+1.04,1.54);aim=(100,y+.15,1.46)
    elif f<=60:pos=(100.15,y+3.65,.92);aim=(100,y,1.13)
    elif f<=90:mid=100+.6*bend(y);pos=(mid,y+4,11.8);aim=(mid,y,0)
    elif f<=126:pos=(100,y-5.6,2.35);aim=(100,y+1,1.35)
    else:pos=(-6.44,0,2.04);aim=(0,0,1.39)
    # The garage uses the app's stage camera, placed where Home shows the stage on a 393 x 852 pt phone.
    cam.data.lens=34.5 if f>126 else 38;cam.data.shift_y=-.21 if f>126 else 0
    for prop in ('lens','shift_y'):cam.data.keyframe_insert(prop,frame=f)
    cam.location=pos;cam.rotation_euler=(V(aim)-V(pos)).to_track_quat('-Z','Y').to_euler();key(cam,f)
frames=[1,8,21,22,50,60,61,75,90,91,109,126,127,133,139,145,150,180]
if final:
    s.frame_set(1);b.context.preferences.filepaths.save_version=0;b.ops.wm.save_as_mainfile(filepath=str(D/"intro.blend"),compress=True)
for f in (range(1,181) if final else frames):
    s.frame_set(f);r.filepath=str(tmp/f'{f:03}.png');b.ops.render.render(write_still=True)

import numpy as np
import shutil,wave
def still(f):return str(tmp/f'{f:03}.png')
w,h=(360,640) if final else (225,400)
pixels=np.empty((3*h,6*w,4),dtype='f')
for j,f in enumerate(frames):
    pic=b.data.images.load(still(f));pic.scale(w,h)
    y=(2-j//6)*h;x=j%6*w
    pixels[y:y+h,x:x+w]=np.array(pic.pixels[:]).reshape(h,w,4)
    b.data.images.remove(pic)
sheet=b.data.images.new('Rushes',6*w,3*h)
sheet.pixels.foreach_set(pixels.ravel())
sheet.filepath_raw=str(D/'contact-sheet.png' if final else tmp/'preview.png')
sheet.file_format='PNG';sheet.save()
if final:
    shutil.copyfile(still(180),D/'poster.png')
    rate=48000
    t=np.arange(rate*6)/rate
    noise=np.random.default_rng(14).uniform(-1,1,len(t))
    beat=5/12
    p=t%beat
    freq=np.array([55,55,65.406,49,55,73.416])[(t/(2*beat)).astype(int)%6]
    def tone(phase):return np.sin(tau*phase)
    bass=freq*(p%(beat/2))
    song=.29*tone(50*p+2.9*(1-np.exp(-36*p)))*np.exp(-10*p)
    song+=.16*(tone(bass)+.42*tone(2*bass)+.2*tone(3*bass))*np.exp(-6*(p%(beat/2)))
    song+=.092*tone(bass*8)*np.exp(-21*(p%(beat/2)))
    song+=noise*(.105*np.exp(-64*(p%(beat/4)))+.17*np.exp(-23*p)*((t//beat)%2))
    song+=.033*noise*(1+tone(t*39))
    song*=np.clip((4.98-t)*5,0,1)
    skid=np.clip((t-4.2)/.65,0,1)
    song+=(.14*noise+.085*tone(990*t-210*(t-4.2)**2+tone(t*15)*.32))*np.sin(pi*skid)
    slam=np.maximum(t-149/30,0)
    song+=(slam>0)*(.44*tone(67*slam)*np.exp(-11*slam)+.37*noise*np.exp(-23*slam)+.034*tone(110*t))
    with wave.open(str(tmp/'score.wav'),'wb') as out:
        out.setparams((1,2,rate,0,'NONE','NONE'))
        out.writeframes((np.tanh(song)*np.clip((6-t)*20,0,1)*32000).astype('<i2').tobytes())
    seq=s.sequence_editor_create().strips
    strip=seq.new_image('Race',still(1),1,1)
    for f in range(2,181):strip.elements.append(f'{f:03}.png')
    strip.frame_final_duration=180
    seq.new_sound('Score',str(tmp/'score.wav'),2,1)
    r.image_settings.media_type='VIDEO'
    r.ffmpeg.format='MPEG4';r.ffmpeg.codec='H264';r.ffmpeg.audio_codec='AAC'
    r.ffmpeg.constant_rate_factor='HIGH'
    movie=k.RUNTIME/'intro-video/v1/intro.mp4';movie.parent.mkdir(parents=True,exist_ok=True)
    r.filepath=str(movie)
    r.use_file_extension=False
    b.ops.render.render(animation=True)
