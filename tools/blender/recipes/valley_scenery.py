"""Live-MCP safe scenery kit: creates new scenes; never clears the user's file.

Metres, Z up in Blender, Y up / +Z front in GLB. Rebuild by running this
file with Blender's Python API. Each asset exports its own GLB, sidecar and
PNG. The checkpoint contains only these four newly authored scenes.
"""
from pathlib import Path
import math
import json
import random
import re
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'public/assets/world'
PREVIEWS = ROOT / 'tools/blender/previews'
CHECKPOINT = ROOT / '_source-assets/world/valley/valley-scenery.blend'
OUT.mkdir(parents=True, exist_ok=True)
PREVIEWS.mkdir(parents=True, exist_ok=True)
CHECKPOINT.parent.mkdir(parents=True, exist_ok=True)

def linear(c):
    return c / 12.92 if c <= .04045 else ((c+.055)/1.055)**2.4

def material(name, hexcode, roughness=.85, metal=0):
    m = bpy.data.materials.new('valley / '+name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = tuple(linear(((hexcode >> k) & 255)/255) for k in (16,8,0)) + (1,)
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metal
    return m

M = {key:material(key, color, rough, metal) for key,color,rough,metal in [
    ('bark',0x795845,.95,0),('bark light',0xA27953,.9,0),
    ('pine shade',0x385B42,.95,0),('pine',0x58754D,.95,0),('pine tips',0x7B8D56,.93,0),
    ('stone',0x929187,.98,0),('stone shade',0x687775,.97,0),('stone warm',0xB1A68C,.96,0),
    ('timber',0x876A4C,.85,0),('timber wear',0xB39870,.9,0),('roof',0x52776B,.68,.12),
    ('dark iron',0x3C4C4C,.65,.65),('cream enamel',0xF1DEAF,.5,.12),('teal enamel',0x47756D,.55,.2),
    ('terracotta',0xB77856,.9,0),('soil',0x40382D,1,0),('orange fruit',0xDBAB47,.72,0),
]}

def assign(o, key):
    o.data.materials.append(M[key]); return o

def cube(name, loc, size, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o=bpy.context.object; o.name=name; o.scale=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    assign(o,mat)
    if bevel:
        mod=o.modifiers.new('soft handmade edges','BEVEL'); mod.width=bevel; mod.segments=1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o

def ico(name,loc,scale,mat,seed=1,subdivisions=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions,radius=1,location=loc)
    o=bpy.context.object;o.name=name;rng=random.Random(seed)
    for v in o.data.vertices:
        v.co *= rng.uniform(.86,1.12)
    o.scale=scale; assign(o,mat)
    return o

def beam(name,a,b,radius,mat,vertices=7):
    delta=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=radius,radius2=radius*.76,depth=delta.length,location=(Vector(a)+Vector(b))*.5)
    o=bpy.context.object;o.name=name;o.rotation_euler=delta.to_track_quat('Z','Y').to_euler();assign(o,mat);return o

def text(name,word,loc,size,mat):
    data=bpy.data.curves.new(name,'FONT');data.body=word;data.align_x='CENTER';data.align_y='CENTER';data.size=size;data.extrude=.002;data.resolution_u=2
    font=Path('C:/Windows/Fonts/malgun.ttf')
    if font.exists(): data.font=bpy.data.fonts.load(str(font),check_existing=True)
    o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(math.pi/2,0,0)
    assign(o,mat);bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o.select_set(False);return o

def pine():
    rng=random.Random(442)
    trunk=[(0,0,0),(.10,.03,1.7),(.20,-.08,3.6),(.38,-.13,5.3),(.12,-.10,7.4),(.32,-.08,8.7)]
    for i in range(len(trunk)-1):beam('curving red-pine trunk',trunk[i],trunk[i+1],.30-i*.045,'bark',9)
    for i in range(6):
        a=i*math.tau/6;beam('flared root',(0,0,.22),(math.cos(a)*.68,math.sin(a)*.68,.035),.16,'bark',6)
    for i in range(11):
        a=i*2.4;r=1.25 if i<7 else .75;z=4.2+i*.34
        end=(math.cos(a)*r,math.sin(a)*r,z+.6)
        beam('crooked crown branch',(.2,-.1,z-.35),end,.095-i*.004,'bark light',6)
        # Flattened irregular needle clouds, with gaps and an asymmetric crown.
        ico('needle cloud',end,(1.25+rng.random()*.35,1.05+rng.random()*.28,.60+rng.random()*.2),['pine shade','pine','pine tips'][i%3],i+52)
    ico('upper crown',(.25,-.1,8.15),(1.12,1.0,.8),'pine',95)
    return []

def rocks():
    boxes=[]
    for i,(loc,size,mat) in enumerate([
        ((-1.35,.15,.7),(1.55,1.12,.92),'stone'),((.7,.4,.52),(1.0,1.05,.74),'stone shade'),((1.72,-.45,.32),(.66,.75,.46),'stone warm')]):
        o=ico('rounded river boulder',loc,size,mat,i+81,2);o.rotation_euler=(.1*i,.2*i,i*.4)
        boxes.append({'name':'river stone','center':[loc[0],loc[2],-loc[1]],'size':[size[0]*1.55,size[2]*1.4,size[1]*1.55]})
    for i in range(6):
        a=i*2.39;ico('small bank stone',(math.cos(a)*2.3,math.sin(a)*1.3,.12),(.32,.28,.18),'stone warm',i+300)
    return boxes

def shelter():
    boxes=[]
    for x in [-3,3]:
        for y in [-1.4,1.4]:
            cube('shelter timber post',(x,y,1.55),(.18,.18,3.1),'timber',.025)
            boxes.append({'name':'shelter post','center':[x,1.55,-y],'size':[.18,3.1,.18]})
        beam('angled roof brace',(x,1.4,2.1),(x, .7,2.95),.065,'timber wear')
    for y in [-1.4,1.4]:cube('long roof beam',(0,y,2.94),(6.4,.16,.22),'timber')
    for x in [-3,0,3]:cube('cross beam',(x,0,3.03),(.14,3.65,.16),'timber wear')
    # Curved green roof, open underside, individual shallow ribs.
    verts=[];faces=[]
    for j in range(7):
        y=-2+j*4/6;z=3.24+.40*(1-(y/2)**2)
        for x in [-3.6,3.6]:verts.append((x,y,z))
        if j: k=j*2;faces.append((k-2,k-1,k+1,k))
    geo=bpy.data.meshes.new('curved tin canopy');geo.from_pydata(verts,[],faces);geo.update()
    o=bpy.data.objects.new('green shelter roof',geo);bpy.context.collection.objects.link(o);assign(o,'roof')
    for x in [i*.3 for i in range(-11,12)]:
        for j in range(6):
            y0=-2+j*4/6;y1=-2+(j+1)*4/6
            beam('roof seam',(x,y0,3.26+.4*(1-(y0/2)**2)),(x,y1,3.26+.4*(1-(y1/2)**2)),.018,'roof',4)
    for x in [-1.8,1.8]:cube('bench foot',(x,.85,.31),(.12,.65,.62),'dark iron')
    for y in [.53,.75,.97,1.19]:cube('bench seat slat',(0,y,.67),(4.2,.18,.075),'timber wear',.014)
    for z in [1.0,1.2]:cube('bench back slat',(0,1.3,z),(4.2,.075,.15),'timber',.014)
    boxes.append({'name':'shelter bench','center':[0,.67,-.85],'size':[4.2,.13,.86]})
    cube('hanging stop sign',(0,-1.52,2.5),(2.9,.12,.62),'cream enamel',.04)
    text('rest-stop lettering','강변 쉼터',(0,-1.59,2.56),.32,'teal enamel')
    text('rest-stop subtitle','RIVER / HILL REST',(0,-1.59,2.30),.13,'dark iron')
    return boxes

def shop_props():
    boxes=[]
    for x,y in [(-2.7,0),(2.8,.15)]:
        cube('terracotta planter',(x,y,.38),(.95,.75,.76),'terracotta',.055)
        cube('dark planter soil',(x,y,.77),(.8,.6,.025),'soil')
        for i in range(4):ico('small leafy shrub',(x+.3*math.sin(i*2),y+.15*math.cos(i),.97+i*.06),(.48,.43,.42),'pine tips' if i%2 else 'pine',i+82)
        boxes.append({'name':'planter','center':[x,.38,-y],'size':[.95,.76,.75]})
    for x in [-.75,.75]:cube('bench iron foot',(x,.15,.27),(.09,.6,.54),'dark iron')
    for y in [-.1,.1,.3,.5]:cube('small bench slat',(0,y,.57),(2.0,.16,.065),'timber wear',.012)
    for z in [.85,1.05]:cube('small bench back',(0,.62,z),(2,.075,.14),'timber',.012)
    boxes.append({'name':'shop bench','center':[0,.57,-.2],'size':[2,.13,.76]})
    for layer in range(2):
        z=.20+layer*.38;x=1.65;y=-.60
        for xx in [x-.39,x+.39]:cube('produce crate end',(xx,y,z),(.06,.65,.34),'timber')
        for zz in [z-.13,z,z+.13]:
            for yy in [y-.32,y+.32]:cube('open crate slat',(x,yy,zz),(.8,.055,.07),'timber wear')
        cube('crate floor',(x,y,z-.17),(.8,.65,.04),'timber')
    for i in range(9):ico('orange in produce crate',(1.39+(i%3)*.22,-.8+(i//3)*.20,.78),(.11,.11,.105),'orange fruit',i)
    boxes.append({'name':'produce crates','center':[1.65,.39,.6],'size':[.88,.76,.72]})
    cube('teal litter bin',(-1.8,-.75,.47),(.55,.55,.94),'teal enamel',.035)
    cube('bin lid',(-1.8,-.75,.98),(.64,.62,.1),'dark iron',.02)
    boxes.append({'name':'bin','center':[-1.8,.5,.75],'size':[.64,1,.62]})
    return boxes

def build_asset(asset_id,build,look_at,camera_loc):
    scene=bpy.data.scenes.new('Seoul Valley / '+asset_id);scene['seoul_valley_owned']=True;scene['valley_asset_id']=asset_id
    bpy.context.window.scene=scene;scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
    boxes=build();objects=[o for o in scene.objects if o.type=='MESH']
    # Join by material to keep instanced scenery cheap. All transforms baked.
    for mat in M.values():
        subset=[o for o in scene.objects if o.type=='MESH' and mat in list(o.data.materials)]
        if not subset:continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in subset:o.select_set(True)
        bpy.context.view_layer.objects.active=subset[0];bpy.ops.object.join();bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        bpy.context.object.name=asset_id+' / '+mat.name.split(' / ')[-1]
    objects=[o for o in scene.objects if o.type=='MESH']
    corners=[o.matrix_world @ Vector(v) for o in objects for v in o.bound_box]
    lo=[min(v[i] for v in corners) for i in range(3)];hi=[max(v[i] for v in corners) for i in range(3)]
    # Small roots/stone undersides may extend below zero intentionally.
    bounds=[[lo[0],lo[2],-hi[1]],[hi[0],hi[2],-lo[1]]]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    exporter=bpy.ops.export_scene.gltf.get_rna_type()
    formats=[i.identifier for i in exporter.properties['export_format'].enum_items]
    if not formats:
        # The 5.2 exporter supplies dynamic enum items which RNA omits. An
        # invalid query fails before execution and reports the supported list.
        try: bpy.ops.export_scene.gltf(export_format='__inspect_supported_formats__')
        except TypeError as error: formats=re.findall(r"'([A-Z_]+)'",str(error))
    glb=next(i for i in formats if i.endswith('GLB'))
    bpy.ops.export_scene.gltf(filepath=str(OUT/(asset_id+'.glb')),check_existing=False,export_format=glb,use_active_scene=True,use_selection=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_animations=False,export_unused_images=False,export_unused_textures=False)
    triangles=sum(len(o.data.polygons) for o in objects)
    (OUT/(asset_id+'.json')).write_text(json.dumps({'id':asset_id,'bounds':bounds,'collision':boxes,'source':'Original Seoul Snack Attack Blender scenery','polygonCount':triangles},indent=2),encoding='utf-8')
    # Preview-only studio floor, camera and lights are excluded from exports.
    floor=cube('Preview only / ground',(0,0,-.28),(30,30,.12),'soil');floor.data.materials.clear()
    ground=material(asset_id+' studio ground',0xD8CEB7,.96);floor.data.materials.append(ground)
    world=bpy.data.worlds.new(asset_id+' studio world');world.use_nodes=True
    bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.65,.71,.72,1);bg.inputs[1].default_value=.45;scene.world=world
    camdata=bpy.data.cameras.new(asset_id+' preview camera');cam=bpy.data.objects.new(camdata.name,camdata);scene.collection.objects.link(cam)
    cam.location=camera_loc;cam.rotation_euler=(Vector(look_at)-cam.location).to_track_quat('-Z','Y').to_euler();camdata.type='ORTHO';camdata.ortho_scale=11.2 if asset_id=='valley-pine' else 10.5;scene.camera=cam
    for name,loc,energy,size in [('key',(5,-8,12),1600,7),('fill',(-7,-3,7),950,8),('rim',(3,6,9),1350,6)]:
        light=bpy.data.lights.new(asset_id+' '+name,'AREA');light.energy=energy;light.shape='DISK';light.size=size;ob=bpy.data.objects.new(light.name,light);scene.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(Vector(look_at)-ob.location).to_track_quat('-Z','Y').to_euler()
    scene.render.resolution_x=768;scene.render.resolution_y=768;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format=next(i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items if i.identifier=='PNG')
    scene.render.filepath=str(PREVIEWS/(asset_id+'.png'));scene.render.film_transparent=False
    print(json.dumps({'asset':asset_id,'engine':scene.render.engine,'polygons':triangles,'bounds':bounds,'glb':str(OUT/(asset_id+'.glb'))}))
    return scene

SCENES=[]
for spec in [
    ('valley-pine',pine,(0,0,4.3),(11,-15,10)),
    ('valley-rocks',rocks,(0,0,.55),(9,-11,7)),
    ('valley-roadside-stop',shelter,(0,0,1.6),(10,-15,8)),
    ('valley-shop-props',shop_props,(0,0,.6),(8,-12,7)),
]:SCENES.append(build_asset(*spec))
bpy.data.libraries.write(str(CHECKPOINT),set(SCENES),fake_user=True)
print('Saved four owned scenes only:',str(CHECKPOINT))
# Rendering is deliberately callable separately through MCP so each result is
# verified and the live user scene stays responsive between renders.
def render_asset(asset_id):
    scene=next(s for s in SCENES if s.get('valley_asset_id')==asset_id)
    bpy.context.window.scene=scene;bpy.ops.render.render(write_still=True,scene=scene.name)
    print('Preview saved:',scene.render.filepath)
