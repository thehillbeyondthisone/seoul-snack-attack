"""Original courier equipment kit; execute in live Blender through MCP.

Owns a separate scene/library checkpoint and restores the user's active scene.
Exports metre-scale +Y-up GLB templates and required studio PNG previews.
"""
from pathlib import Path
import bpy, math, json, re
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[3]
OUT=ROOT/'public/assets/world'
PREV=ROOT/'tools/blender/previews'
CHECK=ROOT/'_source-assets/world/courier-gear-kit.blend'
for p in [OUT,PREV,CHECK.parent]:p.mkdir(parents=True,exist_ok=True)
ORIGINAL_SCENE=bpy.context.window.scene
SCENE=bpy.data.scenes.new('Seoul / Courier equipment / Codex')
SCENE['seoul_owned_asset']='courier-gear-kit'
SCENE['restore_scene']=ORIGINAL_SCENE.name
bpy.context.window.scene=SCENE
SCENE.unit_settings.system='METRIC'

def material(name,hex,rough=.6,metal=0):
    m=bpy.data.materials.new('Courier gear / '+name);m.use_nodes=True
    bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    rgb=[((hex>>k)&255)/255 for k in (16,8,0)]
    bs.inputs['Base Color'].default_value=(*[c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in rgb],1)
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m
M={name:material(name,col,rough,metal) for name,col,rough,metal in [
    ('harbor teal',0x417F7B,.5,.2),('deep enamel',0x214D50,.5,.2),
    ('cream enamel',0xF2DDB3,.55,.12),('butter yellow',0xE9B652,.45,.25),
    ('warm steel',0x9DA7A1,.36,.7),('dark rubber',0x303C3C,.85,0),
    ('rope',0xC79558,.9,0),('cloth teal',0x5C9F96,.85,0),
    ('cloth cream',0xF1DCAC,.9,0),('coral cloth',0xBC6753,.85,0),
    ('ink',0x17383E,.85,0),('studio',0xD6D3C1,.95,0),
]}

def finish(o,name,mat,parent=None):
    o.name=name;o.data.materials.append(M[mat])
    if parent:o.parent=parent
    return o
def cube(name,p,s,mat,parent=None,bevel=.012):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.scale=s
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    finish(o,name,mat,parent)
    if bevel:
        b=o.modifiers.new('Soft working edges','BEVEL');b.width=bevel;b.segments=3
        bpy.ops.object.modifier_apply(modifier=b.name)
        o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
    return o
def cylinder(name,p,r,d,mat,parent=None,axis=(0,0,1),vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=d,location=p)
    o=bpy.context.object;o.rotation_euler=Vector(axis).to_track_quat('Z','Y').to_euler()
    finish(o,name,mat,parent)
    for poly in o.data.polygons:poly.use_smooth=abs(poly.normal.z)<.6
    return o
def line(name,points,r,mat,parent=None):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=2;c.bevel_depth=r;c.bevel_resolution=2
    s=c.splines.new('POLY');s.points.add(len(points)-1)
    for p,xyz in zip(s.points,points):p.co=(*xyz,1)
    o=bpy.data.objects.new(name,c);SCENE.collection.objects.link(o);c.materials.append(M[mat])
    if parent:o.parent=parent
    return o
def root(name,gear):
    o=bpy.data.objects.new(name,None);SCENE.collection.objects.link(o);o['gearId']=gear;return o
def flat_text(body,p,size,mat,parent):
    c=bpy.data.curves.new('Equipment stencil','FONT');c.body=body;c.align_x='CENTER';c.align_y='CENTER';c.size=size;c.extrude=.0005;c.resolution_u=2
    o=bpy.data.objects.new('Gear stencil / '+body,c);SCENE.collection.objects.link(o);o.location=p;c.materials.append(M[mat]);o.parent=parent
    return o

# Flat, portable serving tray. Two helical springs and hinges explain its action.
TRAY=root('gear_spring_tray','tray')
cube('Tray rubber base',(0,0,.035),(1.36,.96,.07),'dark rubber',TRAY,.025)
cube('Folded lower frame',(0,0,.085),(1.34,.94,.08),'deep enamel',TRAY,.025)
cube('Cream spring deck',(0,0,.155),(1.4,1,.05),'cream enamel',TRAY,.025)
for x in [-.66,.66]:cube('Teal serving rim',(x,0,.185),(.065,.97,.05),'harbor teal',TRAY,.015)
for y in [-.46,.46]:cube('Teal tray end',(0,y,.185),(1.35,.065,.05),'harbor teal',TRAY,.015)
for x in [-.42,.42]:
    pts=[]
    for i in range(109):
        t=i/108;ang=t*math.pi*12;pts.append((x+.058*math.cos(ang),.058*math.sin(ang),.07+t*.075))
    line('Coiled serving spring',pts,.012,'warm steel',TRAY)
for x in [-.45,.45]:
    for y in [-.31,.31]:cylinder('Deck rivet',(x,y,.184),.017,.008,'butter yellow',TRAY,vertices=12)
for side in [-1,1]:
    line('Carry handle',[(side*.62,-.16,.11),(side*.77,-.16,.11),(side*.79,.16,.11),(side*.62,.16,.11)],.021,'warm steel',TRAY)
flat_text('BOING / 01',(0,-.21,.184),.095,'deep enamel',TRAY)
for x in [-.18,0,.18]:
    line('Launch chevron',[(x-.07,.15,.185),(x,.23,.185),(x+.07,.15,.185)],.009,'coral cloth',TRAY)

# Festival umbrella: sewn alternating panels, scalloped edge, spokes and hooked grip.
# Local base is the courier's hand; canopy underside begins 0.9m above it.
UMBRELLA=root('gear_festival_umbrella','umbrella')
cylinder('Umbrella shaft',(0,0,.60),.017,1.2,'warm steel',UMBRELLA)
pts=[(.095+.095*math.cos(math.pi+i/24*math.pi),0,.08+.095*math.sin(math.pi+i/24*math.pi)) for i in range(25)]
line('Rubber hooked grip',[(0,0,.28),(0,0,.08)]+pts,.029,'deep enamel',UMBRELLA)
cylinder('Shaft sliding catch',(0,0,.77),.036,.095,'butter yellow',UMBRELLA)
N=8;rad=.94
for j in range(N):
    verts=[];faces=[]
    for ring in range(5):
        t=ring/4
        for k in range(7):
            a=(j+k/6)*2*math.pi/N
            scallop=.035*math.sin(k/6*math.pi)*t**6
            r=rad*t
            z=1.38-.41*t*t-scallop
            verts.append((r*math.cos(a),r*math.sin(a),z))
    for ring in range(4):
        for k in range(6):
            a=ring*7+k;faces.append((a,a+1,a+8,a+7))
    g=bpy.data.meshes.new('Sewn canopy panel');g.from_pydata(verts,[],faces);g.update()
    o=bpy.data.objects.new('Festival canopy segment '+str(j),g);SCENE.collection.objects.link(o);o.parent=UMBRELLA
    g.materials.append(M[['cloth teal','cloth cream','cloth teal','coral cloth'][j%4]])
    for p in g.polygons:p.use_smooth=True
    solid=o.modifiers.new('Fabric edge thickness','SOLIDIFY');solid.thickness=.004
    a=j*2*math.pi/N
    line('Canopy sewn rib',[(rad*t*math.cos(a),rad*t*math.sin(a),1.38-.41*t*t+.006) for t in [i/12 for i in range(13)]],.007,'cream enamel',UMBRELLA)
    line('Umbrella under-spoke',[(0,0,.78),(.48*math.cos(a),.48*math.sin(a),1.15),(.92*math.cos(a),.92*math.sin(a),.98)],.008,'warm steel',UMBRELLA)
    cylinder('Gold spoke tip',(.94*math.cos(a),.94*math.sin(a),.966),.019,.04,'butter yellow',UMBRELLA)
cylinder('Umbrella crown',(0,0,1.40),.04,.09,'butter yellow',UMBRELLA)
line('Festival tie',[(.65,-.20,1.13),(.70,-.22,.95),(.69,-.22,.82)],.012,'coral cloth',UMBRELLA)

# Small hand-crank reel: open spool, readable rope windings, steel fairlead.
REEL=root('gear_harbor_tow_reel','tow')
cube('Reel foot',(0,0,.035),(.4,.32,.07),'dark rubber',REEL,.02)
for x in [-.155,.155]:cube('Reel side bracket',(x,0,.18),(.035,.26,.26),'harbor teal',REEL,.025)
cylinder('Reel axle',(0,0,.24),.032,.4,'warm steel',REEL,axis=(1,0,0))
cylinder('Wound rope core',(0,0,.24),.108,.26,'rope',REEL,axis=(1,0,0),vertices=40)
for x in [-.145,.145]:
    cylinder('Gold spool flange',(x,0,.24),.15,.018,'butter yellow',REEL,axis=(1,0,0),vertices=32)
    cylinder('Enamel spool hub',(x*1.08,0,.24),.045,.018,'deep enamel',REEL,axis=(1,0,0))
for i in range(15):
    x=-.126+i*.018
    line('Rope winding',[(x,.11*math.cos(a),.24+.11*math.sin(a)) for a in [k/40*math.pi*2 for k in range(41)]],.006,'cream enamel',REEL)
line('Reel handle',[(.21,0,.24),(.24,0,.24),(.24,.105,.30)],.018,'warm steel',REEL)
cylinder('Crank rubber grip',(.28,.105,.30),.025,.09,'deep enamel',REEL,axis=(1,0,0))
line('Steel fairlead',[(-.12,-.19,.10),(-.12,-.20,.21),(.12,-.20,.21),(.12,-.19,.10)],.014,'warm steel',REEL)
line('Tow rope tail',[(0,-.05,.15),(0,-.24,.16),(.06,-.36,.06),(.15,-.38,.03)],.012,'rope',REEL)
cube('Reel stencil plate',(0,-.167,.08),(.22,.012,.06),'cream enamel',REEL,.004)

TEMPLATES=[TRAY,UMBRELLA,REEL]
SCENE.view_settings.view_transform='Standard'
bpy.context.view_layer.update()
meta={'id':'courier-gear-kit','source':'Original metre-scale geometry authored in Blender via MCP','templates':{}}
for parent in TEMPLATES:
    objs=[parent]+list(parent.children_recursive)
    verts=[o.matrix_world@Vector(p) for o in objs if o.type in {'MESH','FONT','CURVE'} for p in o.bound_box]
    lo=[min(p[i] for p in verts) for i in range(3)];hi=[max(p[i] for p in verts) for i in range(3)]
    meta['templates'][parent['gearId']]={'node':parent.name,'size':[hi[0]-lo[0],hi[2]-lo[2],hi[1]-lo[1]],'preview':{'tray':'spring-serving-tray','umbrella':'festival-umbrella','tow':'harbor-tow-reel'}[parent['gearId']]}
# Convert curve/font children before export; node roots stay separately cloneable.
bpy.ops.object.select_all(action='DESELECT')
for parent in TEMPLATES:
    for o in parent.children_recursive:
        if o.type in {'CURVE','FONT'}:
            bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o.select_set(False)
for parent in TEMPLATES:
    parent.select_set(True)
    for o in parent.children_recursive:o.select_set(True)
formats=[i.identifier for i in bpy.ops.export_scene.gltf.get_rna_type().properties['export_format'].enum_items]
if not formats:
    try:bpy.ops.export_scene.gltf(export_format='__inspect_supported_formats__')
    except TypeError as error:formats=re.findall(r"'([A-Z_]+)'",str(error))
fmt=next(i for i in formats if i.endswith('GLB'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'courier-gear-kit.glb'),check_existing=False,export_format=fmt,use_active_scene=True,use_selection=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_animations=False,export_extras=True)
(OUT/'courier-gear-kit.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')

# Preview-only arrangement and studio. No source map or user scene is touched.
TRAY.location=(-1.70,-.15,0);TRAY.rotation_euler.z=-.15
UMBRELLA.location=(.5,.35,0)
REEL.location=(1.90,-.65,0);REEL.scale=(1.5,1.5,1.5)
cube('Gear studio floor',(0,0,-.07),(200,200,.12),'studio',None,0)
world=bpy.data.worlds.new('Courier equipment studio');world.use_nodes=True
bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs[0].default_value=(.35,.40,.40,1)
bg.inputs[1].default_value=.65;SCENE.world=world
cd=bpy.data.cameras.new('Gear preview');camera=bpy.data.objects.new(cd.name,cd);SCENE.collection.objects.link(camera);SCENE.camera=camera;cd.type='ORTHO'
for name,loc,power,size in [('key',(-3,-4,6),800,5),('fill',(4,-1,4),450,4),('rim',(0,5,6),700,4)]:
    ld=bpy.data.lights.new('Gear '+name,'AREA');ld.energy=power;ld.size=size
    o=bpy.data.objects.new(ld.name,ld);SCENE.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,.5))-o.location).to_track_quat('-Z','Y').to_euler()
SCENE.render.resolution_x=1100;SCENE.render.resolution_y=760;SCENE.render.resolution_percentage=100
SCENE.render.image_settings.file_format=next(i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items if i.identifier=='PNG')
engines=[x.identifier for x in SCENE.render.bl_rna.properties['engine'].enum_items]
SCENE.render.engine=next((x for x in engines if 'EEVEE' in x),SCENE.render.engine)

def shot(path,target,scale,loc):
    camera.location=loc;camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler();cd.ortho_scale=scale
    SCENE.render.filepath=str(path);bpy.ops.render.render(write_still=True,scene=SCENE.name)
def render_courier_gear():
    bpy.context.window.scene=SCENE
    for parent in TEMPLATES:
        parent.hide_render=False
        for o in parent.children_recursive:o.hide_render=False
    shot(PREV/'courier-gear-kit.png',(0,.0,.55),5.7,(4,-7,5.6))
    for parent in TEMPLATES:
        for other in TEMPLATES:other.hide_render=other!=parent
        # hide_render on an empty does not hide its children in Blender.
        for other in TEMPLATES:
            for o in other.children_recursive:o.hide_render=other!=parent
        c=parent.location.copy();c.z+=.62 if parent==UMBRELLA else .18
        sc=2.45 if parent==UMBRELLA else 1.95 if parent==TRAY else 1.10
        shot(PREV/(meta['templates'][parent['gearId']]['preview']+'.png'),c,sc,c+Vector((3,-5,3.5)))
    for parent in TEMPLATES:
        parent.hide_render=False
        for o in parent.children_recursive:o.hide_render=False
    bpy.data.libraries.write(str(CHECK),{SCENE},fake_user=True)
    bpy.context.window.scene=ORIGINAL_SCENE
    print(json.dumps({'export':str(OUT/'courier-gear-kit.glb'),'previews':[str(PREV/(x+'.png')) for x in ['courier-gear-kit','spring-serving-tray','festival-umbrella','harbor-tow-reel']],'restoredScene':ORIGINAL_SCENE.name}))

print(json.dumps({'scene':SCENE.name,'templates':meta['templates'],'export':str(OUT/'courier-gear-kit.glb')}))
