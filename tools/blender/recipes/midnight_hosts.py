"""Two countertop hosts for the night shift.

Tall red paper cup with a tteok skewer and a jammy egg. Griddled hotteok
with a little brass press, a honey leak and a jewel-green knotted cap.
Each host faces -Y, with a sole-level pivot. A single colour attribute per
joint lets a whole character wave and blink in five draws.
"""
import sys
from math import pi, tau, sin, cos
from pathlib import Path
import bpy
from mathutils import Vector, Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib import parse_argv, reset_scene, export_glb, principled, hex_rgba, render_preview

COLOURS = {
    'ink':0x261735, 'plum':0x573052, 'pink':0xFF6583, 'melon':0xFF8473,
    'poppy':0xFC382A, 'chilli':0xBA151F, 'sauce':0xEE521F, 'glaze':0xFF8B41,
    'shell':0xFFF7DC, 'white':0xFFFFFF, 'sesame':0xFFD283, 'yolk':0xFFAB0A,
    'honey':0xFF980A, 'toffee':0xB74C15, 'toast':0xDE7634, 'crust':0x924122,
    'dough':0xFFB955, 'cream':0xFFDE91, 'jade':0x146C73, 'leaf':0x0CA987,
    'mint':0x4FE8CA, 'onion':0x84CC3A, 'lime':0xD4F270, 'metal':0xB3D3DF,
}
vertices, faces, colours, smooth = [], [], [], []
shared = None


def strip(rows, colour, caps=True):
    """Close a stack of cross-sections around its local axis."""
    offset = len(vertices)
    n = len(rows[0])
    for i, row in enumerate(rows):
        vertices.extend(row)
        colours.extend([colour] * n)
        if i:
            start = offset + (i - 1) * n
            for j in range(n):
                a, b = start + j, start + (j + 1) % n
                faces.append((a, b, b+n, a+n))
    if caps:
        faces.append(tuple(reversed(range(offset, offset+n))))
        faces.append(tuple(range(len(vertices)-n, len(vertices))))


def turned(center, profile, colour, axis=(0,0,1), n=20, scale=(1,1)):
    normal = Vector(axis).normalized()
    u = Vector((1,0,0)) if abs(normal.x)<.9 else Vector((0,1,0))
    v = normal.cross(u).normalized()
    u = v.cross(normal)
    rows = []
    for z,r in profile:
        rows.append([Vector(center) + normal*z + r*(scale[0]*cos(tau*i/n)*u + scale[1]*sin(tau*i/n)*v)
                     for i in range(n)])
    strip(rows, colour)


def ball(x,y,z,rx,ry,rz,colour,n=10,angle=0,steps=6):
    rotation = Matrix.Rotation(angle, 3, 'Y')
    rows=[]
    for j in range(steps+1):
        phi = -1.49 + 2.98*j/steps
        rows.append([Vector((x,y,z)) + rotation @ Vector((rx*cos(tau*i/n)*cos(phi),
                     ry*sin(tau*i/n)*cos(phi),rz*sin(phi))) for i in range(n)])
    start=len(faces)
    strip(rows,colour)
    smooth.extend(range(start,len(faces)-2))


def rod(a, b, r, colour, n=8, bevel=.25):
    axis = Vector(b) - Vector(a)
    h = axis.length
    t = min(r*bevel,h*.35)
    profile = [(0,r-t),(t,r),(h-t,r),(h,r-t)] if t else [(0,r),(h,r)]
    turned(a,profile,colour,axis,n)


def ring(center, normal, radius, thickness, colour, n=18, start=0, end=tau):
    normal = Vector(normal).normalized()
    v = normal.cross(Vector((1,0,0))).normalized()
    u = v.cross(normal)
    rows=[]
    for i in range(n+1):
        t = start + (end-start)*i/n
        radial = u*cos(t) + v*sin(t)
        rows.append([Vector(center) + radial*(radius+thickness*cos(tau*j/6)) - normal*thickness*sin(tau*j/6)
                     for j in range(6)])
    strip(rows,colour,caps=end-start<tau)


def joint(name, offset, pivot=(0,0,0), parent=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([p-Vector(pivot) for p in vertices],[],faces)
    for i in smooth:
        mesh.polygons[i].use_smooth=True
    mesh.update()
    attr = mesh.color_attributes.new(name='Enamel', type='BYTE_COLOR', domain='POINT')
    for entry,col in zip(attr.data,colours):
        entry.color_srgb = hex_rgba(COLOURS[col])
    mesh.materials.append(shared)
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = Vector(pivot) if parent else Vector((offset,0,0))
    vertices.clear()
    faces.clear()
    colours.clear()
    smooth.clear()
    return obj


def boots():
    for s in (-1,1):
        x=s*.174
        turned((x,-.041,0),[(0,.091),(.022,.122),(.074,.127),(.129,.101),(.175,.07)],
               'ink',n=14,scale=(1,1.34))
        turned((x,-.041,0),[(.022,.123),(.043,.129),(.054,.129)],'shell',n=14,scale=(1,1.34))
        ball(x,-.175,.089,.066,.027,.026,'plum',8)


def arms(root, s, z):
    # The left and right hosts wave into the space between them.
    for sign in [s,-s]:
        wave = sign==s
        a = Vector((sign*.332,-.056,z))
        b = a+Vector((sign*.205,-.082,-.075))
        c = b+Vector((sign*.078,-.023,.212 if wave else .11))
        rod(a,b,.056,'ink')
        ball(*b,.06,.06,.06,'ink',8)
        rod(b,c,.055,'ink')
        rod(b.lerp(c,.5),b.lerp(c,.85),.074,'jade' if s==1 else 'chilli')
        rod(b.lerp(c,.64),b.lerp(c,.76),.076,'mint' if s==1 else 'yolk',bevel=0)
        if wave:
            ball(*c,.108,.074,.13,'shell',12,sign*.21)
            ball(c.x-sign*.082,c.y-.018,c.z-.014,.059,.053,.079,'shell',10,-sign*.6)
            for i in (-1,0,1):
                ball(c.x+sign*(.018+.058*i),c.y,c.z+.09-.014*i*i,.046,.061,.081,'shell',8,sign*(.17+i*.23))
        else:
            ball(*c,.096,.087,.098,'shell',12)
            ball(c.x-sign*.051,c.y-.054,c.z+.021,.054,.044,.061,'cream',8)
            if s==1:
                # Two plump sauce-glazed rice cakes on one bamboo stick.
                top = c+Vector((-.078,.003,.495))
                rod(c.lerp(top,-.28),top,.017,'sesame')
                for i in range(2):
                    k = .29+i*.304
                    rod(c.lerp(top,k),c.lerp(top,k+.273),.074,'sauce',12)
                    rod(c.lerp(top,k+.199),c.lerp(top,k+.259),.075,'glaze',12)
                    p=c.lerp(top,k+.13)
                    ball(p.x-.016,p.y-.072,p.z,.009,.005,.033,'cream',6,-.13)
            else:
                # Flat metal hotteok press. The handle ends in a wooden bead.
                rod(c+Vector((0,0,-.154)),c+Vector((0,0,.185)),.029,'jade')
                turned(c,[(.17,.059),(.21,.144),(.229,.151),(.246,.137)],'metal',n=14)
                turned(c,[(.221,.153),(.238,.153)],'cream',n=14)
                ball(c.x,c.y,c.z-.15,.049,.047,.043,'toast',8)
        joint(root.name+('Wave' if wave else 'Tool'),0,a,root)


FRONT=(0,-1,0)


def eye(x,y,z,rx,rz):
    ball(x,y,z,rx,.028,rz,'ink',14)
    ball(x-rx*.24,y-.026,z+rz*.37,rx*.35,.009,rx*.36,'white',8)
    ball(x+rx*.3,y-.023,z-rz*.35,rx*.18,.007,rx*.18,'mint',8)


def cup():
    boots()
    turned((0,0,0),[(.102,.257),(.119,.284),(.842,.399),(.879,.372)],'poppy',n=32)
    turned((0,0,0),[(.12,.287),(.171,.297),(.226,.306)],'chilli',n=32)
    turned((0,0,0),[(.19,.303),(.241,.312)],'yolk',n=32)
    turned((0,0,0),[(.245,.313),(.261,.317)],'shell',n=32)
    turned((0,0,0),[(.776,.392),(.801,.396)],'chilli',n=32)
    turned((0,0,0),[(.808,.401),(.828,.431),(.879,.431),(.895,.407)],'shell',n=32)
    turned((0,0,0),[(.885,.375),(.913,.395)],'chilli',n=28)
    ball(0,0,.919,.391,.374,.091,'sauce',16)
    # Rice cakes standing in the sauce, scallion rings, a sliced boiled egg.
    for i,(x,y,dx,dz) in enumerate([(-.254,.067,-.029,.252),(-.127,.177,.05,.302),
                                  (.023,.081,.082,.253),(-.064,-.174,.097,.121),
                                  (.233,.093,.091,.194),(.226,-.133,.088,.092)]):
        a=Vector((x,y,.909))
        b=a+Vector((dx,-.012,dz))
        rod(a,b,.083,'glaze' if i%2 else 'sauce',12)
        rod(a.lerp(b,.82),b,.081,'sesame' if i%2 else 'glaze',12)
    egg=Vector((-.202,-.167,1.049))
    turned(egg,[(-.072,.096),(-.029,.148),(.005,.158),(.026,.139)],'shell',(.15,-.96,.28),20,(.89,1.08))
    ball(-.192,-.192,1.043,.079,.03,.088,'yolk',14)
    ball(-.218,-.219,1.077,.018,.009,.015,'cream',8)
    for p in [(.128,-.232,1.063),(-.302,-.004,1.116),(.043,-.309,.934)]:
        ring(p,(.12,-.64,.76),.057,.018,'onion',11)
    for x in [-.19,.053,.197]:
        ball(x,-.295,.947,.026,.013,.009,'shell',6,x*4)
    for s in [-1,1]:
        ball(s*.236,-.245,.466,.071,.039,.037,'pink')
        a=(s*.102,-.374,.684)
        b=(s*.217,-.326,.719)
        rod(a,b,.022,'ink')
        ball(s*.172,-.286,.321,.018,.017,.018,'yolk',8)
    root=joint('tteok',-.87)
    for s in [-1,1]:
        eye(s*.144,-.344,.559,.061,.09)
    joint('tteokEyes',0,(0,-.344,.559),root)
    ball(0,-.337,.425,.091,.028,.079,'ink',14)
    ball(.008,-.358,.394,.055,.015,.029,'pink')
    ball(-.018,-.358,.464,.039,.009,.013,'shell')
    joint('tteokSmile',0,(0,-.338,.425),root)
    arms(root,1,.525)
    return root


def pancake():
    boots()
    z=.548
    # An unevenly blistered rim and a thin, dark filling seam.
    profile=[(-.176,.29),(-.151,.375),(-.081,.434),(-.027,.459),(.033,.458),
             (.09,.441),(.152,.394),(.173,.324),(.183,.184),(.185,.065)]
    rows=[]
    for depth,r in profile:
        rows.append([(r*cos(t)*(1+.019*sin(7*t)), -depth, z+r*sin(t)*(1+.02*cos(5*t)))
                     for t in [tau*i/32 for i in range(32)]])
    strip([list(map(Vector,row)) for row in rows],'dough')
    turned((0,0,z),[(-.033,.451),(-.014,.467),(.017,.466),(.039,.451)],'toast',FRONT,32)
    turned((0,0,z),[(-.017,.467),(.004,.469)],'crust',FRONT,32)
    # Toast marks run around the curved edge, leaving the face golden.
    for i,(a,b) in enumerate([(.04,.44),(.66,1.48),(1.74,2.13),(2.38,2.97),
                              (3.27,4.24),(4.66,4.99),(5.18,5.80)]):
        arc=[]
        for j in range(10):
            t=a+(b-a)*j/9
            q=.012+.022*sin(j*pi/9)+.005*sin(j*3.7)
            arc.append([Vector(((.359+dr)*cos(t),-d,z+(.359+dr)*sin(t)))
                        for dr,d in [(-q,.161),(-q,.174),(.003,.17),(q,.16),(q,.151)]])
        strip(arc,'toast' if i%3 else 'toffee')
    for x,h,r in [(-.226,.797,.034),(.192,.815,.024),(.252,.764,.038),
                  (.274,.395,.022),(-.207,.352,.027),(-.247,.395,.012)]:
        ball(x,-.17,h,r,.009,r*.68,'toast',8)
    # Sticky filling runs down one edge, with a bright specular dash.
    ball(.374,-.101,.47,.091,.078,.103,'toffee')
    ball(.38,-.157,.465,.072,.034,.092,'honey')
    ball(.405,-.152,.383,.033,.032,.118,'honey')
    ball(.4,-.154,.282,.045,.04,.055,'honey')
    ball(.388,-.19,.294,.01,.008,.023,'cream',8)
    ball(.388,-.189,.476,.016,.009,.044,'yolk',8)
    # Green baker's cap with a tied knot and sesame-coloured badge.
    ball(-.097,0,.948,.329,.18,.148,'jade',18,-.23)
    ball(-.116,-.01,1.017,.322,.181,.164,'leaf',16,-.17)
    ball(-.234,.007,1.171,.096,.072,.063,'jade')
    ball(-.228,-.158,.976,.064,.026,.064,'yolk',12)
    ball(-.207,-.166,.994,.052,.024,.05,'leaf',12)
    # The two brass rims stay put while the eyes blink.
    for s in [-1,1]:
        x=s*.149
        ball(s*.235,-.177,.481,.067,.013,.036,'melon')
        ring((x,-.219,.61),FRONT,.126,.021,'ink',22)
        ring((x,-.23,.61),FRONT,.126,.012,'crust',22,.19,2.68)
        ring((x,-.241,.61),FRONT,.116,.009,'cream',5,1.84,2.47)
        rod((s*.269,-.22,.631),(s*.396,-.123,.647),.018,'ink')
        rod((s*.108,-.184,.778),(s*.193,-.173,.765),.018,'crust')
        ball(s*.089,-.122,.224,.098,.074,.054,'jade',10,s*.2)
        ball(s*.093,-.16,.244,.075,.047,.044,'mint',10,s*.2)
    ball(0,-.184,.244,.05,.053,.054,'chilli')
    rod((-.034,-.22,.629),(.034,-.22,.629),.018,'ink')
    root=joint('honey',.87)
    for s in [-1,1]:
        eye(s*.14,-.189,.601,.043,.063)
    joint('honeyEyes',0,(0,-.19,.60),root)
    ring((0,-.186,.463),FRONT,.095,.019,'ink',11,pi*1.13,pi*1.87)
    for s in [-1,1]:
        ball(s*.088,-.186,.424,.02,.02,.02,'ink',8)
    joint('honeySmile',0,(0,-.19,.404),root)
    arms(root,-1,.537)
    return root


def main():
    global shared
    out, preview = parse_argv()
    reset_scene()
    shared = principled('Painted enamel',0xffffff,roughness=.49,srgb=True)
    nodes=shared.node_tree.nodes
    colour=nodes.new('ShaderNodeVertexColor')
    colour.layer_name='Enamel'
    shared.node_tree.links.new(colour.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
    a,b=cup(),pancake()
    export_glb(out)
    # A slight inward turn for the portrait only.
    a.rotation_euler.z=.18
    b.rotation_euler.z=-.18
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0,0,-.002))
    bpy.context.object.data.materials.append(principled('Counter',0x503960,srgb=True,roughness=.81))
    render_preview(preview,look_at=(0,0,.61),camera_loc=(0,-5.6,1.84),lens=56,res=896,
        lights=[('Awning',(-2.3,-2.2,3.4),190,2.6,0xFFEDC1),('Fill',(2.3,-2.9,2.4),147,2.6,0xFFF6F8),
                ('Lime',(-2,.7,2.75),155,1.6,0x4DEFCF),('Lantern',(1.1,1.1,2.36),195,1.5,0xFF847B)])


if __name__=='__main__':
    main()
