"""Cat's Cut: a complete foot-only pocket courtyard. Live Blender MCP ONLY.

Game coordinate helpers use X right, Y up, Z forward. The export converts
Blender Z-up to glTF Y-up. Own scene/checkpoint; never saves the open file.
"""
from pathlib import Path
import bpy, math, json, re
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[3]
OUT=ROOT/'public/assets/world';PREVIEW=ROOT/'tools/blender/previews/harbor-courtyard.png'
CHECKPOINT=ROOT/'_source-assets/world/harbor/harbor-courtyard.blend'
for p in [OUT,PREVIEW.parent,CHECKPOINT.parent]:p.mkdir(parents=True,exist_ok=True)
SCENE=bpy.data.scenes.new("Naru Harbor / Cat's Cut")
SCENE['seoul_owned_asset']='harbor-courtyard';bpy.context.window.scene=SCENE
SCENE.unit_settings.system='METRIC';SCENE.unit_settings.scale_length=1
def xyz(p):return (p[0],-p[2],p[1])
def mat(name,color,rough=.8,metal=0,glow=0):
    m=bpy.data.materials.new("Cat's Cut / "+name);m.use_nodes=True
    bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    rgb=[((color>>k)&255)/255 for k in (16,8,0)]
    lin=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    bs.inputs['Base Color'].default_value=(*lin,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    if glow:bs.inputs['Emission Color'].default_value=(*lin,1);bs.inputs['Emission Strength'].default_value=glow
    return m
M={n:mat(n,c,r,mt,g) for n,c,r,mt,g in [
    ('lime plaster',0xE6D9B7,.92,0,0),('brick',0xB77960,.94,0,0),
    ('paving',0xB5AD94,.95,0,0),('stone edge',0x787D6E,.91,0,0),
    ('deep teal',0x315C57,.68,.08,0),('sea glass',0x7EB6A5,.63,0,0),
    ('honey timber',0xA77B50,.84,0,0),('warm cream',0xF5E3BA,.82,0,0),
    ('pink enamel',0xDC8F84,.64,.05,0),('leaf green',0x4D7760,.87,0,0),
    ('light leaves',0x91AB71,.9,0,0),('ink',0x253D38,.83,0,0),
    ('lantern',0xFFD287,.6,0,.35),('ginger',0xC38A51,.9,0,0),
    ('tabby',0x8A5C3C,.92,0,0),('steel',0x8D9C94,.57,.65,0),
]}
COLLISION=[];COLLISION_MESHES=[]
def box(name,p,size,material,bevel=.02,solid=False):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(p));o=bpy.context.object;o.name=name;o.scale=(size[0],size[2],size[1])
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(M[material])
    if bevel:
        b=o.modifiers.new('Soft working edge','BEVEL');b.width=bevel;b.segments=2;bpy.ops.object.modifier_apply(modifier=b.name)
    if solid:COLLISION.append({'name':name,'center':p,'size':size})
    return o
def mesh(name,verts,faces,material,solid=False):
    me=bpy.data.meshes.new(name);me.from_pydata([xyz(p) for p in verts],[],faces);me.update()
    o=bpy.data.objects.new(name,me);SCENE.collection.objects.link(o);me.materials.append(M[material])
    if solid:
        me.calc_loop_triangles();COLLISION_MESHES.append({'name':name,'positions':verts,'indices':[i for t in me.loop_triangles for i in t.vertices]})
    return o
def ellipsoid(name,p,size,material,segments=12,rings=6):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,radius=1,location=xyz(p))
    o=bpy.context.object;o.name=name;o.scale=(size[0],size[2],size[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(M[material]);return o
def tube(name,points,radius,material):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=2;c.bevel_depth=radius;c.bevel_resolution=1
    s=c.splines.new('POLY');s.points.add(len(points)-1)
    for v,p in zip(s.points,points):v.co=(*xyz(p),1)
    o=bpy.data.objects.new(name,c);SCENE.collection.objects.link(o);c.materials.append(M[material])
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH');return bpy.context.object
def text(word,p,size,material,angle=0):
    c=bpy.data.curves.new('Courtyard lettering','FONT');c.body=word;c.align_x='CENTER';c.align_y='CENTER';c.size=size;c.extrude=.001;c.resolution_u=2
    font=Path('C:/Windows/Fonts/malgunbd.ttf')
    if font.exists():c.font=bpy.data.fonts.load(str(font),check_existing=True)
    o=bpy.data.objects.new(word,c);SCENE.collection.objects.link(o);o.location=xyz(p);o.rotation_euler=(math.pi/2,0,angle);c.materials.append(M[material])
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH');return bpy.context.object
def join(name,objects,pivot=(0,0,0)):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    if len(objects)>1:bpy.ops.object.join()
    o=bpy.context.object;o.name=name
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    SCENE.cursor.location=xyz(pivot);bpy.ops.object.origin_set(type='ORIGIN_CURSOR');return o
def fish(name,x,z,angle=0):
    pts=[(-.24,0),(-.10,.13),(.14,.13),(.26,.04),(.40,.18),(.40,-.18),(.26,-.04),(.14,-.13),(-.10,-.13)]
    ca,sa=math.cos(angle),math.sin(angle)
    o=mesh(name,[(x+a*ca-b*sa,.013,z+a*sa+b*ca) for a,b in pts],[tuple(range(9))],'deep teal')
    return o

# A continuous walking surface; tile seams are visual rather than capsule bumps.
box('Courtyard continuous foundation',(0,-.8,.25),(10,1.6,13.5),'stone edge',.025,True)
box('Courtyard walking surface',(0,-.015,.25),(9.94,.03,13.44),'paving',0)
box('Dumpling gate threshold apron',(3.8,-.06,7.8),(5,.12,1.6),'paving',.008,True)
for i in range(10):
    for j in range(14):
        if (i+j)%4==0:
            box('Reclaimed pale paving',(-4.5+i,.003,-6+j),(.94,.006,.94),'lime plaster',.005)
for x in [-3,-1,1,3]:box('Paving longitudinal joint',(x,.006,.25),(.018,.006,13.2),'stone edge',0)
for z in [-5,-3,-1,1,3,5]:box('Paving transverse joint',(0,.006,z),(9.7,.006,.018),'stone edge',0)
# The approach is a shallow continuous slope with a clear pedestrian throat.
verts=[(x,y,z) for y,z in [(-1.7,-14.5),(-1.45,-12.5),(0,-6.5)] for x in [-3.5,-1.5]]
mesh('Garden approach slope',verts,[(0,2,3,1),(2,4,5,3)],'paving',True)
for side in [-3.55,-1.45]:
    mesh('Approach stone edge',[(side-.05,-1.45,-12.5),(side+.05,-1.45,-12.5),(side+.05,.015,-6.5),(side-.05,.015,-6.5)],[(0,1,2,3)],'deep teal')
for z in [-11.3,-9.7,-8.1]:
    y=-1.45+(z+12.5)/6*1.45+.009
    box('Approach cream tread cue',(-2.5,y,z),(1.7,.008,.04),'warm cream',0)

# Walls make the courtyard legible and prevent trucks driving around the gates.
for x in [-5,5]:
    box('Courtyard side garden wall',(x,.6,.25),(.30,1.2,13.5),'lime plaster',.025,True)
    box('Wall warm brick coping',(x,1.25,.25),(.36,.12,13.5),'brick',.02)
    for z in [-5,-3,-1,1,3,5]:box('Brick wall foot',(x,.16,z),(.32,.32,1.85),'brick',.01)
for gate,z in [(-2.5,-6.5),(3,7)]:
    for a,b in [(-5,gate-.675),(gate+.675,5)]:
        box('Gate return wall',((a+b)/2,.6,z),(b-a,1.2,.30),'lime plaster',.02,True)
        box('Gate return coping',((a+b)/2,1.25,z),(b-a+.03,.12,.37),'brick',.018)
    for x in [gate-.90,gate+.90]:
        box('Pedestrian gate pier',(x,1.2,z),(.45,2.4,.48),'deep teal',.025,True)
        box('Gate pier stone shoe',(x,.16,z),(.53,.32,.56),'stone edge',.02)
    box('Gate lintel',(gate,2.4,z),(2.25,.4,.55),'honey timber',.04,True)
    # Enamel fish markers and human-scale signage, readable from both ends.
    box('Cats Cut enamel gate plaque',(gate,2.49,z+(.29 if z>0 else -.29)),(1.65,.33,.035),'deep teal',.025)
    if z>0:
        text("CAT'S CUT",(gate,2.50,z+.315),.16,'warm cream')
    else:
        t=text("CAT'S CUT",(gate,2.50,z-.315),.16,'warm cream');t.rotation_euler.z=math.pi
    # A short row of visible edge stones signals the width; no hidden barrier.
    for x in [gate-1.5,gate+1.5]:box('Gate flower pot',(x,.23,z),(.58,.46,.58),'brick',.055,True)

# A small independent toast frontage, not a replacement for the delivery roster.
box('Daldal Toast kiosk',(-3.25,1.1,-3.1),(2.45,2.2,1.65),'deep teal',.035,True)
box('Toast window recess',(-3.25,1.29,-2.255),(1.94,1.15,.035),'ink',.015)
for x in [-4.27,-2.23]:box('Toast window cream stile',(x,1.35,-2.22),(.09,1.5,.10),'warm cream',.008)
box('Toast steel counter',(-3.25,.95,-2.08),(2.23,.1,.48),'steel',.012)
box('Toast timber sign',(-3.25,2.18,-2.17),(2.63,.47,.12),'honey timber',.015)
text('달달 토스트',(-3.25,2.25,-2.097),.21,'warm cream')
text('DALDAL TOAST',(-3.25,2.06,-2.097),.10,'warm cream')
for i in range(8):box('Striped toast awning',(-4.39+i*.326,2.48,-2.10),(.325,.1,1.2),'pink enamel' if i%2==0 else 'warm cream',.008)
box('Awning scalloped valance',(-3.25,2.34,-1.49),(2.62,.27,.045),'pink enamel',.018)
for x in [-4.30,-3.95,-3.60,-3.25,-2.90,-2.55,-2.20]:
    ellipsoid('Awning cream scallop',(x,2.20,-1.48),(.11,.08,.027),'warm cream')
box('Toast tray',(-3.25,1.023,-2.04),(.86,.04,.30),'warm cream',.025)
for x in [-3.50,-3.22,-2.94]:
    o=box('Golden toast slice',(x,1.11,-2.04),(.22,.14,.18),'ginger',.035)
    box('Toast filling',(x,1.13,-1.942),(.19,.024,.009),'leaf green',.005)
text('BACK IN A PURR',(-3.25,.61,-2.258),.115,'warm cream')

# Planters and a little timber pergola frame the bend without narrowing it.
for x,z,w,d in [(-3.4,3.4,2.4,2.0),(3.65,-3.5,1.5,2.7),(-3.7,-.5,1.4,1.4),(1.1,5.3,1.5,1.1)]:
    box('Garden planter',(x,.23,z),(w,.46,d),'brick',.045,True)
    box('Dark planter soil',(x,.47,z),(w-.12,.05,d-.12),'ink',.01)
    for k in range(7):
        a=k*2.399;px=x+math.cos(a)*w*.32;pz=z+math.sin(a)*d*.30
        ellipsoid('Broad garden leaf',(px,.68+(k%3)*.14,pz),(.28,.17,.18),'leaf green' if k%2 else 'light leaves')
        if k%3==0:ellipsoid('Cream garden blossom',(px,.86+(k%3)*.14,pz),(.09,.065,.09),'warm cream',8,4)
for x,z in [(-4.4,-.9),(-4.4,5.0),(.2,-.9),(.2,4.2)]:
    box('Pergola upright',(x,1.45,z),(.12,2.9,.12),'honey timber',.012)
for x in [-4.4,.2]:box('Pergola side beam',(x,2.93,2.0),(.16,.18,6.4),'honey timber',.015)
for z in [-1.0,.1,1.2,2.3,3.4,4.5,5.1]:box('Pergola cross batten',(-1.8,3.02,z),(5.6,.10,.10),'honey timber',.01)
# A partial cloth roof leaves the entry and the cat visible from the chase view.
mesh('Patched shade cloth',[(-4.35,2.94,.1),(-1.0,2.88,.1),(-1.0,2.92,2.6),(-4.35,3.0,2.6)],[(0,1,2,3)],'sea glass')
for i in range(13):
    x=-4.1+i*.37;z=4.7+.15*math.sin(i*.5)
    ellipsoid('Pergola ivy',(x,2.89,z),(.28,.10,.24),'leaf green' if i%2 else 'light leaves')

# Overhead sagged festoon, faceted paper lanterns, and tiny fluttering fish flags.
wire=[(-4.3+i*.72,2.85-.3*math.sin(i/12*math.pi),-4.9+i*.82) for i in range(13)]
tube('Lantern festoon cable',wire,.012,'ink')
for i in [1,3,5,7,9,11]:
    x,y,z=wire[i];tube('Lantern cord',[(x,y,z),(x,y-.20,z)],.009,'ink')
    ellipsoid('Paper lantern',(x,y-.40,z),(.18,.25,.18),'lantern' if i%4==1 else 'pink enamel')
    for yy in [y-.63,y-.16]:box('Lantern teal cap',(x,yy,z),(.18,.04,.18),'deep teal',.012)
    for a in [0,math.pi/2]:
        tube('Lantern rib',[(x+math.cos(a)*.17,y-.59,z+math.sin(a)*.17),(x+math.cos(a)*.18,y-.40,z+math.sin(a)*.18),(x+math.cos(a)*.17,y-.21,z+math.sin(a)*.17)],.005,'warm cream')
for i in range(5):
    x=-3.7+i*.75;z=5.5
    mesh('Fish-shaped laundry flag',[(x,2.7,z),(x+.50,2.68,z),(x+.38,2.22,z),(x+.20,2.38,z),(x+.04,2.22,z)],[(0,1,2,3,4)],'sea glass' if i%2 else 'pink enamel')
tube('Fish laundry line',[(-4.4,2.76,5.5),(.4,2.70,5.5)],.01,'ink')

# Fish tiles lead around the stall and planter to the second gate.
for x,z,a in [(-2.5,-5.6,math.pi/2),(-.7,-4.6,.7),(.3,-3.2,1.1),(.7,-1.8,1.3),(1.2,-.2,1.0),(1.9,1.3,1.2),(2.7,2.9,1.3),(3,4.3,math.pi/2),(3,5.7,math.pi/2)]:fish('Glazed fish trail',x,z,a)

# Cat's bench, bowl, and a note from the toast vendor.
for x in [-2.4,-.6]:box('Bench leg',(x,.25,1),(.12,.5,.66),'deep teal',.015,True)
box('Cat bench seat',(-1.5,.52,1),(2.5,.12,.85),'honey timber',.02,True)
for z in [.73,1,1.27]:box('Bench slat',(-1.5,.59,z),(2.5,.055,.23),'honey timber',.01)
ellipsoid('Cat curled body',(-1.6,.90,1),(.65,.33,.34),'ginger',16,8)
ellipsoid('Cat white chest',(-1.10,.88,.99),(.25,.25,.30),'warm cream')
for z in [.79,1.22]:ellipsoid('Cat tucked paw',(-.88,.72,z),(.24,.10,.12),'warm cream')
for x in [-1.95,-1.63,-1.34]:ellipsoid('Cat tabby back stripe',(x,1.17,1),(.08,.032,.25),'tabby')
before=set(SCENE.objects)
ellipsoid('Cat round head',(-.81,1.12,1),(.30,.30,.28),'ginger',16,8)
for z in [.81,1.19]:
    mesh('Cat pointed ear',[(-.95,1.27,z-.09),(-.93,1.58,z),(-.67,1.32,z+.08),(-.70,1.25,z)],[(0,1,2),(0,2,3)],'ginger')
    mesh('Cat pink inner ear',[(-.916,1.31,z-.05),(-.905,1.50,z),(-.714,1.34,z+.045)],[(0,1,2)],'pink enamel')
for z in [.86,1.14]:
    ellipsoid('Cat cream muzzle',(-.55,1.03,z),(.095,.09,.10),'warm cream')
    tube('Cat sleepy smile eye',[(-.545,1.19,z-.045),(-.526,1.21,z),(-.545,1.19,z+.045)],.014,'ink')
ellipsoid('Cat nose',(-.453,1.08,1),(.025,.026,.037),'pink enamel',8,4)
for side in [-1,1]:
    for dy in [-.035,.025]:tube('Cat whisker',[(-.51,1.03+dy,1+side*.12),(-.43,1.05+dy,1+side*.32)],.007,'warm cream')
HEAD=join('courtyard_cat_head',[o for o in SCENE.objects if o not in before],(-.81,1.12,1))
before=set(SCENE.objects)
tube('Cat curled tail',[(-2.1,.85,1.1),(-2.35,.85,1.3),(-2.55,1.0,1.5),(-2.48,1.24,1.58),(-2.26,1.28,1.54)],.08,'ginger')
TAIL=join('courtyard_cat_tail',[o for o in SCENE.objects if o not in before],(-2.1,.85,1.1))
box('Cat bench collision',(-1.5,.85,1),(2.6,.60,.9),'honey timber',0,True).hide_render=True
ellipsoid('Cat water bowl',(-.15,.08,1.4),(.22,.10,.22),'sea glass')
box('Resident cat note',(-1.5,.30,1.44),(1.9,.29,.025),'deep teal',.015)
text('CHAIRMAN MACKEREL',(-1.5,.34,1.458),.09,'warm cream')
text('NO TOLL. ONE PAT.',(-1.5,.21,1.458),.08,'warm cream')

before=set(SCENE.objects)
heart=[]
for i in range(32):
    a=2*math.pi*i/32;heart.append((16*math.sin(a)**3/100,1.84+(13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a))/100,1))
HEART=mesh('courtyard_purr_heart',[(x-.65,y,z) for x,y,z in heart],[tuple(range(32))],'pink enamel')
SCENE.cursor.location=xyz((-.65,1.84,1));bpy.context.view_layer.objects.active=HEART
bpy.ops.object.select_all(action='DESELECT');HEART.select_set(True);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

# Chime is separate so the breeze and a pet can make it sway.
before=set(SCENE.objects)
tube('Chime hanger',[(.5,2.85,2.8),(.5,2.35,2.8)],.012,'ink')
ellipsoid('Fish wind chime',(.5,2.25,2.8),(.22,.11,.07),'sea glass')
mesh('Chime fish tail',[(.7,2.25,2.8),(.87,2.37,2.8),(.87,2.13,2.8)],[(0,1,2)],'sea glass')
tube('Chime ribbon',[(.5,2.15,2.8),(.53,1.92,2.8),(.48,1.78,2.8)],.023,'pink enamel')
CHIME=join('courtyard_fish_chime',[o for o in SCENE.objects if o not in before],(.5,2.85,2.8))

# Do not export the invisible simplified cat collider as visible geometry.
static=[o for o in SCENE.objects if o.type=='MESH' and o not in [HEAD,TAIL,HEART,CHIME] and not o.hide_render]
STATIC=join('courtyard_architecture',static)
assets=[STATIC,HEAD,TAIL,HEART,CHIME]
meta={'id':'harbor-courtyard','source':'Original geometry modelled, exported and rendered in live Blender through MCP only',
    'gateWidth':1.35,'gateHeight':2.2,'collision':COLLISION,'collisionMeshes':COLLISION_MESHES,
    'animatedNodes':{'head':HEAD.name,'tail':TAIL.name,'heart':HEART.name,'chime':CHIME.name}}
(OUT/'harbor-courtyard.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
bpy.ops.object.select_all(action='DESELECT')
for o in assets:o.select_set(True)
formats=[i.identifier for i in bpy.ops.export_scene.gltf.get_rna_type().properties['export_format'].enum_items]
if not formats:
    try:bpy.ops.export_scene.gltf(export_format='__inspect_supported_formats__')
    except TypeError as e:formats=re.findall(r"'([A-Z_]+)'",str(e))
bpy.ops.export_scene.gltf(filepath=str(OUT/'harbor-courtyard.glb'),check_existing=False,export_format=next(i for i in formats if i.endswith('GLB')),use_active_scene=True,use_selection=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_animations=False)

# Hero preview of the complete kit, excluded from the glTF export.
box('Preview only studio ground',(0,-1.58,0),(200,.1,200),'lime plaster',0)
world=bpy.data.worlds.new("Cat's Cut studio");world.use_nodes=True;SCENE.world=world
bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.38,.46,.48,1);bg.inputs[1].default_value=.6
target=Vector(xyz((0,.6,-1.8)))
data=bpy.data.cameras.new("Cat's Cut preview");cam=bpy.data.objects.new(data.name,data);SCENE.collection.objects.link(cam)
cam.location=xyz((18,21,23));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();data.type='ORTHO';data.ortho_scale=24;SCENE.camera=cam
for name,p,power,size in [('key',(-7,15,4),2600,9),('fill',(10,9,1),1900,8),('rim',(-3,11,-12),2200,8)]:
    d=bpy.data.lights.new('Courtyard '+name,'AREA');d.energy=power;d.size=size
    o=bpy.data.objects.new(d.name,d);SCENE.collection.objects.link(o);o.location=xyz(p);o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
SCENE.render.resolution_x=1200;SCENE.render.resolution_y=1000;SCENE.render.resolution_percentage=100
SCENE.render.image_settings.file_format=next(i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items if i.identifier=='PNG')
SCENE.render.filepath=str(PREVIEW);bpy.data.libraries.write(str(CHECKPOINT),{SCENE},fake_user=True)
print(json.dumps({'scene':SCENE.name,'glb':str(OUT/'harbor-courtyard.glb'),'colliders':len(COLLISION),'animatedNodes':meta['animatedNodes'],'checkpoint':str(CHECKPOINT)}))
