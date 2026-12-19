import bpy as b, json
from pathlib import Path
from math import *
from mathutils import Vector as V
root=Path(__file__).resolve().parents[3]
ids='dog-terrier dog-greyhound bike-coral-bmx bike-alley-cruiser bike-paper-fixie head-visor-cap head-neon-goggles neck-red-bandana neck-bell-collar placeholder-bike placeholder-head placeholder-neck'.split()
P,D,F,W,C,R,G,L='180F24 392747 FFE3BB F5F0FA 54DDF0 FF786A F2CB68 B9ACC9'.split()
seat=(0,-.24,.79)
bar=(0,.39,1.08)
head=(0,.16,1.57)
neck=(0,.105,1.325)
cr=(0,-.06,.35)
from random import Random
mud,rust,steel,scar='865038','BA592F','ACB5C2','F07561'
changes=[['ragged cheek, bib, elbow and tail fur','broken ear edge','brow scar','patchy coat and muddy feet']]*2 + [['primer chips and exposed metal','rusted joints','muddy sidewalls and frame','taped grips','worn decals and split seat']]*3 + [['dented crown','bleached and scraped visor'],['lens scratches','split strap'],['forked frayed ends','weathered folds'],['dented brass','oxidized patches']] + [['neutral grey with light edge shading']]*3
def clear():
    global sc,mat
    b.ops.wm.read_factory_settings(use_empty=True)
    sc=b.context.scene
    sc.frame_start=1; sc.frame_end=25
    mat=b.data.materials.new('Fur and enamel')
    mat.use_nodes=True
    t=mat.node_tree
    attr=t.nodes.new('ShaderNodeVertexColor'); attr.layer_name='Color'
    t.links.new(attr.outputs[0],t.nodes.get('Principled BSDF').inputs[0])
def finish(color,name='Detail'):
    o=b.context.object; o.name=name
    m=o.data
    m.transform(o.matrix_basis); o.matrix_basis.identity()
    o.location=(0,0,0); o.rotation_euler=(0,0,0); o.scale=(1,1,1)
    c='D6D6D6' if neutral else color
    palette.add(c)
    rgb=[int(c[i:i+2],16)/255 for i in (0,2,4)]
    a=m.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    m.update()
    for face in m.polygons:
        shade=1-max(0,-face.normal.z)*(.08 if neutral else .22)
        if not neutral:
            shade*=rng.uniform(.91,1.04)
            if asset<2 and c in (D,'59668E') and rng.random()<.16:shade*=.66
            if asset==8 and rng.random()<.23:shade*=.57
        for idx in face.loop_indices:
            x,y,z=m.vertices[m.loops[idx].vertex_index].co
            k=shade
            if asset<2 and c==F:
                if abs(x)<.08 and abs(y)<.14 and z<1.01:k*=.48+.49*max(0,min(1,(z+.04)/.11)) if z<.1 else 1-.48*z
                elif z<1.16 and y>.17:k*=max(.48,min(1,.55+4*(z-1.05)+1.6*(.39-y)))
            if 2<=asset<=4:k*=min(1,.73+z*.49)
            a.data[idx].color_srgb=(*(v*k for v in rgb),1)
    m.materials.append(mat)
    return o
def ball(p,s,c,n=10,r=6,tilt=0):
    b.ops.mesh.primitive_uv_sphere_add(segments=n,ring_count=r,location=p,rotation=(tilt,0,0))
    b.context.object.scale=s
    return finish(c)
def rod(a,z,w,c,end=None,n=8):
    v=V(z)-V(a)
    b.ops.mesh.primitive_cone_add(vertices=n,radius1=w,radius2=w if end is None else end,depth=v.length,location=(V(a)+V(z))/2,rotation=v.to_track_quat('Z','Y').to_euler())
    return finish(c)
def ring(p,r,w,c,vertical=False,n=24,k=6):
    b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,major_segments=n,minor_segments=k,location=p,rotation=(0,pi/2 if vertical else 0,0))
    return finish(c)
def empty(name,p):
    o=b.data.objects.new(name,None);sc.collection.objects.link(o);o.location=p
    return o
def group(before,name,p):
    items=[o for o in set(sc.objects)-before if o.type=='MESH' and not o.get('done')]
    b.ops.object.select_all(action='DESELECT')
    for o in items:o.select_set(True)
    b.context.view_layer.objects.active=items[0]
    if len(items)>1:b.ops.object.join()
    o=b.context.object;o.name=name;o['done']=1
    o.data.transform(__import__('mathutils').Matrix.Translation(-V(p)));o.location=p
    return o
def key(o,f):
    if not o.animation_data:
        ad=o.animation_data_create();ad.action=action
        ad.action_slot=action.slots.new('OBJECT',o.name)
    for path in ('location','rotation_euler','scale'):o.keyframe_insert(data_path=path,frame=f)
def pedal(s,f):
    a=(f-1)*tau/24
    return V((s*.195,cr[1]+s*.15*sin(a),cr[2]+s*.15*cos(a)))
def bike(i):
    paint=[R,'75E6BF',W,L][i-2 if i<5 else 3]
    fix=i==4; cruiser=i==3
    w=.019 if fix else .033
    for name,p in zip(('saddle','bars','crank_center','socket_trail'),(seat,bar,cr,(0,-.93,.33))):empty(name,p)
    for y,name in [(-.59,'rear'),(.59,'front')]:
        p=(0,y,.34);empty('wheel_'+name,p)
        start=set(sc.objects)
        tire=.031 if fix else .056
        ring(p,.34-tire,tire,P,True,24,6)
        ring(p,.34-2*tire,.022,D,True,24,5)
        for s in (-1,1):ring((s*.033,y,.34),.34-2*tire,.012,C if i==2 else paint,True,24,4)
        count=10 if fix else 6 if cruiser else 5
        for j in range(count):
            a=j*tau/count
            rod(p,(0,y+.27*cos(a),.34+.27*sin(a)),.012 if fix else .034,D if not cruiser else G,.008 if fix else .021,5)
        rod((-.085,y,.34),(.085,y,.34),.05,paint)
        if not neutral:
            for j in range(12 if fix else 16):
                a=j*2.4+rng.uniform(-.24,.24)
                r=.34-tire+rng.uniform(-.24,.38)*tire
                ball(((-1)**j*tire*.82,y+r*cos(a),.34+r*sin(a)),(.012,.013+.017*rng.random(),.016),mud if j%4 else rust,4,2,a)
        group(start,name+' wheel',p)
    top=(0,-.21,.68); fork=(0,.45,.78)
    rod(cr,seat,w,D);rod(cr,top,w*1.2,paint)
    rod(cr,fork,w*1.2,paint)
    if cruiser:
        rod(top,(0,.13,.53),w,paint);rod((0,.13,.53),fork,w,paint)
    else:rod(top,fork,w,paint)
    ball((0,-.24,.755),(.113,.165,.04),P)
    ball((0,-.24,.767),(.109,.153,.023),D)
    for s in (-1,1):
        rear=(s*.078,-.59,.34)
        for dest in (top,cr):rod(rear,(s*.047,*dest[1:]),w*.68,paint)
        rod((s*.078,.59,.34),(s*.048,.45,.78),w*.89,paint)
        rod((0,.45,.9),(s*.145,.39,1.08),w*.76,paint)
        rod((s*.136,.39,1.08),(s*.314,.39,1.08),.036,P)
        rod((s*.301,.39,1.08),(s*.318,.39,1.08),.037,paint)
        rod((.109,-.59,.34+s*.04),(.109,-.06,.35+s*.092),.012,P)
        if not neutral:
            for j in range(3):
                x=.14+.055*j
                rod((s*x,.39,1.08),(s*(x+.027),.39,1.08),.038,D if j!=1 else steel,n=7)
            for y in (-.59,.59):
                ball((s*.089,y,.35),(.019,.033,.027),rust,6,3)
            for j,t in enumerate((.05,.12,.18,.29,.42,.47,.69,.78,.91)):
                a=V(cr).lerp(V(fork),t)
                a.x=s*w*1.08
                ball(a,(.009,.024 if j%2 else .014,.012),[rust,mud,mud,steel,P,steel,D,steel,rust][j],4,2,.69)
            for t,c in ((.52,P),(.55,G),(.58,P),(.61,W)) if s>0 else ():
                rod(V(cr).lerp(V(fork),t),V(cr).lerp(V(fork),t+.029),w*1.28,c,n=6)

            for t,c in ((.08,rust),(.16,P),(.23,steel),(.74,D),(.82,steel)):
                a=V((s*.078,.59,.34)).lerp(V((s*.048,.45,.78)),t)
                a.x+=s*w*.76
                ball(a,(.009,.012,.023),c,4,2,.34)
            rod((s*.102,-.27,.767),(s*.11,-.225,.748),.008,mud,.003,5)
    rod((0,.47,.71),(0,.45,.91),.042,paint)
    rod((-.1,.42,.992),(.1,.42,.992),.014,paint)
    rod((-.14,-.06,.35),(.14,-.06,.35),.034,D)
    for y,z,r in [(-.59,.34,.045),(-.06,.35,.1)]:
        rod((.09,y,z),(.12,y,z),r,P,n=16)
        ring((.122,y,z),r*.78,.009,paint,True,16,4)
    start=set(sc.objects)
    for s in (-1,1):
        p=pedal(s,1)
        rod((s*.136,-.06,.35),(s*.136,p.y,p.z),.023,paint)
        rod((s*.136,p.y,p.z),p,.018,P)
    o=group(start,'Crank arms',cr)
    for f in range(1,26):
        o.rotation_euler.x=-(f-1)*tau/24;key(o,f)
    for s in (-1,1):
        start=set(sc.objects)
        ball(pedal(s,1),(.073,.083,.021),paint,8,4)
        o=group(start,'Pedal',pedal(s,1))
        for f in range(1,26):o.location=pedal(s,f);key(o,f)
def dog(i):
    coat='59668E' if i else D
    tip='72B8FF' if i else P
    for name,p in zip(('socket_head','socket_neck','seat_anchor'),(head,neck,seat)):empty(name,p)
    ball((0,-.224,.918),(.184,.154,.141),coat)
    ball((0,-.103,1.065),(.154 if i else .188,.194,.328),coat,14,9,-.55)
    ball((0,.027,1.15),(.145,.155,.194),F,12,7,-.52)
    rod((0,.047,1.2),(0,.15,1.49),.129,coat,.155)
    tail=[(0,-.22,.94),(0,-.46,1.02),(0,-.68,1.22 if not i else .94),(0,-.79,1.39 if not i else .86)]
    for j in range(3):rod(tail[j],tail[j+1],(.066 if i else .092)-j*.014,coat if j<2 else F,.006 if j==2 else .078-j*.017)
    for j in range(3):
        a=V(tail[2]).lerp(V(tail[3]),.13*j)
        rod(a,a+V((.062*(-1)**j,-.11,.045 if i else .11)),.039,F,.001,5)
    ball(head,(.257,.235,.245),coat,18,12)
    ball((0,.374,1.654),(.047,.033,.131),F,10,6,.41)
    length=.215 if i else .127
    ball((0,.38,1.491),(.145,length,.095),F,14,8)
    ball((0,.398+length,1.528),(.076,.052,.052),P)
    ball((-.018,.435+length,1.55),(.026,.012,.009),L,8,4)
    for s in (-1,1):
        ear=(s*.155,.115,1.71)
        peak=(s*.32,-.19,1.87) if i else (s*.365,.089,2.045 if s==1 else 1.906)
        if s==1:
            mid=V(ear).lerp(V(peak),.61)
            rod(ear,mid,.126,tip,.062,5)
            rod(mid-V((.022,0,0)),peak,.037,tip,.005,5)
            rod(mid+V((.035,0,0)),mid+V((.077,-.048 if i else 0,.053)),.025,tip,.001,5)
            rod((.118,.353,1.696),(.168,.366,1.624),.014,scar,.004,5)
            rod((.125,.366,1.658),(.162,.353,1.679),.006,P,.004,5)
        else:rod(ear,peak,.126,tip,.012 if i else .071,5)
        if not i and s==-1:rod(peak,(-.393,.242,1.76),.079,D,.027,5)
        else:rod((s*.177,.207,1.753),V(ear).lerp(V(peak),.84)+V((0,.023,0)),.066,R,.003,5)
        ball((s*.119,.354,1.602),(.068,.04,.063),P)
        ball((s*.115,.373,1.602),(.057,.032,.048),W)
        ball((s*.105,.398,1.601),(.032,.019,.044),P)
        ball((s*.113,.414,1.62),(.011,.007,.011),W,8,4)
        rod((s*.044,.389,1.636),(s*.192,.324,1.71),.025,F,.014)
        ball((s*.115,.331,1.478),(.101,.099,.082),F)
        rod((s*.094,.324,1.466),(s*.262,.175,1.398),.076,F,.004,5)
        rod((s*.184,.375,1.502),(s*.115,.483,1.432),.022,P,.012)
        rod((s*.116,.484,1.433),(0,.38+length,1.443),.013,P,.009)
        for j in range(3):
            rod((s*.183,.266,1.547-.044*j),(s*(.328-.019*j),.151+.019*j,1.54-.079*j),.057,coat if j==0 else F,.002,5)
            rod((s*.055,.136,1.21-.045*j),(s*(.126-.018*j),.211-.025*j,1.125-.054*j),.045,F,.001,5)
        hand=(s*.225,.39,1.08)
        empty('paw_left' if s<0 else 'paw_right',hand)
        elbow=(s*.214,.132,1.036)
        rod((s*.097,.01,1.207),elbow,.09,coat,.06)
        for j in range(2):
            rod(elbow,(s*(.29-.028*j),.04+.056*j,1.019-.068*j),.046,coat,.001,5)
        rod(elbow,hand,.061,F,.045)
        ball(hand,(.078,.069,.064),F)
        for x in (-.037,0,.037):ball((hand[0]+x,.432,1.071),(.024,.034,.04),F,8,4)
        hip=V((s*.175,-.243,.936))
        for j in range(3):
            start=set(sc.objects)
            if j==2:ball((0,.02,0),(.071,.112,.052),F)
            else:rod((0,0,0),(0,0,1),.097 if not j else .063,coat if not j else F,.066 if not j else .042)
            if j==1:ball((0,0,0),(.067,.067,.17),coat,8,5)
            o=group(start,['Haunch','Shin','Foot'][j],(0,0,0))
            for f in range(1,26):
                foot=pedal(s,f)+V((0,0,.064))
                delta=foot-hip
                knee=(hip+foot)/2+V((0,-delta.z,delta.y)).normalized()*sqrt(max(0,.382**2-delta.length_squared/4))
                knee.x=s*.204
                o.location=[hip,knee,foot][j]
                if j<2:
                    v=[knee-hip,foot-knee][j]
                    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
                    o.scale.z=v.length
                key(o,f)
def gear(i):
    if i==6:
        ring((0,0,.034),.249,.026,P,n=20)
        for s in (-1,1):
            ball((s*.114,.222,.035),(.117,.052,.098),P,10,5)
            ball((s*.114,.247,.035),(.101,.04,.079),C,10,5)
            for j in range(2):
                rod((s*(.135+.018*j),.282,.046),(s*(.176+.011*j),.272,.001+.013*j),.004,W,.001,4)
            rod((s*.271,.011,.052),(s*.275,-.006,.032),.005,L,n=4)
            rod((s*.275,-.006,.032),(s*.269,.014,.015),.004,L,n=4)
            rod((s*.096,.289,.079),(s*.14,.285,.023),.009,W,n=5)
    elif i in (5,10):
        crown=ball((0,0,.179),(.223,.218,.105),'FFD394',16,8)
        if not neutral:
            for v in crown.data.vertices:
                if (v.co-V((.145,.104,.236))).length<.072:v.co.z-=.034
            for j in range(3):
                rod((.09+.028*j,.355-.017*j,.15),(.132+.025*j,.369-.02*j,.14),.007,mud if j==0 else F,.002,4)
        ball((0,.23,.139),(.255,.172,.022),F,14,5)
        ball((0,0,.281),(.034,.034,.017),R)
    elif i==7:
        ring((0,0,0),.161,.052,'FF5A6E',n=18)
        rod((0,.151,.013),(0,.143,-.158),.091,'FF5A6E',.006,5)
        ball((0,-.19,.018),(.082,.068,.071),R)
        for s in (-1,1):
            p=(s*.081,-.392,.074+s*.079)
            rod((0,-.194,.018),p,.042,'FF5A6E',.079,5)
            for j in (-1,0,1):
                rod(V(p)+V((0,0,j*.034)),(s*.118,-.6+.055*(j==0)+.022*j,.025+s*.103+j*.044),.041,'FF5A6E' if j else R,.001,5)
    else:
        ring((0,0,0),.156,.036,G)
        if i==8:
            bell=ball((0,.191,-.069),(.071,.067,.074),G,12,7)
            for v in bell.data.vertices:
                if (v.co-V((.05,.226,-.04))).length<.032:v.co.x-=.016
            ring((0,.191,-.073),.069,.008,'BD7535',n=12,k=4)
            ball((0,.252,-.093),(.014,.012,.014),P,8,4)
def build(i):
    global neutral,palette,action,rng,asset
    rng=Random(735+i);asset=i
    neutral=i>=9;palette=set()
    before=set(sc.objects)
    if i<5 or i==9:
        action=b.data.actions.new('pedal' if i<2 else 'crank')
        sc.name=action.name
        action.use_cyclic=True
        (dog if i<2 else bike)(i)
    else:gear(i)
    group(before,ids[i],(0,0,0))
    sc.frame_set(1)
    return set(sc.objects)-before
def render(path,center,size,grid=False):
    sc.render.engine='CYCLES';sc.cycles.samples=4;sc.cycles.use_denoising=True
    sc.render.resolution_x=1350 if grid else 512
    sc.render.resolution_y=900 if grid else 512
    if path.name=='closeup.png':
        sc.render.resolution_x=sc.render.resolution_y=1200
        sc.cycles.samples=12
    sc.view_settings.view_transform='Standard'
    sc.world=b.data.worlds.new('Studio');sc.world.use_nodes=True
    sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.72,.69,.84,1)
    b.ops.object.light_add(type='SUN',location=(3,4,6))
    sun=b.context.object;sun.data.energy=1.45;sun.data.use_shadow=False;sun.rotation_euler=(-sun.location).to_track_quat('-Z','Y').to_euler()
    b.ops.object.camera_add(location=V(center)+V((5,3.4,1.38)))
    cam=sc.camera=b.context.object;cam.rotation_euler=(V(center)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=size
    sc.render.filepath=str(path);b.ops.render.render(write_still=True)
def single(name):
    clear();i=ids.index(name);objs=build(i)
    out=root/'runtime'/name/'v2';out.mkdir(exist_ok=True,parents=True)
    src=root/'source'/name/'v2'
    role=name.split('-')[int(neutral)]
    anim=role in ('dog','bike')
    mesh=[o for o in objs if o.type=='MESH']
    tris=sum(len(p.vertices)-2 for o in mesh for p in o.data.polygons)
    pts=[o.matrix_world@v.co for o in mesh for v in o.data.vertices]
    lo,hi=[V([fn(p[j] for p in pts) for j in range(3)]) for fn in (min,max)]
    d=hi-lo
    meta=dict(id=name,revision='v2',changes=changes[i],role=role,bounds=[round(x,4) for x in (d.x,d.z,d.y)],triangles=tris,sockets=sorted(o.name for o in objs if o.type=='EMPTY'),actions=[action.name] if anim else [],paletteRoles={dict(zip([P,D,F,W,C,R,G,L,'72B8FF','59668E','75E6BF','FFD394','FF5A6E','D6D6D6','BD7535'], 'plum aubergine cream lavender cyan coral gold lilac blue slate mint peach red neutral bronze'.split())).get(c,{mud:'mud',rust:'rust',steel:'steel',scar:'scar'}.get(c)):'#'+c for c in sorted(palette)},fitConvention='Meters, Blender XYZ, +Y travel, Z up. Identity assembly. seat_anchor=saddle (0,-.24,.79), bars (0,.39,1.08), grips X ±.225, crank (0,-.06,.35), pedals X ±.195 radius .15, positive X starts high. Frames 1–25 including duplicate endpoint at 24 fps. Gear origin at corresponding socket.',provenance='Blender script by GPT 6.3 Astra')
    print(name,tris,flush=True)
    (src/'meta.json').write_text(json.dumps(meta,indent=2)+'\n')
    b.ops.export_scene.fbx(filepath=str(out/(name+'.fbx')),axis_forward='-Z',axis_up='Y',apply_unit_scale=True,apply_scale_options='FBX_SCALE_UNITS',bake_anim=anim,bake_anim_use_all_actions=False,bake_anim_use_nla_strips=False,bake_anim_simplify_factor=0,colors_type='SRGB')
    render(src/'preview.png',(hi+lo)/2,max(d)*1.22)
