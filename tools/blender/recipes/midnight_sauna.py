"""소금찜질방 · a salt sauna wearing a giant rolled 양머리 towel.

Metres, front toward -Y. Work in street coordinates, then raise everything
two metres so the submerged retaining wall sets the GLB's floor at zero.
The sign painter gets 8.40 x 1.46 m of cream enamel at (0, -5.28, 4.82).
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib import export_glb, hex_rgba, parse_argv, principled, render_preview, reset_scene

paints = {
    'ink':0x291D38, 'plum':0x48263E, 'brown':0x733743, 'ox':0x982B36,
    'cherry':0xCD3240, 'red':0xF4473B, 'coral':0xFF8261, 'melon':0xFFAB81,
    'brass':0xDF893B, 'honey':0xFFBC44, 'lemon':0xFFDF75, 'cream':0xFFF0CD,
    'milk':0xFFF8E4, 'peach':0xE6AE7D, 'sand':0xCF8E5A, 'grout':0x738E84,
    'pool':0x164654, 'pine':0x155D5E, 'jade':0x0E8079, 'teal':0x12A693,
    'foam':0x4BCDB1, 'mint':0x91E3C8, 'salt':0xCAEFCD, 'night':0x18324A,
    'blue':0x345784, 'denim':0x1477A0, 'sky':0x59A9C7, 'white':0xFFFFFF,
    'lamp':0xFFDB85, 'pink':0xFF388B, 'green':0x3BFFC3,
}
# node name, glow in linear RGB, luminance. All non-luminous finishes
# share one vertex-painted ceramic material.
finishes = {
    'tile':('saunaTile',None,0), 'lamp':('saunaGlass',0xFF731D,.65),
    'pink':('saunaPink',0xFF063A,2.55), 'green':('saunaMint',0x05FF89,2.05),
}
panels = {name:[] for name in finishes}
rng = Random(9712)
front = Vector((0,-1,0))
up = Vector((0,0,1))


def face(points, colour):
    bucket = colour if colour in finishes else 'tile'
    panels[bucket].append((points, colour))


def emit():
    for key, batch in panels.items():
        name, glow, strength = finishes[key]
        mat = principled(name, 0xffffff, roughness=.46, specular=.34, srgb=True,
                         emission_hex=glow, emission_strength=strength)
        tree = mat.node_tree
        paint = tree.nodes.new('ShaderNodeVertexColor')
        paint.layer_name = 'Glaze'
        tree.links.new(paint.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])
        vertices, faces, colours = [], [], []
        for points, col in batch:
            faces.append(tuple(range(len(vertices), len(vertices)+len(points))))
            vertices.extend((x,y,z+2) for x,y,z in points)
            colours.extend([hex_rgba(paints[col])] * len(points))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        if mesh.validate(verbose=True):
            raise ValueError('Invalid bathhouse geometry in '+name)
        attr = mesh.color_attributes.new(name='Glaze', type='BYTE_COLOR', domain='POINT')
        for item, rgba in zip(attr.data, colours):
            item.color_srgb = rgba
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)


def panel(shape, y, colour):
    face([(x,y,z) for x,z in shape], colour)


def rectangle(x, y, z, w, h, colour):
    a,b = w/2,h/2
    panel([(x-a,z-b),(x+a,z-b),(x+a,z+b),(x-a,z+b)], y, colour)


def relief(shape, y, depth, colour):
    # The shape runs counterclockwise in a front elevation.
    a = [(x,y,z) for x,z in shape]
    b = [(x,y+depth,z) for x,z in shape]
    face(a, colour)
    face(b[::-1], colour)
    for i in range(len(shape)):
        face([a[i-1],b[i-1],b[i],a[i]], colour)


def box(x, y, z, w, d, h, colour):
    a,b = w/2,h/2
    relief([(x-a,z-b),(x+a,z-b),(x+a,z+b),(x-a,z+b)], y-d/2, d, colour)


def bezel(x, y, z, w, h, d, r, colour):
    points = []
    for i,(s,t) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for j in range(4):
            a = (i+j/3)*pi/2
            points.append((x+s*(w/2-r)+r*cos(a),z+t*(h/2-r)+r*sin(a)))
    relief(points, y, d, colour)


def skin(rings, colour, caps=True):
    for a,b in zip(rings,rings[1:]):
        for i in range(len(a)):
            face([a[i-1],a[i],b[i],b[i-1]], colour)
    if caps:
        face(rings[0][::-1], colour)
        face(rings[-1], colour)


def rod(a, b, r, colour, n=8, top=None):
    a,b = Vector(a),Vector(b)
    normal = (b-a).normalized()
    u = Vector((1,0,0)) if abs(normal.x)<.85 else up
    v = normal.cross(u).normalized()
    u = v.cross(normal)
    rows = [[p+(u*cos(i*tau/n)+v*sin(i*tau/n))*radius for i in range(n)]
            for p,radius in [(a,r),(b,r if top is None else top)]]
    skin(rows,colour)


def tube(xz, y, r, colour, n=6, closed=False):
    # Neon and kiln trim bent in a vertical plane.
    path = [Vector((x,y,z)) for x,z in xz]
    rows = []
    for i,p in enumerate(path):
        a = path[i-1] if i or closed else p
        b = path[(i+1)%len(path)] if i<len(path)-1 or closed else p
        v = (b-a).normalized().cross(front)
        rows.append([p+(front*cos(j*tau/n)+v*sin(j*tau/n))*r for j in range(n)])
    if closed:rows.append(rows[0])
    skin(rows,colour,not closed)


def circle(x,z,r,n=32):
    return [(x+r*cos(i*tau/n),z+r*sin(i*tau/n)) for i in range(n)]


def masonry():
    box(0,0,-.934,16,11,2.132,'pool')
    box(0,0,.138,15.98,10.98,.094,'jade')
    box(0,0,.196,15.89,10.93,.065,'salt')
    box(0,.38,3.03,15.4,9.70,5.62,'grout')
    # Individual glazed tile faces. Cool sea-glass courses at the foot,
    # a buff cornice and a broken line of red tile in the middle.
    lower = ['pine','jade','jade','teal']
    upper = ['salt','mint','salt','mint','salt']
    for j in range(16):
        z = .425+.34*j
        course = lower if j<4 else upper if j>5 else (['cream'] if j==4 else ['red','cherry'])
        for i in range(38):
            x = (i-18.5)*.4
            col = rng.choice(course)
            if abs(x)>2.25 or j>8:
                rectangle(x,-4.485,z,.381,.322,col)
            if j<6:
                face([(x+.19,5.235,z-.16),(x-.19,5.235,z-.16),
                      (x-.19,5.235,z+.16),(x+.19,5.235,z+.16)],col)
        for s in [-1,1]:
            x = s*7.716
            for i in range(24):
                y = .38+(i-11.5)*.4
                if 6<=j<13 and i in range(4,20):
                    col = rng.choice(['mint','mint','foam','teal']) if j<10 else rng.choice(upper)
                else:
                    col = rng.choice(course)
                a,b = y-.19*s,y+.19*s
                face([(x,a,z-.16),(x,b,z-.16),(x,b,z+.16),(x,a,z+.16)],col)
    box(0,5.24,4.04,15.28,.048,3.48,'mint')
    for z,col,h in [(.38,'pool',.2),(1.57,'pine',.08),(2.25,'cream',.13),
                    (5.56,'ox',.17),(5.72,'red',.17),(5.86,'honey',.12)]:
        box(0,.38,z,15.58,9.89,h,col)
    for s in [-1,1]:
        # Inset piers and bronze downpipes at each end of the front.
        for x in [2.44,7.35]:
            box(s*x,-4.615,2.99,.33,.42,5.52,'pine')
            box(s*x,-4.843,3,.19,.054,5.47,'foam')
            for z,w,h,col in [(.54,.53,.6,'pool'),(.91,.47,.15,'brass'),
                              (3,.53,.2,'ox'),(3.17,.62,.14,'red'),(5.45,.54,.23,'honey')]:
                box(s*x,-4.644,z,w,.56,h,col)
        rod((s*7.62,-4.53,.23),(s*7.62,-4.53,5.83),.09,'brass')
        for z in [1.3,3.4,4.9]:
            rod((s*7.62,-4.53,z),(s*7.62,-4.53,z+.105),.119,'pool')
        # Recessed, amber-lit clerestory and repeating cast concrete fins.
        box(s*7.74,.33,4.17,.105,7.64,1.76,'pool')
        for i in range(9):
            y = .33+.833*(i-4)
            box(s*7.81,y,4.17,.052,.71,1.42,'lamp' if i%4 else 'peach')
            box(s*7.86,y-.4,4.17,.208,.07,1.73,'cream')
        for z in [3.31,4.04,5.02]:
            box(s*7.86,.33,z,.23,7.82,.105,'ox' if z==3.31 else 'cream')
        # Rear boiler-house service windows.
        box(s*4.43,5.29,4.05,5.01,.15,1.66,'pine')
        for j in range(6):
            box(s*(2.46+.791*j),5.377,4.07,.694,.034,1.29,'lamp' if j%3 else 'peach')
        box(s*4.43,5.40,4.04,4.87,.041,.06,'pool')
        box(s*4.43,5.34,3.19,5.16,.227,.17,'ox')
    box(0,5.297,1.59,2.18,.16,2.72,'pool')
    for x in [-.494,.494]:
        box(x,5.395,1.54,.944,.067,2.6,'jade')
        for z in [2.11,2.32,2.53]:box(x,5.44,z,.74,.075,.094,'pine')


def window(x):
    # An arched opening with a fanlight over a display of towels or eggs.
    for y,w,b,h,col in [(-4.68,2.02,.68,1.06,'pool'),(-4.729,1.91,.78,.97,'cream'),
                        (-4.764,1.79,.87,.87,'brown'),(-4.782,1.71,.94,.81,'lamp')]:
        arch = [(x-w,b),(x+w,b)]
        arch += [(x+w*cos(i*pi/14),2.06+h*sin(i*pi/14)) for i in range(15)]
        relief(arch,y,.235,col)
    for i in range(1,8):
        a = pi*i/8
        rod((x,-4.805,2.06),(x+1.73*cos(a),-4.805,2.06+.815*sin(a)),.029,'brown',5)
    for w,z,col in [(3.62,2.06,'brown'),(3.79,1.06,'brown'),(3.93,.88,'brass')]:
        box(x,-4.82,z,w,.132,.081,col)
    for i in range(-2,3):
        box(x+.655*i,-4.805,1.53,.054,.069,1.07,'brown')
    box(x,-4.954,.97,4.06,.50,.135,'cream')
    box(x,-4.945,.837,3.83,.432,.141,'jade')
    for s in [-1,1]:
        box(x+1.48*s,-4.865,.588,.124,.373,.42,'pine')
    if x<0:
        for i,col in enumerate(['jade','cherry','denim','coral']):
            for j in range(2+i%2):
                xc = x+(i-1.5)*.686
                bezel(xc,-5.104,1.119+.168*j,.644,.165,.311,.075,col if j!=1 else 'cream')
                rectangle(xc+.147,-5.108,1.119+.168*j,.051,.164,'honey')
    else:
        for j in range(3):
            xc = x-1.13+1.13*j
            for k in range(3):
                egg = [(xc+(k-1)*.295+.123*cos(i*tau/10),
                        1.26+.168*sin(i*tau/10)) for i in range(10)]
                relief(egg,-5.046,.184,'cream' if k==1 else 'sand')
            bezel(xc,-5.095,1.135,.97,.167,.27,.077,'ox')
            rectangle(xc,-5.109,1.17,.92,.033,'lemon')
    # Fluted round glass over each spring arch.
    x *= 1.17
    for y,r,col in [(-4.659,.853,'pine'),(-4.73,.755,'brass'),(-4.79,.657,'lamp')]:
        relief(circle(x,4.41,r,20),y,.194,col)
    for j in range(8):
        a = j*tau/8
        rod((x,-4.807,4.41),(x+.66*cos(a),-4.807,4.41+.66*sin(a)),.025,'brown',5)
    relief(circle(x,4.41,.159,12),-4.86,.076,'red')


def entry():
    box(0,-4.63,1.806,4.48,.26,3.167,'ink')
    for s in [-1,1]:
        box(s*1.067,-4.773,1.74,2.01,.102,2.92,'brown')
        rectangle(s*1.067,-4.838,1.77,1.917,2.75,'lamp')
        for z in [.78,2.63]:
            box(s*1.067,-4.858,z,1.94,.093,.092,'brass')
        rod((s*.203,-4.904,1.073),(s*.203,-4.904,1.732),.054,'brass')
        # Two divided cloth panels per side, lifting toward the opening.
        for piece in range(2):
            cloth = ['red','cherry','red','coral'] if s<0 else ['teal','jade','teal','foam']
            rows = []
            for f in [0,.049,.11,.59,.81,.858,.89,.94,1]:
                row = []
                for j in range(9):
                    u = j/8
                    shift = (.49 if not piece else .06)*f*f
                    x = .058+piece*1.035+.961*u+shift*(1-u)
                    y = -5.032-.105*f+.061*cos(u*4*pi+f)
                    z = 3.067-f*(1.856+.054*sin(u*2*pi)-(.387 if not piece else 0)*(1-u))
                    row.append((s*x,y,z))
                rows.append(row)
            for k,(a,b) in enumerate(zip(rows,rows[1:])):
                for j in range(8):
                    col = 'cream' if k in (1,4,6) else cloth[j%4]
                    face([a[j],b[j],b[j+1],a[j+1]][::s],col)
            x = s*(.638+1.02*piece)
            panel([(x,2.035),(x+.206,2.289),(x,2.543),(x-.206,2.289)],-5.176,'cream')
            panel([(x,2.152),(x+.114,2.289),(x,2.426),(x-.114,2.289)],-5.183,'honey')
    box(0,-5.06,.265,4.358,.736,.142,'pool')
    box(0,-5.154,.343,3.782,.456,.018,'red')
    rod((-2.234,-5.055,3.116),(2.234,-5.055,3.116),.079,'honey')
    for s in [-1,1]:
        window(4.929*s)


def awning():
    # An enamel half-barrel with a rolled brass lip and a scalloped edge.
    count = 27
    width = 14.84/count
    for i in range(count):
        x = (i-count//2)*width
        base = 'red' if i%2==0 else 'cream'
        left,right = x-width/2,x+width/2
        curve = [(-4.48-.864*sin(j*pi/14),3.283+.574*cos(j*pi/14)) for j in range(8)]
        for (y,z),(v,w) in zip(curve,curve[1:]):
            face([(left,v,w),(right,v,w),(right,y,z),(left,y,z)],base)
        petal = [(x+.273*cos(j*pi/9),3.209+.151*sin(j*pi/9)) for j in range(9,19)]
        petal.extend([(right,3.292),(left,3.292)])
        relief(petal,-5.352,.092,'cherry' if i%2==0 else 'peach')
        if i%2==0:
            relief(circle(x,3.196,.052,8),-5.38,.032,'lamp')
        if i in (0,count-1):
            side = left if i==0 else right
            pts = [(side,y,z) for y,z in curve]+[(side,-4.48,3.283)]
            face(pts[::-1] if i==0 else pts,'ox')
    box(0,-4.9,3.272,14.82,.839,.053,'ox')
    rod((-7.44,-5.347,3.298),(7.44,-5.347,3.298),.042,'honey')
    rod((-7.34,-5.37,3.368),(7.34,-5.37,3.368),.029,'pink')
    # Clear, flat centre reserved for the live sign painter.
    for y,w,h,d,r,col in [(-5.08,8.989,1.918,.66,.312,'ox'),(-5.151,8.80,1.81,.205,.255,'honey'),
                          (-5.218,8.63,1.668,.193,.199,'pool'),(-5.28,8.4,1.46,.152,.092,'cream')]:
        bezel(0,y,4.82,w,h,d,r,col)
    for x in [-4.27,4.27]:
        for z in [4.37,4.82,5.27]:
            relief(circle(x,z,.035,8),-5.239,.032,'lamp')


def roof():
    # Shallow blue-green giwa hip roof. The ribs run down to the eaves,
    # where each small cylindrical cover tile has a golden end stamp.
    box(0,.05,5.974,15.916,10.679,.187,'pool')
    for s in [-1,1]:
        def roofpoint(u,v):
            return (u*(7.95-2.39*v),.05+s*5.32*(1-v),6.063+1.91*v)
        tint = ['pine','jade','pine','pool','jade']
        face([roofpoint(-1,0),roofpoint(1,0),roofpoint(1,1),roofpoint(-1,1)][::-s],'night')
        for i in range(40):
            a,b = i*.05-1,(i+1)*.05-1
            for j in range(10):
                c,d = (j+.02)*.1,(j+.969)*.1
                pts=[roofpoint(u,v) for u,v in [(a,c),(b,c),(b,d),(a,d)]]
                face([(x,y,z+.022) for x,y,z in pts][::-s],rng.choice(tint))
            if i:
                a0,b0 = roofpoint(a,0),roofpoint(a,1)
                rod(a0,b0,.074,'teal' if i%3 else 'jade',6)
                if s<0:
                    relief(circle(a0[0],6.063,.054,7),-5.307,.041,'honey')
        end = [(s*7.95,-5.27,6.063),(s*7.95,5.37,6.063),(s*5.56,.05,7.973)]
        face(end[::s],'pine')
        for j in range(1,24):
            y = .05+5.32*(j/12-1)
            rod((s*7.933,y,6.061),end[2],.049,'jade',5)
        for a in end[:2]:
            # Hand-bent ridge flashing stops just inside the eaves.
            e = (s*7.82,a[1]*.987,6.189)
            rod(e,(s*5.56,.05,8.05),.144,'pool')
    rod((-5.883,.05,8.044),(5.883,.05,8.044),.221,'pool',10)
    for s in [-1,1]:
        rod((5.55*s,.05,8.048),(5.94*s,.05,8.193),.269,'teal',10,.219)
    # Secondary boiler vents on the roof opposite the stack.
    for x,y,z in [(4.48,1.67,8.47),(5.51,2.09,8.15)]:
        rod((x,y,6.5),(x,y,z),.357,'brass',12)
        rod((x,y,z-.37),(x,y,z-.11),.37,'plum',12)
        rod((x,y,z-.084),(x,y,z+.161),.515,'teal',12,.138)
        rod((x,y,z-.161),(x,y,z-.084),.515,'pool',12)


def stack():
    x,y = -5.63,1.56
    def radius(z):return 1.365-.073*(z-6.1)
    def hoop(z,h,r,c):
        rod((x,y,z),(x,y,z+h),r,c,20)
    # Staggered brick courses in a tapered kiln. Paint the joints directly
    # in the same cone facet planes, with a small reveal above dark mortar.
    n = 20
    rod((x,y,6.05),(x,y,13.91),radius(6.05)-.032,'brown',n,radius(13.91)-.032)
    for j in range(21):
        low = 6.74+.332*j
        def p(i,z):
            a = (i+j%2*.5)*tau/n
            return x+radius(z)*cos(a),y+radius(z)*sin(a),z
        for i in range(n):
            col = rng.choice(['ox','cherry','cherry','red']) if j%6 not in (0,1) else 'cream'
            face([p(i+.023,low),p(i+.977,low),p(i+.977,low+.31),p(i+.023,low+.31)],col)
    for z in [8.65,10.65,12.66]:
        hoop(z,.124,radius(z)+.058,'pool')
        hoop(z+.114,.056,radius(z)+.043,'brass')
    for z,h,r,c in [(13.59,.215,.949,'pool'),(13.816,.069,.995,'green'),
                    (13.877,.202,1.086,'pine'),(14.079,.119,1.117,'brass'),
                    (14.198,.002,.823,'ink')]:
        hoop(z,h,r,c)
    for s in [-1,1]:
        rod((x+1.39,y+s*.268,7.05),(x+.983,y+s*.268,13.54),.045,'pool')
    for i in range(16):
        z = 7.44+.391*i
        u = x+1.39-.407*(z-7.05)/6.49
        rod((u,y-.292,z),(u,y+.292,z),.034,'honey',5)


def crest():
    # A pair of rolled sauna towels forms the curled ends of the sign.
    # Their thin stripes continue up and over the central steam medallion.
    z = 8.371
    for s in [-1,1]:
        rod((1.83*s,-4.15,6.05),(1.83*s,-4.15,z),.163,'pine')
        for j in range(3):
            x = s*(3.24-.27*j)
            w = 3.46-.51*j
            bezel(x,-4.87,6.34+j*.291,w,.255,.49,.121,'honey' if j==1 else 'ox')
            bezel(x,-4.9,6.34+j*.291,w-.1,.081,.053,.039,'lamp')
        x = s*2.91
        for y,r,col in [(-4.47,1.14,'brown'),(-4.637,1.09,'peach'),(-4.691,1.017,'cream')]:
            rod((x,y+.94,z),(x,y,z),r,col,28)
        spiral = []
        for j in range(38):
            a = 1.09+tau*1.55*j/37
            radius = .965-.87*j/37
            spiral.append((x+s*radius*cos(a),z+radius*sin(a)))
        tube(spiral,-4.711,.104,'melon')
        tube(spiral,-4.781,.071,'red')
        for j in range(3):
            a = s*(3.18+.185*j)
            relief(circle(a,6.721+j*.085,.039,6),-4.99,.15,'lamp')
    for r,y,w,col in [(2.356,-4.42,.373,'peach'),(2.407,-4.536,.237,'cream'),
                      (2.535,-4.714,.044,'coral'),(2.621,-4.66,.038,'cherry')]:
        tube([(r*cos(i*pi/26),z+r*sin(i*pi/26)) for i in range(27)],y,w,col,8)
    for y,r,d,col in [(-4.868,2.302,.662,'ox'),(-4.933,2.236,.115,'honey'),
                      (-4.986,2.109,.114,'pool'),(-5.034,1.937,.115,'night')]:
        rod((0,y+d,z),(0,y,z),r,col,48)
    for i in range(34):
        a = i*tau/34
        relief(circle(2.166*cos(a),z+2.166*sin(a),.037,6),-4.957,.038,'brass')
    tube(circle(0,z,2.019,48),-5.019,.052,'green',closed=True)
    # Bent neon ♨. Keep the mint pool and the three steam curls separate
    # from the glazing so they still read against an unlit wall at dusk.
    rim = [(1.436*cos(a),z-.828+.504*sin(a)) for a in [2.33+i*4.76/34 for i in range(35)]]
    tube(rim,-5.15,.098,'green')
    for x in [-.65,0,.65]:
        steam = [(x+.169*sin(i*pi/8-.927),z-.781+i*(.137 if not x else .119)) for i in range(17)]
        tube(steam,-5.148,.097,'pink',8)
        for a,b in [steam[0],steam[-1]]:
            relief(circle(a,b,.089,9),-5.208,.122,'pink')


def main():
    out,preview = parse_argv()
    reset_scene()
    masonry()
    entry()
    awning()
    roof()
    stack()
    crest()
    emit()
    export_glb(out)
    # Curved studio floor and lights stay out of the GLB.
    profile = [(-50,1.99)]+[(13+9*sin(i*pi/36),10.99-9*cos(i*pi/36)) for i in range(19)]+[(22,70)]
    mesh = bpy.data.meshes.new('Cyclorama')
    mesh.from_pydata([(x,y,z) for y,z in profile for x in [-60,60]],[],
                     [(i,i+1,i+3,i+2) for i in range(0,2*len(profile)-2,2)])
    for polygon in mesh.polygons:polygon.use_smooth = True
    mesh.materials.append(principled('After rain',0x41345B,srgb=True,roughness=.68))
    bpy.context.collection.objects.link(bpy.data.objects.new('Cyclorama',mesh))
    render_preview(preview, look_at=(0,0,8.373), camera_loc=(11.7,-34.1,15.9), lens=56,
                   res=1160, world_strength=.55, lights=[
                       ('Evening',(8,-15,24),3590,12,0xFFF2CC),
                       ('Milk tea',(-11,-15,12),1930,12,0xFFE6C1),
                       ('Shore',(12,5,22),5490,9,0x85D5FF),
                       ('Kiln',(-11,4,21),3740,9,0xFF9277)])


if __name__=='__main__':
    main()
