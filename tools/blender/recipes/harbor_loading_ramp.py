"""Optional harbor loading jump. Execute in the live Blender via MCP ONLY.

Own scene + library checkpoint; never replaces the user's open blend file.
Game coordinates after glTF export: X = X, Y = Z, Z = -Y.
"""
from pathlib import Path
import bpy, math, json, re
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[3]
OUT=ROOT/'public/assets/world'
PREVIEW=ROOT/'tools/blender/previews/harbor-loading-ramp.png'
CHECKPOINT=ROOT/'_source-assets/world/harbor/harbor-loading-ramp.blend'
for p in [OUT,PREVIEW.parent,CHECKPOINT.parent]:p.mkdir(parents=True,exist_ok=True)
SCENE=bpy.data.scenes.new('Naru Harbor / Air Mail loading ramp')
SCENE['seoul_owned_asset']='harbor-loading-ramp'
bpy.context.window.scene=SCENE
SCENE.unit_settings.system='METRIC';SCENE.unit_settings.scale_length=1

def material(name,color,rough=.7,metal=0):
    m=bpy.data.materials.new('Air Mail / '+name);m.use_nodes=True
    bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    rgb=[((color>>k)&255)/255 for k in (16,8,0)]
    rgb=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    bs.inputs['Base Color'].default_value=(*rgb,1)
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m
M={name:material(name,c,r,mt) for name,c,r,mt in [
    ('deck',0x697D79,.74,.30),('frame',0x324E4E,.65,.45),
    ('edge gold',0xE6B65E,.7,.08),('cream',0xF0DFC0,.78,0),
    ('ink',0x293936,.82,0),('worn steel',0x9BADA5,.62,.4),
    ('rust',0xA76C48,.9,.1),('studio',0xD2D5C9,.9,0),
]}

def mesh(name,vertices,faces,mat):
    me=bpy.data.meshes.new(name);me.from_pydata(vertices,[],faces);me.update()
    ob=bpy.data.objects.new(name,me);SCENE.collection.objects.link(ob);me.materials.append(M[mat]);return ob

def cube(name,loc,size,mat,bevel=.012):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    ob=bpy.context.object;ob.name=name;ob.scale=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);ob.data.materials.append(M[mat])
    if bevel:
        b=ob.modifiers.new('Working edge','BEVEL');b.width=bevel;b.segments=2
        bpy.ops.object.modifier_apply(modifier=b.name)
    return ob

PROFILE=[(-8,0),(-7,.035),(-6,.13),(-4,.49),(-2,.87),(0,1.25)]
WIDTH=4.8
def height(x):
    for (ax,az),(bx,bz) in zip(PROFILE,PROFILE[1:]):
        if x<=bx:return az+(bz-az)*(x-ax)/(bx-ax)
    return PROFILE[-1][1]

# The rendered working deck is the collision surface, including its eased toe.
vertices=[(x,y,z) for x,z in PROFILE for y in [-WIDTH/2,WIDTH/2]]
faces=[(i*2,i*2+2,i*2+3,i*2+1) for i in range(len(PROFILE)-1)]
DECK=mesh('Loading ramp working deck',vertices,faces,'deck')
# Closed ends/sides stop the capsule entering the steel base. No raised rails.
for side in [-1,1]:
    mesh('Loading ramp enclosed side',[(x,side*WIDTH/2,z) for x,z in PROFILE]+[(0,side*WIDTH/2,-.025),(-8,side*WIDTH/2,-.025)], [tuple(range(8))], 'frame')
mesh('Loading ramp back',[(0,-2.4,-.025),(0,2.4,-.025),(0,2.4,1.25),(0,-2.4,1.25)],[(0,1,2,3)],'frame')
mesh('Loading ramp base',[(-8,-2.4,-.025),(0,-2.4,-.025),(0,2.4,-.025),(-8,2.4,-.025)],[(0,1,2,3)],'frame')
for i,((ax,az),(bx,bz)) in enumerate(zip(PROFILE,PROFILE[1:])):
    for side in [-1,1]:
        y=side*(WIDTH/2-.10)
        mesh('Gold flush deck edge',[(ax,y-.07,az+.003),(bx,y-.07,bz+.003),(bx,y+.07,bz+.003),(ax,y+.07,az+.003)],[(0,1,2,3)],'edge gold')
    # Thin transverse seams suggest a reclaimed loading plate, not speed bumps.
    if i>0:
        ob=cube('Plate seam',((ax+bx)/2,0,(az+bz)/2+.002),(.018,4.45,.004),'worn steel',0)
        ob.rotation_euler.y=-math.atan2(bz-az,bx-ax)
for x in [-6,-4,-2]:
    for side in [-1,1]:
        cube('Frame inspection plate',(x,side*2.405,height(x)*.48),(.48,.016,.13),'rust',.007)
        for dx in [-.17,.17]:cube('Recessed frame bolt',(x+dx,side*2.418,height(x)*.48),(.035,.018,.035),'worn steel',.005)
# Large gold chevrons point toward takeoff. All paint is below 5 mm.
for x in [-5.3,-3.2,-1.1]:
    points=[(x-.6,-.7),(x+.12,0),(x-.6,.7),(x-.37,.7),(x+.35,0),(x-.37,-.7)]
    mesh('Launch chevron',[(a,b,height(a)+.005) for a,b in points],[tuple(range(6))],'edge gold')

# A workshop-made sign, beside the approach and outside the truck envelope.
# Front points west toward an approaching eastbound driver.
for yy in [-3.75,-2.65]:cube('Sign leg',(-12,yy,1),(.07,.07,2),'frame')
cube('Air Mail sign board',(-12,-3.2,1.63),(.10,1.8,1.15),'frame',.035)
for yy in [-4.07,-2.33]:cube('Sign gold edge',(-12.06,yy,1.63),(.028,.045,1.12),'edge gold',.007)
def text(word,z,size,mat):
    curve=bpy.data.curves.new('Air Mail lettering','FONT');curve.body=word;curve.align_x='CENTER';curve.align_y='CENTER';curve.size=size;curve.extrude=.0005;curve.resolution_u=2
    ob=bpy.data.objects.new(word,curve);SCENE.collection.objects.link(ob)
    ob.location=(-12.058,-3.2,z)
    # local text X -> -Y; local text Y -> Z; normal -> -X
    from mathutils import Matrix
    ob.rotation_euler=Matrix(((0,0,-1),(-1,0,0),(0,1,0))).to_euler()
    curve.materials.append(M[mat]);bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH')
text('AIR MAIL',1.96,.25,'cream')
text('LOADING JUMP',1.68,.135,'edge gold')
text('35 - 45 km/h',1.42,.128,'cream')
text('OPTIONAL  >',1.20,.115,'edge gold')

assets=list(SCENE.objects)
# Export the same coarse closed working shell as native BVH triangles.
collision=[]
for ob in assets:
    if not ob.name.startswith(('Loading ramp working','Loading ramp enclosed','Loading ramp back','Loading ramp base')):continue
    me=ob.data;me.calc_loop_triangles()
    collision.append({'name':ob.name,'positions':[[v.co.x,v.co.z,-v.co.y] for v in me.vertices], 'indices':[i for tri in me.loop_triangles for i in tri.vertices]})
meta={'id':'harbor-loading-ramp','source':'Original geometry authored, exported and rendered in live Blender through MCP only',
    'profile':PROFILE,'width':WIDTH,'length':8,'height':1.25,'collisionMeshes':collision,
    'collision':[{'name':'Air Mail sign','center':[-12,1.1,3.2],'size':[.15,2.2,1.8]}]}
bpy.ops.object.select_all(action='DESELECT')
for ob in assets:ob.select_set(True)
bpy.context.view_layer.objects.active=DECK;bpy.ops.object.join()
ASSET=bpy.context.object;ASSET.name='Harbor loading ramp and Air Mail sign'
SCENE.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
formats=[i.identifier for i in bpy.ops.export_scene.gltf.get_rna_type().properties['export_format'].enum_items]
if not formats:
    try:bpy.ops.export_scene.gltf(export_format='__inspect_supported_formats__')
    except TypeError as err:formats=re.findall(r"'([A-Z_]+)'",str(err))
bpy.ops.export_scene.gltf(filepath=str(OUT/'harbor-loading-ramp.glb'),check_existing=False,export_format=next(i for i in formats if i.endswith('GLB')),use_active_scene=True,use_selection=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_animations=False)
(OUT/'harbor-loading-ramp.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')

# Studio preview is excluded from the runtime export.
cube('Preview only ground',(-4,0,-.09),(200,200,.12),'studio',0)
world=bpy.data.worlds.new('Air Mail studio');world.use_nodes=True;SCENE.world=world
bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.42,.48,.5,1);bg.inputs[1].default_value=.6
target=Vector((-5,-.3,.6))
data=bpy.data.cameras.new('Air Mail preview');cam=bpy.data.objects.new(data.name,data);SCENE.collection.objects.link(cam)
cam.location=(-18,-18,13);cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();data.type='ORTHO';data.ortho_scale=17;SCENE.camera=cam
for name,loc,power,size in [('key',(-9,-7,12),2100,8),('fill',(3,-2,7),1400,7),('rim',(-3,8,9),1700,7)]:
    d=bpy.data.lights.new('Air Mail '+name,'AREA');d.energy=power;d.size=size
    ob=bpy.data.objects.new(d.name,d);SCENE.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(target-ob.location).to_track_quat('-Z','Y').to_euler()
SCENE.render.resolution_x=1200;SCENE.render.resolution_y=760;SCENE.render.resolution_percentage=100
SCENE.render.image_settings.file_format=next(i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items if i.identifier=='PNG')
SCENE.render.filepath=str(PREVIEW)
bpy.data.libraries.write(str(CHECKPOINT),{SCENE},fake_user=True)
print(json.dumps({'scene':SCENE.name,'export':str(OUT/'harbor-loading-ramp.glb'),'profile':PROFILE,'width':WIDTH,'checkpoint':str(CHECKPOINT)}))
