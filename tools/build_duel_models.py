"""Blender 5.3 authoring: campus athletes in contact poses + articulated toy tank.
Run blender -b -t 2 --python tools/build_duel_models.py -- <repo>
Blender Z-up -> glTF Y-up; tank barrel faces +X. All materials embedded, no textures.
"""
import bpy, math, json, sys
from mathutils import Vector
from pathlib import Path
ROOT=Path(sys.argv[sys.argv.index('--')+1])
OUT=ROOT/'public/models/duel'; OUT.mkdir(parents=True,exist_ok=True)
HEROES=json.loads((ROOT/'tools/duel-heroes.json').read_text(encoding='utf-8'))

def reset():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for block in list(bpy.data.materials): bpy.data.materials.remove(block)
def rgb(s):
    s=s.lstrip('#'); vals=[int(s[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in vals)+(1,)
def mat(name,color,rough=.55,metal=0):
    m=bpy.data.materials.new(name);m.diffuse_color=rgb(color);m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=rgb(color)
    n.inputs['Roughness'].default_value=rough;n.inputs['Metallic'].default_value=metal
    return m
def finish(o,name,m,parent=None):
    o.name=name
    if m:o.data.materials.append(m)
    if parent:o.parent=parent
    if o.type=='MESH':
        for p in o.data.polygons:p.use_smooth=True
    return o
def empty(name,loc=(0,0,0),parent=None):
    o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=loc;o.parent=parent;return o
def ball(name,loc,scale,m,parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=loc)
    o=bpy.context.object;o.scale=scale;return finish(o,name,m,parent)
def box(name,loc,scale,m,bevel=.07,parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=o.modifiers.new('Soft machined edges','BEVEL');mod.width=bevel;mod.segments=3
        bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=mod.name)
        norm=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');bpy.ops.object.modifier_apply(modifier=norm.name)
    return finish(o,name,m,parent)
def limb(name,a,b,r,m,parent=None):
    a,b=Vector(a),Vector(b);d=b-a
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=(a+b)/2)
    o=bpy.context.object;o.scale=(r,r,d.length/2+r*.5);o.rotation_mode='QUATERNION';o.rotation_quaternion=d.to_track_quat('Z','Y')
    return finish(o,name,m,parent)
def torus(name,loc,major,minor,m,parent=None):
    bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,location=loc,major_radius=major,minor_radius=minor)
    return finish(bpy.context.object,name,m,parent)
def loft(name,levels,m,parent=None):
    verts=[];n=20
    for x,y,z,rx,ry in levels:
        for i in range(n):
            a=2*math.pi*i/n;verts.append((x+rx*math.cos(a),y+ry*math.sin(a),z))
    faces=[]
    for k in range(len(levels)-1):
        for i in range(n):faces.append((k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i))
    faces.extend([tuple(range(n-1,-1,-1)),tuple((len(levels)-1)*n+i for i in range(n))])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);return finish(o,name,m,parent)
def export(name):
    bpy.ops.export_scene.gltf(filepath=str(OUT/name),export_format='GLB',export_yup=True,
        export_apply=True,export_animations=False,export_cameras=False,export_lights=False)

def athlete(h,pose):
    reset();root=empty('AthleteRoot');body=empty('BodyMotion',parent=root)
    skin=mat('Skin','#ffd4ae',.7);hair=mat('Hair',h['hair'],.6);shine=mat('HairHighlight',h['highlight'],.52)
    jersey=mat('Jersey',h['color'],.64);accent=mat('Accent',h['accent'],.62)
    shorts=mat('Shorts','#233c5b',.8);white=mat('ShoeWhite','#fff5dc',.8);iris=mat('Iris',h['eyes'],.3)
    black=mat('EyeBlack','#172b3b',.36);cheek=mat('Cheek','#f3a18a',.85)
    pull=pose=='tug';hip=(-.05,0,1.05) if pull else (0,0,.65)
    chest=(-.36,0,1.64) if pull else (0,0,1.16)
    head=Vector((-.48,0,2.16) if pull else (0,-.03,1.69))
    loft('SculptedJersey',[(hip[0],0,hip[2]-.05,.25,.22),(hip[0]-.02,0,hip[2]+.16,.29,.24),(chest[0],0,chest[2]-.1,.28,.31),(chest[0],0,chest[2]+.1,.20,.27)],jersey,body)
    ball('Collar',(chest[0],-.02,chest[2]+.09),(.21,.23,.1),accent,body)
    limb('Neck',(chest[0],0,chest[2]),head-Vector((0,0,.33)),.13,skin,body)
    ball('SoftChibiHead',head,(.46,.37,.5),skin,body)
    # Tailored hair cap: expose the face, keep a rounded continuous silhouette.
    vs=[];fs=[];rings=10;n=28
    for j in range(rings+1):
        for i in range(n):
            ph=2*math.pi*i/n;front=max(0,-math.sin(ph));theta=(1.85-.7*front)*j/rings
            vs.append(tuple(head+Vector((.475*math.sin(theta)*math.cos(ph),.39*math.sin(theta)*math.sin(ph),.515*math.cos(theta)))))
    for j in range(rings):
        for i in range(n):fs.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    mesh=bpy.data.meshes.new('HairCap');mesh.from_pydata(vs,[],fs);mesh.update();o=bpy.data.objects.new('HairCap',mesh);bpy.context.collection.objects.link(o);finish(o,'HairCap',hair,body)
    for i in range(5):
        x=head.x-.29+i*.14
        tuft=ball('SweptFringe', (x,-.25,head.z+.31-abs(i-2)*.025),(.105,.15,.16),shine if i==1 else hair,body);tuft.rotation_euler[1]=-.4
    if 'pony' in h['style'] or h['gender']=='female':
        ball('PonytailRoot',(head.x-.24,.25,head.z+.1),(.23,.20,.24),hair,body)
        limb('Ponytail',(head.x-.24,.28,head.z+.1),(head.x-.58,.38,head.z-.45),.19,hair,body)
        torus('HairRibbon',(head.x-.24,.28,head.z+.1),.16,.045,accent,body)
    for dx in (-.17,.17):
        ball('Ear',(head.x+dx*2.6,0,head.z-.03),(.08,.10,.13),skin,body)
        ball('EyeWhite',(head.x+dx,-.333,head.z+.035),(.112,.052,.14),white,body)
        ball('Iris',(head.x+dx+.02,-.375,head.z+.025),(.067,.025,.098),iris,body)
        ball('Pupil',(head.x+dx+.02,-.394,head.z+.025),(.032,.014,.065),black,body)
        ball('EyeSparkle',(head.x+dx,-.408,head.z+.068),(.022,.008,.029),white,body)
        limb('Brow',(head.x+dx-.09,-.35,head.z+.22),(head.x+dx+.06,-.35,head.z+.21),.024,hair,body)
        ball('WarmCheek',(head.x+dx*1.4,-.32,head.z-.15),(.07,.025,.036),cheek,body)
    ball('Nose',(head.x+.03,-.38,head.z-.09),(.045,.055,.05),skin,body)
    ball('Smile',(head.x+.04,-.345,head.z-.23),(.072,.028,.035),black,body)
    if h.get('accessory')=='glasses':
        for dx in (-.17,.17):
            ring=torus('Glasses',(head.x+dx,-.408,head.z+.03),.135,.018,black,body);ring.rotation_euler[0]=math.pi/2
        limb('GlassesBridge',(head.x-.04,-.42,head.z+.04),(head.x+.04,-.42,head.z+.04),.015,black,body)
    for sign in (-1,1):
        y=sign*.23
        shoulder=(chest[0],y,chest[2]-.04)
        elbow=(.25,y*1.2,1.25) if pull else (.28,y,.95)
        hand=(.94+(sign+1)*.045,sign*.035,1.18) if pull else (.46,sign*.14,1.0)
        limb('Sleeve',shoulder,Vector(shoulder).lerp(Vector(elbow),.3),.14,jersey,body)
        limb('UpperArm',Vector(shoulder).lerp(Vector(elbow),.18),elbow,.10,skin,body)
        ball('Elbow',elbow,(.105,.105,.105),skin,body);limb('Forearm',elbow,hand,.085,skin,body)
        ball('GrippingHand',hand,(.10,.085,.105),skin,body)
        for f in range(3):ball('CurledFinger',(hand[0]+.025,hand[1]-.058,hand[2]-.05+f*.04),(.065,.027,.02),skin,body)
        hip0=(hip[0],sign*.15,hip[2])
        knee=(-.5 if sign<0 else .33,sign*.20,.52) if pull else (.36,sign*.18,.47)
        ankle=(-.77 if sign<0 else .57,sign*.22,.16) if pull else (.43,sign*.20,.14)
        limb('ShortLeg',hip0,Vector(hip0).lerp(Vector(knee),.5),.16,shorts,root)
        limb('Thigh',Vector(hip0).lerp(Vector(knee),.38),knee,.115,skin,root)
        limb('Shin',knee,ankle,.095,skin,root)
        box('ShoeSole',(ankle[0]+.11,ankle[1]-.02,.065),(.43,.23,.10),white,.045,root)
        box('ShoeUpper',(ankle[0]+.10,ankle[1]-.02,.15),(.39,.22,.15),jersey,.065,root)
        for j in range(3):limb('ShoeLace',(ankle[0]+.04+j*.06,ankle[1]-.1,.23),(ankle[0]+.04+j*.06,ankle[1]+.07,.23),.012,white,root)
    export(h['id']+'-'+pose+'.glb')

def tank():
    reset();root=empty('TankRoot');paint=mat('TankPaint','#ed8f38',.4,.1);trim=mat('TankTrim','#fff0bc',.5,.1)
    rubber=mat('TrackRubber','#253b48',.9);metal=mat('WheelMetal','#6a8390',.45,.65);black=mat('CockpitDark','#142b37',.8);glass=mat('Lamp','#f9f5b9',.28)
    for side in (-1,1):
        # Continuous capsule-shaped track belt, with a real inner cavity.
        ring=[]
        for k in range(40):
            a=2*math.pi*k/40;ring.append((1.04*(1 if math.cos(a)>=0 else -1)+.42*math.cos(a),.53+.42*math.sin(a)))
        vs=[]
        for y in (side*.68-.13,side*.68+.13):
            for inset in (0,.11):
                for x,z in ring:vs.append((x*(1-inset*.5),y,.53+(z-.53)*(1-inset*2)))
        fs=[];n=len(ring)
        for i in range(n):
            j=(i+1)%n
            fs.extend([(i,j,n+j,n+i),(2*n+i,3*n+i,3*n+j,2*n+j),(i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)])
        mesh=bpy.data.meshes.new('TrackBelt');mesh.from_pydata(vs,[],fs);mesh.update();o=bpy.data.objects.new('TrackBelt',mesh);bpy.context.collection.objects.link(o);finish(o,'TrackBelt',rubber,root)
        for x in (-1.04,-.52,0,.52,1.04):
            wheel=ball('RoadWheel',(x,side*.7,.52),(.31,.15,.31),metal,root)
            ball('AxleCap',(x,side*.86,.52),(.105,.025,.105),trim,root)
        for i in range(22):
            a=2*math.pi*i/22;x=(1.04 if math.cos(a)>=0 else -1.04)+.43*math.cos(a);z=.53+.43*math.sin(a)
            pad=box('TrackLink',(x,side*.7,z),(.18,.34,.055),metal,.018,root);pad.rotation_euler[1]=-a-math.pi/2
    loft('SlopedHull',[(0,0,.78,1.36,.65),(0,0,1.0,1.5,.7),(-.12,0,1.27,1.1,.55)],paint,root)
    box('FrontBumper',(1.35,0,.95),(.14,1.35,.16),trim,.04,root)
    for y in (-.43,.43):ball('HeadLamp',(1.1,y,1.15),(.10,.10,.09),glass,root)
    turret=empty('TurretYaw',(0,0,1.3),root)
    loft('RoundedTurret',[(0,0,-.07,.64,.45),(0,0,.22,.65,.44),(0,0,.38,.51,.38)],paint,turret)
    # Open top and dark well; pilot is inserted at runtime into the hatch.
    ball('HatchInterior',(-.22,0,.4),(.32,.29,.04),black,turret)
    torus('HatchRim',(-.22,0,.43),.30,.05,trim,turret)
    empty('PilotAnchor',(-.23,0,.13),turret)
    box('ControlBase',(.02,0,.49),(.12,.26,.08),black,.02,turret)
    limb('Joystick',(.02,0,.49),(.06,0,.66),.025,metal,turret)
    ball('JoystickKnob',(.06,0,.66),(.06,.06,.06),paint,turret)
    gun=empty('BarrelPitch',(.49,0,.22),turret)
    limb('BarrelTube',(0,0,0),(1.15,0,0),.10,trim,gun)
    muzzle=torus('MuzzleRing',(1.18,0,0),.105,.035,metal,gun);muzzle.rotation_euler[1]=math.pi/2
    ball('MuzzleBore',(1.19,0,0),(.014,.085,.085),black,gun)
    for y in (-.48,.48):box('TurretSideStripe',(-.04,y,.13),(.65,.025,.06),trim,.012,turret)
    export('party-tank.glb')

tank()
for h in HEROES:
    athlete(h,'tug');athlete(h,'seated')
print('DUEL_ASSETS_READY',len(list(OUT.glob('*.glb'))))

