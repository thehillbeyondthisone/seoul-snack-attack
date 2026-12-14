"""구운 달걀 · baked egg in a rolled lamb-head sauna towel.

The towel unbuttons as a single draw for Bori's helmet. +Z up, -Y front.
"""
import sys
from math import pi, tau, sin, cos, sqrt
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import midnight_hosts as art
from midnight_hosts import joint, ball, turned, ring
from lib import parse_argv, reset_scene, export_glb, principled, render_preview

art.COLOURS.update({
    'baked':0xF4A753,'husk':0xD57335,'nut':0xAE461D,'light':0xFFD587,
    'flushed':0xFF5A43,'eye':0x381937,'iris':0x661B2E,'candy':0xFF8AA9,
    'terry':0xFFC1CC,'rim':0xFFE9D4,'berry':0xC02455,'thread':0xF94C76,
})


def brush(points,r,col,n=6):
    """An unbroken soft cord following a curve on the front of the towel."""
    rows=[]
    for i,p in enumerate(points):
        t=Vector(points[min(i+1,len(points)-1)])-Vector(points[max(0,i-1)])
        a=Vector((0,-1,0))
        b=t.cross(a).normalized()
        a=b.cross(t).normalized()
        rows.append([Vector(p)+r*(a*cos(tau*j/n)+b*sin(tau*j/n)) for j in range(n)])
    start=len(art.faces)
    art.strip(rows,col)
    art.smooth.extend(range(start,len(art.faces)-2))
    for x,y,z in [points[0],points[-1]]:
        ball(x,y,z,r,r,r,col,5,0,3)


def egg():
    # The pointy end is slightly narrower. Speckles and face sit on the
    # same parametric surface so the shell reads even on a full roll.
    def radius(t):
        return .968*sqrt(1-t*t)*(1-.155*t)
    profile=[(1.156*(1-cos(pi*j/26)),radius(-cos(pi*j/26))) for j in range(1,26)]
    turned((0,0,0),[(0,.119),*profile],'baked',n=36)
    art.smooth.extend(range(len(art.faces)-2))
    rand=Random(170)
    for i in range(53):
        theta=rand.uniform(-pi,pi)
        t=rand.uniform(-.85,.57)
        if abs(theta)<.98 and -.38<t<.4:
            continue
        r=radius(t)-.009
        size=rand.uniform(.015,.047)
        ball(r*sin(theta),-r*cos(theta),1.156*(1+t),size,size,size*.87,
             rand.choice(('husk','light','husk')),5,0,3)
    for s in [-1,1]:
        # The blush patches follow the curvature of the shell.
        center=(s*.557,-.799,1.059)
        normal=(s*.566,-.824,.02)
        turned(center,[(-.028,.157),(.006,.153),(.022,.13)],'flushed',normal,18,(1,.52))
        for x in [.518,.571]:
            ball(s*x,-sqrt(.999**2-x*x),1.08,.014,.016,.032,'terry',7,.34,4)
        for x,z in [(.563,1.225),(.616,1.189),(.655,1.251)]:
            r=radius(z/1.156-1)
            ball(s*x,-sqrt(r*r-x*x),z,.024,.024,.023,'nut',7,0,4)
        brush([(s*(.27+i*.029),-.839+.013*i,1.558+.02*sin(pi*i/5)) for i in range(6)],.028,'nut')
    for s in [-1,1]:
        brush([(s*.15*i/6,-.988+.012*(i/6)**2,1.135-.062*sin(pi*i/6)) for i in range(7)],.023,'iris')
    body=joint('egg',0)
    for s in [-1,1]:
        ball(s*.337,-.881,1.293,.133,.067,.181,'eye',16,0,9)
        ball(s*.337,-.929,1.228,.078,.021,.075,'iris')
        ball(s*.337-.031,-.942,1.355,.043,.023,.051,'white')
        ball(s*.337+.028,-.951,1.234,.022,.015,.023,'light',7,0,4)
    joint('eggEyes',0,(0,-.89,1.293),body)
    return body


def towel(body):
    # Ribbed crown with a broad rolled headband, a cream selvedge and a
    # stitched red bathhouse mark. The curls spiral in opposite directions.
    ball(0,.045,2.062,.863,.806,.446,'candy',26,0,9)
    for z,r,h,col in [(1.862,.739,.097,'thread'),(1.938,.745,.135,'terry'),
                      (2.107,.807,.031,'rim'),(2.173,.775,.043,'thread')]:
        ring((0,.018,z),(0,0,1),r,h,col,26)
    for s in [-1,1]:
        x=s*.835
        center=(x,.012,2.043)
        turned(center,[(-.593,.238),(-.578,.345),(-.52,.409),(-.44,.426),
                       (.33,.428),(.439,.407),(.493,.37),(.519,.24)],
               'candy',(0,-1,0),26)
        for y,r,h,col in [(-.452,.399,.04,'thread'),(-.509,.381,.05,'rim'),
                           (-.28,.412,.027,'terry'),(.375,.404,.032,'thread'),(.465,.352,.057,'terry')]:
            ring((x,y,2.043),(0,-1,0),r,h,col,22)
        for front in [-1,1]:
            points=[]
            for i in range(33):
                a=tau*1.64*i/32
                r=.024+.312*i/32
                depth=.538 if front<0 else .604
                points.append((x+s*cos(a)*r,.012+front*(depth-.032*i/32),2.043+sin(a)*r))
            brush(points,.052,'thread' if front<0 else 'terry',5)
            if front<0:
                brush([(u,y-.04,z) for u,y,z in points],.038,'terry',5)
    ball(0,-.804,1.99,.26,.09,.189,'berry',20,0,9)
    for j in range(-1,2):
        brush([(.079*j+.017*sin(i*pi/4),-.894,1.973+.014*i) for i in range(9)],.015,'rim')
    brush([(.148*cos(pi*i/12),-.887,1.933-.027*sin(pi*i/12)) for i in range(13)],.016,'rim')
    joint('eggTowel',0,(0,0,1.777),body)


def main():
    out,preview=parse_argv()
    reset_scene()
    art.shared=principled('Salt and terry',0xffffff,roughness=.73,specular=.25,srgb=True)
    tree=art.shared.node_tree
    paint=tree.nodes.new('ShaderNodeVertexColor')
    paint.layer_name='Enamel'
    tree.links.new(paint.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    towel(egg())
    export_glb(out)
    bpy.ops.mesh.primitive_plane_add(size=60,location=(0,0,-.009))
    bpy.context.object.data.materials.append(principled('Cold pool',0x218489,srgb=True,roughness=.68))
    render_preview(preview,look_at=(0,0,1.24),camera_loc=(2.32,-7.14,2.83),lens=66,res=940,
        lights=[('Salt',(-2.9,-3.9,5.7),306,3.4,0xFFF3CE),('Window',(3,-3.6,2.1),147,3,0xFFEDEA),
                ('Lantern',(2.8,1.6,4.4),363,2,0xFFB76B),('Sky',(-1.9,1.9,2.7),204,2,0x67FFF9)])


if __name__=='__main__':
    main()
