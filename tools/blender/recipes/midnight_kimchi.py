"""Festival-size onggi, with a separate rattling lid. Blender -Y faces glTF +Z."""
import math
import random
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib import BIBLE, export_glb, ground_center_group, parse_argv, principled, render_preview, reset_scene


def palette():
    def glaze(name, color, roughness=.29):
        return principled(name, color, roughness=roughness, specular=.53, srgb=True)
    return {
        'clay': glaze('Onggi • chestnut', 0x76362A),
        'iron': glaze('Onggi • iron glaze', 0x3B1720, .23),
        'amber': glaze('Onggi • amber glaze', 0xB4663D),
        'slip': glaze('Brushed slip', 0xECC384, .39),
        'chili': glaze('Gochugaru', 0xB51319, .26),
        'red': glaze('Kimchi paste', 0xEF321B, .25),
        'orange': glaze('Seasoned ribs', BIBLE['orange'], .32),
        'rib': glaze('Napa stem', 0xFFE8A5, .35),
        'leaf': glaze('Napa greens', 0x91A637, .35),
        'onion': glaze('Scallion', 0x248655, .32),
        'paper': glaze('Rice paper', BIBLE['ink'], .56),
        'yellow': glaze('Sticker yellow', 0xFFDA38, .44),
    }


class Form:
    """Shared verts across wheel-thrown sections and across each folded leaf."""
    def __init__(self):
        self.vertices, self.faces, self.mats = [], [], []

    def row(self, points):
        start = len(self.vertices)
        self.vertices.extend(points)
        return list(range(start, len(self.vertices)))

    def face(self, ids, color):
        self.faces.append(ids)
        self.mats.append(color)

    def bridge(self, a, b, color, closed=True):
        for i in range(len(a) if closed else len(a)-1):
            j = (i+1) % len(a)
            self.face((a[i], a[j], b[j], b[i]), color if type(color) is str else color[i])

    def lathe(self, profile, count):
        for i, (r, z, color) in enumerate(profile):
            row = self.row([(r*cos(tau*j/count), r*sin(tau*j/count), z) for j in range(count)])
            if i:
                self.bridge(prev, row, color)
            else:
                self.face(row[::-1], color)
            prev = row
        self.face(row, color)

    def scatter(self, center, a, b, c, color):
        # A softly faceted seasoning fleck. Its axes follow the leaf surface.
        p = Vector(center)
        row = self.row([p+a, p+b, p-a, p-b])
        high, low = self.row([p+c, p-c])
        for i in range(4):
            self.face((row[i-1], row[i], high), color)
            self.face((row[i], row[i-1], low), color)

    def object(self, name, colors):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        keys = list(dict.fromkeys(self.mats))
        for key in keys:
            mesh.materials.append(colors[key])
        for face, key in zip(mesh.polygons, self.mats):
            face.material_index = keys.index(key)
            face.use_smooth = len(face.vertices) == 4
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


# Radius, height, glaze arriving at this ring. The returned rim is open.
JAR = [
    (.37, .00, 'iron'), (.397, .005, 'iron'), (.406, .025, 'iron'), (.409, .056, 'amber'),
    (.435, .078, 'iron'), (.485, .125, 'clay'), (.518, .18, 'clay'), (.541, .225, 'iron'),
    (.548, .244, 'slip'), (.558, .274, 'iron'), (.591, .373, 'clay'), (.616, .5, 'clay'),
    (.624, .615, 'clay'), (.618, .705, 'clay'), (.604, .79, 'clay'), (.598, .812, 'iron'),
    (.595, .821, 'amber'), (.559, .922, 'iron'), (.554, .934, 'amber'), (.518, .985, 'clay'),
    (.452, 1.038, 'clay'), (.397, 1.068, 'amber'), (.366, 1.094, 'iron'), (.366, 1.126, 'clay'),
    (.393, 1.139, 'iron'), (.4, 1.157, 'iron'), (.398, 1.18, 'amber'), (.38, 1.193, 'iron'),
    (.348, 1.19, 'iron'), (.332, 1.175, 'iron'), (.326, 1.1, 'iron'),
]


def jar_surface(theta, z, offset=.003):
    for (r1, z1, _), (r2, z2, _) in zip(JAR, JAR[1:]):
        if z1 <= z <= z2:
            radius = r1 + (r2-r1) * (z-z1)/(z2-z1) + offset
            return Vector((radius*sin(theta), -radius*cos(theta), z))
    raise ValueError(z)


def decorate(jar):
    # A double, gently broken wave made by a brush on the spinning shoulder.
    for a, thickness, material in [(1, .009, 'slip'), (-1, .004, 'amber')]:
        def edge(i, side):
            t = i*tau/144
            return jar_surface(t, .872 + a*.032*sin(t*12) + side*thickness*(1+.34*cos(12*t)), .004 + a*.001)
        jar.bridge(*[jar.row([edge(i, sign) for i in range(144)]) for sign in (-1, 1)], material)
    for i in range(24):
        t = (i+.5)*tau/24
        points = [jar_surface(t+dx, .872+dz, .006) for dx, dz in ((-.021, 0), (0, -.011), (.021, 0), (0, .012))]
        jar.face(jar.row(points), 'slip')
    # Pressed clay lug handles, returning into the belly on both sides.
    for sign in [-1, 1]:
        for i in range(11):
            a = (i/10-.5)*math.pi
            c = Vector((sign*(.525+.16*cos(a)), 0, .868+.079*sin(a)))
            out = Vector((sign*cos(a), 0, sin(a)))
            row = jar.row([c + out*(.036*cos(tau*j/8)) + Vector((0, sign*.066*sin(tau*j/8), 0)) for j in range(8)])
            if i:
                jar.bridge(prev, row, ['amber', 'clay', 'iron', 'iron', 'iron', 'iron', 'clay', 'amber'])
            prev = row


def sticker(jar):
    # A bright curved paper seal. Letterforms are drawn from strokes so the
    # exported lettering is independent of installed fonts on both ends.
    def point(x, y, h):
        return jar_surface(x/.61, .572+y+.073*x, h)

    def oval(w, h, offset, material):
        for i in range(25):
            t = -math.pi/2 + (.003 + (math.pi-.006)*i/24)
            x = w*sin(t)
            row = jar.row([point(x, h*cos(t)*y/3, offset) for y in range(-3, 4)])
            if i:
                jar.bridge(row, previous, material, False)
            previous = row
    oval(.383, .204, .005, 'paper')
    oval(.367, .191, .009, 'chili')
    oval(.349, .175, .013, 'yellow')

    def polygon(coordinates, ink='chili'):
        jar.face(jar.row([point(x, y, .021) for x, y in coordinates]), ink)

    def stroke(x, y, u, v, width=.031):
        p = complex(x, y)
        q = complex(u, v)
        d = (q-p)/abs(q-p)*width*.5
        line = [p-d*(1+1j), q+d*(1-1j), q+d*(1+1j), p-d*(1-1j)]
        polygon([(z.real, z.imag) for z in line])

    # 김
    stroke(-.192, .087, -.096, .087)
    stroke(-.096, .087, -.096, .016)
    stroke(-.038, .103, -.038, .006)
    stroke(-.168, -.029, -.04, -.029)
    stroke(-.168, -.099, -.04, -.099)
    for x in (-.168, -.04):
        stroke(x, -.029, x, -.099)
    # 치
    stroke(.062, .089, .098, .089, .029)
    stroke(.035, .038, .127, .038)
    stroke(.162, .1, .162, -.098, .034)
    stroke(.082, .029, .028, -.071, .034)
    stroke(.075, -.005, .122, -.066, .033)
    for x in [-.267, .249]:
        for side in [-1, 1]:
            polygon([(x+dx, side*.04+dy) for dx, dy in ((-.022, 0), (0, -.033), (.022, 0), (0, .033))], 'onion')


def kimchi(jar):
    rng = random.Random(41)
    jar.lathe([(.332, 1.124, 'chili'), (.34, 1.197, 'chili'), (.29, 1.265, 'red'),
               (.19, 1.315, 'red'), (.075, 1.35, 'red')], 24)

    def leaf(yaw, length, drop, width, peak, phase, green=False):
        forward = Vector((sin(yaw), -cos(yaw), 0))
        across = Vector((cos(yaw), sin(yaw), 0))
        up = Vector((0, 0, 1))
        # The steeper fall near the rim lays each leaf over the folded bundle
        # below it. Its tangent gives a continuous local frame for the ribs.
        a = .03*forward + 1.275*up
        b = .37*forward + (1.368+peak)*up
        c = .424*forward + (1.305+peak)*up
        d = length*forward + (1.29-drop)*up
        for i in range(13):
            t = i/12
            u = 1-t
            center = u**3*a + 3*u*u*t*b + 3*u*t*t*c + t**3*d + across*.036*sin(t*5+phase)
            direction = u*u*(b-a) + 2*u*t*(c-b) + t*t*(d-c)
            normal = direction.cross(across).normalized()
            section = []
            for j in range(-4, 5):
                s = j/4
                w = width * (.34+.75*sin(t*2.38)) * (.98+.087*sin(i*1.73+phase))
                fold = cos(s*math.pi*2.1 + .7*sin(t*5)) * .013
                edge = s*s*(.023+.018*cos(i*1.72+s*3+phase))
                p = center + across*(w*s) + normal*(fold + edge)
                if i == 12:
                    p += direction.normalized() * (.013*sin(8*s+phase)-.031*s*s)
                section.append(p)
            row = jar.row(section)
            if i:
                stem = 'rib' if i < 7 + round(3*cos(phase)) else 'orange'
                color = 'leaf' if green and i > 7 else 'red'
                edge = 'onion' if green and i > 8 else 'chili'
                jar.bridge(row, prev, [edge, color, 'red', stem, stem, 'orange', color, edge], False)
            if i >= 7:
                at = section[rng.choice([2, 3, 5, 6])] + normal*.004
                jar.scatter(at, across*.016, -direction.normalized()*.008, normal*.006, rng.choice(['chili', 'rib', 'onion']))
            prev = row

    for i, yaw in enumerate([-2.65, 2.1, 1.6, -1.55, 1.08, -.98, .59, -.54, .03]):
        long = i in [3, 4, 7]
        leaf(yaw, .516 + (.085 if long else 0), .178+(.139 if long else 0) + .02*sin(i*3.41),
             .148, -.05 + .011*i, i*1.7, i in [1, 4, 7])
    for i, yaw in enumerate([-1.36, .96, -.58, .27]):
        leaf(yaw, .525+.036*cos(i), .114-.035*sin(i), .119, .074+.015*i, -i*2, i == 0)


def build():
    colors = palette()
    jar = Form()
    jar.lathe(JAR, 40)
    decorate(jar)
    sticker(jar)
    first_leaf = len(jar.vertices)
    kimchi(jar)
    cap = Form()
    cap.lathe([
        (.066, .012, 'iron'), (.293, .004, 'iron'), (.39, -.046, 'iron'), (.399, -.081, 'iron'),
        (.414, -.089, 'iron'), (.438, -.08, 'amber'), (.444, -.06, 'iron'), (.443, -.023, 'iron'),
        (.436, -.014, 'slip'), (.417, .007, 'clay'), (.32, .049, 'clay'), (.232, .068, 'amber'),
        (.19, .073, 'clay'), (.181, .102, 'iron'), (.163, .108, 'amber'), (.153, .1, 'iron'),
        (.146, .082, 'clay'), (.053, .077, 'clay')
    ], 36)
    lid = cap.object('lid', colors)
    lid.location = (.065, .048, 1.411)
    lid.rotation_euler = (-.404, .229, 0)
    # Press the folds down where the tilted lid seats. The leaf tips that
    # extend beyond the lip can curl freely. This also holds viewed from above.
    bpy.context.view_layer.update()
    inverse = lid.matrix_world.inverted()
    for i in range(first_leaf, len(jar.vertices)):
        p = inverse @ Vector(jar.vertices[i])
        r = math.hypot(p.x, p.y)
        limit = -.004 - .074*max(0, min(1, (r-.215)/.19))
        p.z -= max(0, p.z-limit)*max(0, min(1, (.505-r)/.065))
        jar.vertices[i] = lid.matrix_world @ p
    body = jar.object('midnight_kimchi', colors)
    ground_center_group([body, lid], keep_transform=['lid'])
    assert sum(len(p.vertices)-2 for ob in [body, lid] for p in ob.data.polygons) < 10000


def main():
    out, preview = parse_argv()
    reset_scene()
    build()
    export_glb(out)
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -.003))
    bpy.context.object.data.materials.append(principled('Backdrop', 0x302039, srgb=True, roughness=.67))
    render_preview(preview, look_at=(0, 0, .797), camera_loc=(1.03, -3.6, 2.04), lens=70, res=896,
                   lights=[('Softbox', (-1.85, -2.15, 3.1), 144, 1.9, BIBLE['warm_white']),
                           ('Front', (1.7, -2.4, 1.9), 83, 1.9, 0xFFECD9),
                           ('Harbor', (2, .91, 2.6), 198, 1.1, 0x62D5F1),
                           ('Sign', (-1.35, 1.4, 1.4), 137, .91, 0xFF6453)])


if __name__ == '__main__':
    main()
