"""Harbor crate bowling. Execute inside the live Blender through MCP ONLY.

Creates its own scene, exports selected templates and writes a library
checkpoint without saving over the user's open file. Render separately by
calling render_harbor_bowling() through the same MCP connection.
"""
from pathlib import Path
import bpy, math, json, re
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[3]
OUT=ROOT/'public/assets/world'
PREVIEW=ROOT/'tools/blender/previews/harbor-bowling-kit.png'
CHECKPOINT=ROOT/'_source-assets/world/harbor/harbor-bowling-kit.blend'
OUT.mkdir(parents=True,exist_ok=True)
PREVIEW.parent.mkdir(parents=True,exist_ok=True)
CHECKPOINT.parent.mkdir(parents=True,exist_ok=True)
SCENE=bpy.data.scenes.new('Naru Harbor / Crate Club')
SCENE['seoul_owned_asset']='harbor-bowling-kit'
bpy.context.window.scene=SCENE
SCENE.unit_settings.system='METRIC';SCENE.unit_settings.scale_length=1

def mat(name,color,rough=.72,metal=0):
    m=bpy.data.materials.new('Crate Club / '+name);m.use_nodes=True
    bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    rgb=[((color>>k)&255)/255 for k in (16,8,0)]
    linear=[c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in rgb]
    bs.inputs['Base Color'].default_value=(*linear,1)
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m

M={k:mat(k,c,r,mt) for k,c,r,mt in [
    ('honey timber',0xAB7952,.86,0),('timber ends',0x725741,.9,0),
    ('worn grain',0xC89D72,.85,0),('harbor teal',0x477B75,.55,0),
    ('deep teal',0x2D5757,.65,0),('rubber',0x363A36,.9,0),
    ('warm enamel',0xF0DFC0,.5,.12),('banana milk gold',0xE6B65E,.6,0),
    ('brushed iron',0x777B73,.58,.65),('ink',0x293936,.82,0),
]}

def cube(name,loc,size,material,bevel=.008):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object;o.name=name;o.scale=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(M[material])
    if bevel:
        b=o.modifiers.new('Rounded working edges','BEVEL');b.width=bevel;b.segments=2
        bpy.ops.object.modifier_apply(modifier=b.name)
    return o

def text(word,loc,size,material):
    c=bpy.data.curves.new('Crate Club lettering','FONT');c.body=word;c.align_x='CENTER';c.align_y='CENTER';c.size=size;c.extrude=.0006;c.resolution_u=2
    font=Path('C:/Windows/Fonts/malgunbd.ttf')
    if font.exists():c.font=bpy.data.fonts.load(str(font),check_existing=True)
    o=bpy.data.objects.new('Lettering '+word,c);SCENE.collection.objects.link(o)
    o.location=loc;o.rotation_euler=(math.pi/2,0,0)
    o.data.materials.append(M[material]);bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.convert(target='MESH');return bpy.context.object

def fish(cx,front,z,scale=1):
    # Flat enamel badge, with a cut-tail silhouette and a single dark eye.
    verts=[(-.12,0),(-.07,.055),(.045,.055),(.1,.018),(.17,.065),(.17,-.065),(.1,-.018),(.045,-.055),(-.07,-.055)]
    me=bpy.data.meshes.new('Naru fish badge');me.from_pydata([(cx+a*scale,front,z+b*scale) for a,b in verts],[],[list(range(len(verts)))])
    o=bpy.data.objects.new('Naru fish badge',me);SCENE.collection.objects.link(o);me.materials.append(M['banana milk gold'])
    cube('Fish eye',(cx-.064*scale,front-.001,z+.012*scale),(.012*scale,.003,.012*scale),'ink',.002)

def join_template(name,before):
    objects=[o for o in SCENE.objects if o not in before and o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join()
    o=bpy.context.object;o.name=name
    SCENE.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    return o

before=set(SCENE.objects)
for xx in [-.276,.276]:
    for yy in [-.176,.176]:cube('Crate rounded corner',(xx,yy,.18),(.048,.048,.36),'timber ends')
for zz in [.085,.205,.325]:
    for yy in [-.184,.184]:cube('Open wooden long slat',(0,yy,zz),(.60,.032,.07),'honey timber' if zz<.3 else 'worn grain')
    for xx in [-.284,.284]:cube('Open wooden end slat',(xx,0,zz),(.032,.35,.07),'honey timber')
for yy in [-.125,0,.125]:cube('Crate bottom board',(0,yy,.022),(.57,.105,.044),'timber ends')
for xx in [-.29,.29]:
    for yy in [-.19,.19]:cube('Rubber corner shoe',(xx,yy,.026),(.045,.045,.052),'rubber',.006)
cube('Empty cargo label',(0,-.204,.205),(.25,.008,.092),'warm enamel',.004)
text('EMPTY',(0,-.210,.207),.046,'ink')
for yy in [-.201,.201]:
    for xx in [-.27,.27]:
        for zz in [.082,.324]:cube('Recessed nail',(xx,yy,zz),(.012,.004,.012),'brushed iron',.003)
CRATE=join_template('bowling_crate',before)

before=set(SCENE.objects)
for xx in [-.197,.197]:
    for yy in [-.127,.127]:cube('Fish crate upright',(xx,yy,.40),(.046,.046,.8),'deep teal',.007)
for zz in [.075,.225,.425,.575,.745]:
    for yy in [-.138,.138]:cube('Fish crate ventilated slat',(0,yy,zz),(.44,.024,.085),'harbor teal',.006)
    for xx in [-.208,.208]:cube('Fish crate side slat',(xx,0,zz),(.024,.252,.085),'harbor teal',.006)
for zz in [.025,.39,.78]:cube('Fish crate reinforced rim',(0,0,zz),(.44,.3,.04),'deep teal',.007)
cube('Fish enamel badge',(0,-.157,.58),(.32,.012,.16),'warm enamel',.01)
fish(-.02,-.166,.585,.68)
text('NARU',(0,-.158,.24),.062,'warm enamel')
for xx in [-.18,.18]:cube('Fish crate worn corner',(xx,-.154,.735),(.038,.006,.026),'banana milk gold',.003)
PIN=join_template('bowling_pin',before)

before=set(SCENE.objects)
for xx in [-.53,.53]:
    for yy in [-.23,.23]:
        foot=cube('Club stand leg',(xx,yy,.48),(.055,.06,.97),'timber ends',.006)
        foot.rotation_euler.x=math.radians(-9 if yy>0 else 9)
cube('Club sign board',(0,0,1.06),(1.4,.085,.82),'deep teal',.025)
for zz in [.67,1.45]:cube('Sign frame',(0,-.057,zz),(1.4,.055,.06),'honey timber',.009)
for xx in [-.67,.67]:cube('Sign frame side',(xx,-.057,1.06),(.06,.055,.8),'honey timber',.009)
text('상자 볼링',(0,-.053,1.27),.155,'warm enamel')
text('NARU CRATE CLUB',(0,-.054,1.05),.089,'banana milk gold')
text('2 THROWS / 6 CRATES',(0,-.054,.86),.063,'warm enamel')
cube('Reset button plate',(0,-.15,.57),(.40,.26,.07),'honey timber',.01)
cube('Reset gold button',(0,-.19,.625),(.16,.11,.04),'banana milk gold',.01)
SIGN=join_template('bowling_sign',before)

templates=[CRATE,PIN,SIGN]
meta={'id':'harbor-bowling-kit','source':'Original geometry authored in live Blender through MCP only','templates':{}}
for o in templates:
    points=[o.matrix_world@Vector(v) for v in o.bound_box]
    lo=[min(p[i] for p in points) for i in range(3)];hi=[max(p[i] for p in points) for i in range(3)]
    meta['templates'][o.name]={'size':[hi[0]-lo[0],hi[2]-lo[2],hi[1]-lo[1]],'floor':lo[2]}
bpy.ops.object.select_all(action='DESELECT')
for o in templates:o.select_set(True)
exporter=bpy.ops.export_scene.gltf.get_rna_type()
formats=[i.identifier for i in exporter.properties['export_format'].enum_items]
if not formats:
    try:bpy.ops.export_scene.gltf(export_format='__inspect_supported_formats__')
    except TypeError as error:formats=re.findall(r"'([A-Z_]+)'",str(error))
fmt=next(i for i in formats if i.endswith('GLB'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'harbor-bowling-kit.glb'),check_existing=False,export_format=fmt,use_active_scene=True,use_selection=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_animations=False)
(OUT/'harbor-bowling-kit.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')

# Arrange a preview after export; the asset itself contains base-centred templates.
CRATE.location=(-1.20,-.74,0);CRATE.rotation_euler.z=-.2
PIN.location=(.15,-.15,0)
for i,(xx,yy) in enumerate([(.72,.04),(.58,.63),(1.28,.26),(1.15,.85),(1.86,.49)]):
    o=PIN.copy();o.data=PIN.data;SCENE.collection.objects.link(o);o.name='Preview only fish crate '+str(i);o.location=(xx,yy,0)
SIGN.location=(-1.35,.88,0)
floor=cube('Preview only studio floor',(0,0,-.07),(200,200,.12),'warm enamel',0)
world=bpy.data.worlds.new('Crate Club studio');world.use_nodes=True
bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.42,.48,.5,1);bg.inputs[1].default_value=.55;SCENE.world=world
camdata=bpy.data.cameras.new('Crate Club preview');cam=bpy.data.objects.new(camdata.name,camdata);SCENE.collection.objects.link(cam)
cam.location=(4,-7,4);target=Vector((.0,.3,.55));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camdata.type='ORTHO';camdata.ortho_scale=4.9;SCENE.camera=cam
for name,loc,power,size in [('key',(-3,-4,6),700,4),('fill',(4,-1,3),380,4),('rim',(1,5,5),600,3)]:
    d=bpy.data.lights.new('Crate Club '+name,'AREA');d.energy=power;d.size=size
    o=bpy.data.objects.new(d.name,d);SCENE.collection.objects.link(o);o.location=loc;o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
SCENE.render.resolution_x=1000;SCENE.render.resolution_y=800;SCENE.render.resolution_percentage=100
SCENE.render.image_settings.file_format=next(i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items if i.identifier=='PNG')
SCENE.render.filepath=str(PREVIEW)
bpy.data.libraries.write(str(CHECKPOINT),{SCENE},fake_user=True)

def render_harbor_bowling():
    bpy.context.window.scene=SCENE
    bpy.ops.render.render(write_still=True,scene=SCENE.name)
    print('Preview saved:',str(PREVIEW))

print(json.dumps({'scene':SCENE.name,'export':str(OUT/'harbor-bowling-kit.glb'),'templates':meta['templates'],'checkpoint':str(CHECKPOINT)}))
