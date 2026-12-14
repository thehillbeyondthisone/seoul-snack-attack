"""Bori, a triangular rice parcel who rides the late shift.
Rest pose in metres. Each named piece has a joint origin for Three.js.
Blender -Y faces the camera, +Y is the insulated delivery case.
"""
import sys
import math
from pathlib import Path
from math import pi, sin, cos
import bpy
from mathutils import Vector, Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib import export_glb, principled, parse_argv, render_preview, reset_scene

PALETTE = {
    'ink':0x17132C, 'aubergine':0x332648, 'navy':0x223355, 'denim':0x416583, 'seaweed':0x123D3A,
    'mint':0x36D5BB, 'teal':0x137E82, 'rice':0xFFF2CF, 'peach':0xFF856C,
    'syrup':0xAF272C, 'chilli':0xFB423B, 'sun':0xFFBC24, 'milk':0xFFFCF4,
    'metal':0xABC2C9, 'jet':0x131424,
}
parts, palette, assembled = [], {}, {}
def paint(obj, name, smooth=False):
    obj.data.materials.append(palette[name])
    if smooth:
        for polygon in obj.data.polygons:
            polygon.use_smooth=True
    parts.append(obj)
    return obj

def round_edges(o,r,steps=2):
    if r>0:
        b=o.modifiers.new('Rounded edge','BEVEL')
        b.width=r
        b.segments=steps
        b.harden_normals=True
        bpy.context.view_layer.objects.active=o
        bpy.ops.object.modifier_apply(modifier=b.name)
    return o

def box(x,y,z,w,d,h,r,color,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z))
    o=bpy.context.object
    o.scale=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    round_edges(o,r)
    o.rotation_euler.y=angle
    return paint(o,color)

def ball(x,y,z,rx,ry,rz,color,n=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n,ring_count=max(6,n//2),radius=1,location=(x,y,z))
    o=bpy.context.object
    o.scale=(rx,ry,rz)
    return paint(o,color,True)

def disk(x,y,z,r,h,color,axis='z',n=16,little=.004):
    rot={'x':(0,pi/2,0),'y':(pi/2,0,0),'z':(0,0,0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=h,location=(x,y,z),rotation=rot)
    o=bpy.context.object
    return paint(round_edges(o,little,1),color)

def pipe(a,b,r,col,n=8):
    a,b=Vector(a),Vector(b)
    o=disk(*((a+b)/2),r,(a-b).length,col,n=n,little=0)
    o.rotation_euler=(a-b).to_track_quat('Z','Y').to_euler()
    return o

def profile(outline,depth,center_y,bevel,col):
    # Counterclockwise X/Z outline viewed from the front.
    vertices=[(x,center_y+y,z) for y in (-depth/2,depth/2) for x,z in outline]
    n=len(outline)
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    for i in range(n):
        j=(i+1)%n
        faces.append((j,i,i+n,j+n))
    mesh=bpy.data.meshes.new('profile')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    o=bpy.data.objects.new('profile',mesh)
    bpy.context.collection.objects.link(o)
    paint(round_edges(o,bevel,3),col)

def joint(name,pivot):
    # Apply each transform to the vertices and join only within the rigid part.
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    if len(parts)>1:
        bpy.ops.object.join()
    o=bpy.context.object
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    o.data.transform(Matrix.Translation(-Vector(pivot)))
    o.location=pivot
    o.name=name
    o.data.name=name
    parts.clear()
    assembled[name]=o
    return o

def helmet():
    # A rice parcel, rounded cheeks, a seaweed wrap and a curved red half-shell.
    profile([(-.257,1.197),(.257,1.197),(.34,1.294),(.33,1.463),(.174,1.701),
             (-.174,1.701),(-.33,1.463),(-.34,1.294)],.456,-.011,.075,'rice')
    profile([(-.12,1.187),(.12,1.187),(.137,1.245),(-.137,1.245)],.438,-.029,.016,'seaweed')
    for s in [-1,1]:
        ball(s*.193,-.243,1.343,.047,.011,.022,'peach')
        # Baby sesame freckles, not bilaterally mirrored dots.
        for i in range(3):
            ball(s*(.231-i*.018),-.246,1.379+.008*(i%2),.004,.005,.006,'syrup',8)
    for i in range(8):
        a=pi*(i/8)
        b=pi*((i+1)/8)
        pipe((.042*cos(a),-.245,1.352-.033*sin(a)),(.042*cos(b),-.245,1.352-.033*sin(b)),.009,'ink')
    # Cut the dome at the helmet opening, with a double rolled rim.
    rings=[(.351,.286,1.477),(.374,.315,1.501),(.375,.315,1.56),(.347,.294,1.633),
           (.295,.247,1.704),(.205,.182,1.753),(.108,.108,1.78),(.022,.022,1.787)]
    verts=[];faces=[]
    n=24
    for j,(rx,ry,z) in enumerate(rings):
        for i in range(n):
            t=2*pi*i/n
            verts.append((rx*cos(t),ry*sin(t),z))
            if j:
                k=(j-1)*n+i
                nxt=(j-1)*n+(i+1)%n
                faces.append((k,nxt,nxt+n,k+n))
    faces+=[tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))]
    m=bpy.data.meshes.new('helmet')
    m.from_pydata(verts,[],faces);m.update()
    o=bpy.data.objects.new('helmet',m)
    bpy.context.collection.objects.link(o)
    paint(o,'chilli',True)
    m.materials.append(palette['ink'])
    m.materials.append(palette['sun'])
    for f in m.polygons[:n]: f.material_index=1
    for i in [5,6,17,18]:
        for j in range(1,len(rings)-1):
            m.polygons[j*n+i].material_index=2
    box(0,-.282,1.497,.61,.23,.046,.022,'syrup')
    box(0,-.294,1.509,.613,.22,.038,.018,'chilli')
    disk(0,-.313,1.609,.076,.042,'milk','y',20)
    disk(0,-.34,1.61,.043,.019,'sun','y')
    # Brass fastening and the rear two reflective stripes.
    for s in [-1,1]:
        disk(s*.326,.006,1.403,.133,.094,'ink','x',20)
        disk(s*.378,.006,1.403,.114,.045,'mint','x',20)
        disk(s*.405,.006,1.403,.083,.019,'teal','x')
        disk(s*.418,.006,1.403,.049,.014,'sun','x')
        for i in range(3):
            box(s*(.09+i*.039),.299-.014*i,1.55,.025,.02,.045,.004,'rice',.15)
    # Radio aerial with a miniature rice cake.
    pipe((.246,.108,1.651),(.329,.123,1.811),.014,'ink')
    ball(.335,.124,1.827,.049,.047,.049,'sun')
    joint('helmet',(0,0,1.205))
    for s in [-1,1]:
        ball(s*.117,-.241,1.399,.022,.012,.047,'ink')
        ball(s*.115,-.254,1.416,.007,.004,.009,'milk',8)
    joint('eyes',(0,0,1.398))

def pack():
    box(0,.235,.952,.562,.324,.506,.045,'ink')
    box(0,.265,.955,.539,.305,.459,.035,'chilli')
    box(0,.264,1.125,.569,.346,.108,.029,'syrup')
    box(0,.264,1.147,.568,.344,.074,.03,'chilli')
    box(0,.296,.761,.546,.262,.041,.013,'sun')
    box(0,.427,.941,.46,.029,.224,.014,'rice')
    # 야식, hand-laid strokes on the enamel plaque. Positive X is viewer left.
    for j in range(12):
        a,b=2*pi*j/12,2*pi*(j+1)/12
        pipe((.143+.043*cos(a),.447,.94+.059*sin(a)),(.143+.043*cos(b),.447,.94+.059*sin(b)),.012,'syrup')
    def stroke(x,z,w,h,a=0):
        box(x,.447,z,w,.012,h,.003,'syrup',a)
    stroke(.061,.94,.022,.156)
    stroke(.041,.969,.044,.022)
    stroke(.041,.912,.044,.022)
    stroke(-.052,.978,.023,.084,.55)
    stroke(-.094,.978,.023,.084,-.55)
    stroke(-.161,.976,.022,.091)
    stroke(-.105,.913,.133,.022)
    stroke(-.161,.893,.022,.059)
    for s in [-1,1]:
        box(s*.208,.437,1.114,.048,.025,.099,.012,'ink')
        box(s*.208,.451,1.104,.035,.009,.026,.004,'metal')
        box(s*.24,.414,.793,.036,.02,.057,.006,'navy')
        box(s*.27,.253,.92,.04,.176,.126,.015,'syrup')
    # Wrapped chopsticks in the messenger's side pocket.
    for j in [-1,1]:
        pipe((.285,.25+.019*j,.9),(.315,.25+.024*j,1.102),.011,'sun')
    joint('case',(0,.115,1.023))

def outfit():
    ball(0,0,.694,.247,.148,.148,'navy')
    box(0,-.006,.938,.48,.331,.48,.092,'teal')
    box(0,-.032,.982,.475,.323,.387,.089,'mint')
    box(0,-.193,.952,.03,.021,.387,.009,'navy')
    box(0,-.205,1.066,.039,.021,.061,.008,'sun')
    disk(0,0,1.163,.228,.088,'sun','z',20)
    for s in [-1,1]:
        box(s*.162,-.172,1.008,.053,.054,.329,.016,'navy',s*.05)
        box(s*.166,-.204,.913,.064,.009,.031,.003,'milk')
        box(s*.094,-.191,.847,.103,.019,.032,.006,'teal',s*.32)
    box(0,-.015,.748,.469,.313,.047,.021,'navy')
    joint('jacket',(0,0,.683))
    for s,side in [(1,'L'),(-1,'R')]:
        x=s*.307
        ball(x,.002,1.024,.113,.132,.156,'mint')
        disk(x,.003,.96,.111,.091,'teal')
        disk(x,.003,.976,.113,.028,'rice')
        joint('arm'+side,(x,0,1.094))
        ball(x,-.01,.825,.1,.11,.14,'teal')
        disk(x,-.015,.772,.096,.093,'navy')
        disk(x,-.015,.759,.098,.024,'sun')
        ball(x,-.032,.666,.09,.094,.105,'navy')
        ball(x-s*.077,-.067,.699,.043,.045,.056,'ink')
        joint('mitt'+side,(x,0,.893))
        x=s*.132
        box(x,0,.55,.22,.249,.337,.063,'navy')
        box(x+s*.099,0,.535,.059,.179,.143,.018,'denim')
        box(x+s*.122,0,.568,.025,.182,.046,.008,'navy')
        joint('thigh'+side,(x,0,.671))
        ball(x,0,.35,.102,.125,.129,'navy')
        disk(x,0,.266,.096,.195,'navy')
        disk(x,0,.19,.095,.099,'syrup')
        disk(x,0,.216,.1,.03,'chilli')
        joint('shin'+side,(x,0,.388))
        box(x,-.041,.047,.224,.35,.094,.035,'ink')
        box(x,-.044,.089,.226,.349,.077,.032,'rice')
        box(x,-.034,.136,.211,.315,.118,.046,'chilli')
        box(x,-.172,.122,.213,.124,.083,.036,'rice')
        box(x,.117,.132,.121,.028,.064,.009,'sun')
        for i in range(2):
            box(x,-.113+.04*i,.19,.138,.021,.012,.004,'rice')
        joint('shoe'+side,(x,0,.155))

def main():
    out,preview=parse_argv()
    reset_scene()
    for name,hexcode in PALETTE.items():
        palette[name]=principled(name,hexcode,srgb=True,roughness=.3 if name in ('chilli','sun','metal') else .64)
    helmet()
    pack()
    outfit()
    bpy.context.view_layer.update()
    export_glb(out)
    # Front and reverse share the same exported geometry, rendered as a pair.
    for o in assembled.values():
        matrix=o.matrix_world.copy()
        copy=o.copy()
        bpy.context.collection.objects.link(copy)
        o.matrix_world=Matrix.Translation((-.59,0,0))@Matrix.Rotation(.39,4,'Z')@matrix
        copy.matrix_world=Matrix.Translation((.59,0,0))@Matrix.Rotation(pi-.51,4,'Z')@matrix
    bpy.ops.mesh.primitive_plane_add(size=80,location=(0,0,-.003))
    bpy.context.object.data.materials.append(principled('Set',0x48364C,srgb=True,roughness=.78))
    render_preview(preview,look_at=(0,0,.933),camera_loc=(.05,-5,2.1),lens=74,res=896,
        lights=[('Key',(-2.5,-2.9,3.86),207,2.6,0xFFEBCE),('Fill',(2.6,-2.7,2.5),168,2.5,0xFFF1E7),
                ('Pier',(-2.2,.8,3),224,1.8,0x4CC6F8),('Wagon',(1.6,1.6,3),219,1.6,0xFF8281)])

if __name__=='__main__':
    main()
