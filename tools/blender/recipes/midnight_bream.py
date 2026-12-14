"""붕어빵 · the runaway red-bean bun on the Mokpo tidal flats.

Two matching iron plates crimped along a wide golden lip. Carve all the
scales around a tapered loaf. Both sides have a cheek and an eye so the
bread can swim either way. The exported character faces glTF -X.
"""
import sys
from math import pi, tau, sin, cos, sqrt
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import midnight_hosts as art
from midnight_hosts import joint, ball, strip
from midnight_tiger import p, cut
from lib import parse_argv, reset_scene, export_glb, principled, render_preview

art.COLOURS.update({
    'tea':0x89321B, 'bean':0x712039, 'caramel':0xB6440E,
    'batter':0xFFAE32, 'waffle':0xED7C16, 'butter':0xFFE491,
    'marigold':0xFFCA4D, 'crisp':0xD35B15, 'shell':0xFFF1A7,
    'rose':0xFE5050, 'iris':0x38152E, 'pupil':0x251325,
})

# x, half-height, toasted crust
profile = [(-1.335,.065,'caramel'),(-1.31,.20,'crisp'),(-1.237,.332,'waffle'),
           (-1.127,.458,'batter'),(-.98,.55,'batter'),(-.76,.632,'batter'),
           (-.52,.68,'batter'),(-.29,.699,'batter'),(-.04,.694,'batter'),
           (.17,.648,'batter'),(.37,.57,'batter'),(.56,.449,'waffle'),
           (.705,.324,'waffle'),(.85,.212,'crisp'),(.99,.158,'caramel')]


def crust(x, z):
    for (a, r, _), (b, u, _) in zip(profile, profile[1:]):
        if x <= b:
            rad = r+(u-r)*(x-a)/(b-a)
            return .653*sqrt(max(.001, rad**2-z**2))
    return .08


def mark(path, width, colour, side, height=0):
    """A rounded relief ribbon along the sloping pastry, in front of the crust."""
    rows=[]
    for i,(x,z) in enumerate(path):
        direction=Vector(path[min(len(path)-1,i+1)])-Vector(path[max(0,i-1)])
        dx,dz=direction.normalized()
        points=[]
        for k in range(5):
            t=tau*k/5
            w=width*(.66 if i==0 or i==len(path)-1 else 1.)
            points.append(p(x-dz*w*cos(t),z+dx*w*cos(t),side*(crust(x,z)+height)+w*sin(t)))
        rows.append(points)
    strip(rows,colour)


def loaf():
    n=24
    start=len(art.colours)
    rows=[[Vector((x,.653*r*cos(tau*i/n),r*sin(tau*i/n))) for i in range(n)] for x,r,_ in profile]
    strip(rows,'batter')
    for j,(_,_,colour) in enumerate(profile):
        for i in range(n):
            c=colour
            if abs(cos(tau*i/n))<.11:
                c='caramel'
            elif sin(tau*i/n)<-.73:
                c='waffle'
            art.colours[start+n*j+i]=c
    # The little flash of dough squeezed out of the iron.
    edge=[(x,r+.018) for x,r,_ in profile]+[(x,-r-.018) for x,r,_ in reversed(profile)]
    cut(edge,.049,.098,'marigold',.028)
    cut([(x*1.013,z*1.012) for x,z in edge],.024,.048,'crisp',.023)
    # Fluted dorsal and pelvic fins.
    cut([(-.39,.59),(-.18,.87),(-.07,.91),(.46,.796),(.626,.694),
         (.462,.464),(.18,.423)],.115,.23,'crisp',.082)
    cut([(-.13,-.63),(.14,-.822),(.37,-.779),(.51,-.646),(.283,-.47)],.096,.192,'crisp',.09)
    for side in [-1,1]:
        for i in range(5):
            ball(-.094+.128*i,side*.116,.749-.022*i,.029,.021,.112,'batter',6,.47,3)
        for i in range(3):
            ball(.16+.103*i,side*.098,-.687+.031*i,.025,.018,.072,'marigold',6,-.3,3)

        # A baked double line around the gill.
        gill=[(-.475+.223*cos(a*.1*pi),.564*sin(a*.1*pi)) for a in range(-5,6)]
        mark(gill,.043,'crisp',side,.003)
        mark([(x-.023,z) for x,z in gill],.021,'marigold',side,.025)
        for j,limit in enumerate([2,2,1,1]):
            for k in range(-limit,limit+1):
                x,z=-.09+j*.213-.108*abs(k)*.34,(k+.18*(j%2))*.197
                if abs(z)>.36 and j==0:continue
                pattern=[(x+.114*cos(i*.19*pi),z+.116*sin(i*.19*pi)) for i in range(-2,3)]
                mark(pattern,.03,'crisp',side,-.006)
                mark([(a-.024,b+.009) for a,b in pattern],.018,'marigold',side,.013)

        # A sunny cheek and tiny red-bean smile on either face.
        ball(-.626,-side*.404,-.109,.134,.035,.076,'rose',10,0,4)
        for i in range(2):
            ball(-.657+i*.058,-side*.438,-.098,.013,.008,.032,'shell',6,.42,3)
        smile=[(-1.208+i*.028,-.062-.086*sin(pi*i/8)) for i in range(9)]
        mark(smile,.029,'bean',side,.014)
        ball(-1.095,-side*.266,-.212,.078,.024,.032,'crisp',8,0,4)
        arch=[(-1.015+i*.042,.335+.076*sin(pi*i/6)) for i in range(7)]
        mark(arch,.025,'caramel',side,.03)
    body=joint('bream',0)
    body.location.z=.822
    return body


def fins(parent):
    cut([(.778,.167),(1.121,.484),(1.515,.621),(1.628,.583),(1.593,.387),
         (1.43,.033),(1.613,-.397),(1.6,-.557),(1.454,-.562),
         (1.118,-.435),(.779,-.16)],.123,.246,'crisp',.124)
    for side in [-1,1]:
        for i in range(-3,4):
            angle=i*.21
            x=1.193+.04*abs(i)
            ball(x,side*.128,.087*i,.198+.035*abs(i),.033,.045,
                 'batter' if i%2 else 'marigold',8,-angle,4)
    joint('breamTail',0,p(.8,0,0),parent)
    for side in [-1,1]:
        for i in range(3):
            ball(-.135,-side*.407,-.192-i*.063,.184-i*.016,.073,.086,
                 ('crisp','batter','waffle')[i],10,.34+i*.16,4)
        ball(-.14,-side*.482,-.212,.102,.013,.025,'butter',8,.32,3)
        joint('breamFin'+('L' if side>0 else 'R'),0,p(-.235,-.155,side*.389),parent)
    for side in [-1,1]:
        for y,r,c in [(.339,.195,'crisp'),(.373,.173,'butter'),(.403,.14,'iris'),(.424,.111,'pupil')]:
            ball(-.827,-side*y,.121,r,.042,r*1.117,c,16,0,5)
        ball(-.87,-side*.463,.18,.049,.019,.05,'white',9,0,4)
        ball(-.771,-side*.464,.063,.022,.011,.022,'white',8,0,3)
    joint('breamEyes',0,p(-.827,.121,0),parent)


def main():
    out,preview=parse_argv()
    reset_scene()
    art.shared=principled('Red bean waffle',0xffffff,roughness=.68,specular=.27,srgb=True)
    tree=art.shared.node_tree
    paint=tree.nodes.new('ShaderNodeVertexColor')
    paint.layer_name='Enamel'
    tree.links.new(paint.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    fins(loaf())
    export_glb(out)
    bpy.ops.mesh.primitive_plane_add(size=60,location=(0,0,-.012))
    bpy.context.object.data.materials.append(principled('Tidal flat',0x138184,srgb=True,roughness=.74))
    render_preview(preview,look_at=(.082,0,.78),camera_loc=(-1.95,-5.48,2.42),lens=59,res=940,
        lights=[('Sun',(-2.2,-3,5.9),275,3.2,0xFFF6DA),('Window',(2.3,-3.9,2.1),142,3,0xFFE4E7),
                ('Lantern',(2.8,2.3,3.4),381,2,0xFFB14D),('Sky',(-2,2.3,2.2),198,1.8,0x7FFFFB)])

if __name__=='__main__':
    main()
