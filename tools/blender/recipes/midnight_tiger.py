"""Kkachi-horangi for the last delivery. An open-mouthed, flying hanji mask.

Draw in glTF coordinates (right, up, forward). The score plane is z=0, between
the jaws. Root transforms are identity in the exported, fully open pose.
One vertex-coloured mesh per moving part, including the tiny heckler on top.
"""
import sys
from math import pi, tau, sin, cos, copysign
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import midnight_hosts as art
from midnight_hosts import FRONT, joint, strip, turned, ball, rod, ring
from lib import parse_argv, reset_scene, export_glb, principled, render_preview

art.COLOURS.update({
    'soot':0x1B1425, 'blueink':0x2C2245, 'bark':0x631F2B, 'persimmon':0xF47715,
    'brick':0xC4411C, 'tangerine':0xFF9723, 'gold':0xFFC334, 'rice':0xFFF3C9,
    'straw':0xF4B354, 'sun':0xFFE572, 'porcelain':0xFFFDF2, 'tea':0x740E27,
    'poppy':0xFF3146, 'ruby':0xDB1633, 'berry':0x9A123A, 'plum':0x570D30,
    'mulberry':0x370F2A, 'throat':0x1B0D21, 'pink':0xFF7391, 'blush':0xFFBCAC,
    'cloud':0x83FFE8, 'jade':0x00736D, 'patina':0x12CBA3, 'peacock':0x16416B,
    'cobalt':0x2955BA, 'sky':0x60D6FF,
})


def p(x, y, z):
    return Vector((x, -z, y))


def puff(x, y, z, w, h, depth, colour, angle=0, n=12, steps=6):
    ball(x, -z, y, w, depth, h, colour, n, -angle, steps)


def disk(x, y, z, radius, colour, n=16, height=1, lip=.03):
    turned(p(x,y,z), [(-lip, radius*.92), (0, radius), (lip, radius*.9)],
           colour, FRONT, n, (1,height))


def cut(outline, front, thick, colour, bevel=.05, origin=None):
    """Cut through a glued stack of paper, then pinch both edges."""
    if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(outline,outline[1:]+outline[:1]))<0:
        outline = outline[::-1]
    cx,cy = origin or tuple(sum(v)/len(v) for v in zip(*outline))
    edge = min(.5*thick,bevel)
    levels = [(front-thick,1-bevel), (front-thick+edge,1)]
    if edge*2<thick:
        levels.append((front-edge,1))
    levels.append((front,1-bevel))
    near_mouth = any(abs(y) <= 1.8 for _,y in outline)
    def fold(x,y,z):
        # Roll the cut edges away from the four corners of the 5.6 x 3.6
        # scoring rectangle. A radial bevel there would protrude into it.
        if near_mouth and abs(x)>2.18:
            allowance = 2.94+.58*(1.8-abs(y))
            x += copysign(.84*max(0,allowance-abs(x)),x)
        return p(x,y,z)
    strip([[fold(cx+(x-cx)*r,cy+(y-cy)*r,z) for x,y in outline] for z,r in levels],colour)


def paired(half):
    return half + [(-x,y) for x,y in reversed(half) if x]


def mirrored(s, points):
    return [(x*s,y) for x,y in points]


def brush(points, z, colour, width, start=0, end=0, depth=.06, n=10, sides=5):
    """Calligraphic cubic, widened in the middle with a softly folded ridge."""
    a,b,c,d = [Vector(xy) for xy in points]
    rows = []
    for i in range(n+1):
        t = i/n
        u = 1-t
        center = u**3*a+3*t*u*u*b+3*t*t*u*c+t**3*d
        tangent = (u*u*(b-a)+2*u*t*(c-b)+t*t*(d-c)).normalized()
        across = Vector((-tangent.y,tangent.x))
        r = max(.005, u*start+t*end+sin(pi*t)*(width-(start+end)*.5))
        row = []
        for j in range(sides):
            angle = tau*j/sides
            pos = center + r*cos(angle)*across
            row.append(p(*pos, z+min(r,depth)*sin(angle)))
        rows.append(row)
    strip(rows,colour)


def medallion(x,y,z,r):
    # The painted lotus roundels at both ends of the hinge.
    disk(x,y,z,r,'soot',20)
    disk(x,y,z+.06,r*.91,'gold',20)
    disk(x,y,z+.12,r*.79,'jade',20)
    for i in range(8):
        a = tau*i/8
        puff(x+.46*r*cos(a),y+.46*r*sin(a),z+.17,r*.28,r*.125,.065,
             'cloud' if i%2 else 'patina',a,7,4)
    disk(x,y,z+.21,r*.34,'gold',12)
    disk(x,y,z+.27,r*.23,'ruby',12)
    disk(x-r*.065,y+r*.065,z+.31,r*.102,'sun',7,lip=.012)


def throat():
    # Continuous back, outside rim and recessed nested aperture. The inner
    # wall stays behind the score plane even when the mask shuts.
    def signed(u):
        return copysign(abs(u)**.72,u)
    rings = []
    for w,h,z,colour in [
        (2.36,1.57,-2.51,None),(3.29,2.35,-1.95,'soot'),(3.58,2.58,-.61,'brick'),
        (3.65,2.57,-.38,'persimmon'),(3.61,2.55,-.22,'gold'),(3.48,2.54,-.10,'soot'),
        (3.32,2.50,-.04,'berry'),(3.19,2.47,-.025,'poppy'),(3.06,2.44,-.12,'ruby'),
        (2.98,2.32,-.30,'berry'),(2.88,2.27,-.69,'plum'),(2.63,2.04,-1.18,'mulberry'),
        (2.16,1.8,-1.72,'throat'),(1.64,1.44,-1.92,'throat')]:
        row = [p(w*signed(cos(tau*i/40)),h*signed(sin(tau*i/40)),z) for i in range(40)]
        if rings:
            strip([rings[-1],row],colour,False)
        rings.append(row)
    strip([rings[0],rings[-1]],'throat')
    joint('mouth',0)


def fang(x,y,z,r,length,bend,incisor=False):
    """An arcing ivory cone. Negative length points down."""
    profile = ([(0,.9),(.34,1),(.71,.9),(.92,.70),(1,.41)] if incisor else
               [(0,.89),(.13,1),(.47,.82),(.75,.53),(.95,.22),(1,.085)])
    if length<0:
        profile.reverse()
    rows = []
    for t,k in profile:
        rows.append([p(x+bend*t*t+r*k*cos(tau*i/10), y+length*t,
                       z-r*k*sin(tau*i/10)-.109*t*t) for i in range(10)])
    strip(rows,'porcelain')


def chin():
    cut(paired([(0,-2.36),(2,-2.3),(2.8,-2),(3.09,-1.40),(3.41,-1.18),
                (3.57,-1.52),(3.42,-2.19),(3.10,-2.66),(2.54,-3.02),
                (1.68,-3.29),(.72,-3.42),(0,-3.47)]),.12,1.92,'soot',.12)
    cut(paired([(0,-2.41),(2.08,-2.33),(2.82,-2.1),(3.26,-1.59),(3.22,-2),
                (2.91,-2.55),(2.38,-2.93),(1.44,-3.18),(0,-3.32)]),.29,.48,'persimmon',.065)
    cut(paired([(0,-2.28),(1.8,-2.24),(2.66,-2.17),(3.05,-2.04),(2.95,-2.22),
                (2.64,-2.51),(2,-2.72),(.70,-2.87),(0,-2.94)]),.48,.52,'rice',.08)
    # A curl of pink tongue, tucked behind the score plane.
    tongue = [(-1.99,-2.38),(-1.88,-1.83),(-1.58,-1.41),(-1.32,-1.22),(-1.07,-1.105),
              (-.72,-1.05),(-.28,-1.09),(.26,-1.26),(.91,-1.34),(1.25,-1.46),
              (1.65,-1.73),(1.92,-2.42)]
    cut(tongue,-.47,1.01,'ruby',.17)
    cut([(x*.95,-1.83+(y+1.83)*.90) for x,y in tongue],-.35,.47,'pink',.15)
    brush([(-1.43,-1.65),(-1.1,-1.33),(-.89,-1.36),(-.62,-1.38)],-.316,'blush',.071,n=8)
    brush([(-.31,-1.44),(.23,-1.68),(-.09,-1.82),(.16,-2.11)],-.326,'ruby',.044,n=8)
    cut(paired([(0,-2.18),(1.8,-2.12),(2.63,-2.03),(3.26,-1.82),(3.13,-1.99),
                (2.78,-2.19),(1.96,-2.41),(.84,-2.52),(0,-2.55)]),.17,.74,'berry',.07)
    cut(paired([(0,-2.14),(1.62,-2.13),(2.46,-2.07),(2.82,-1.98),(3.19,-1.826),
                (3.04,-2.13),(2.64,-2.28),(1.74,-2.38),(0,-2.45)]),.67,.36,'tea',.043)
    cut(paired([(0,-2.206),(1.62,-2.181),(2.43,-2.119),(2.91,-2.016),(2.56,-2.206),
                (1.7,-2.315),(0,-2.364)]),.711,.08,'ruby',.031)
    for s in [-1,1]:
        for x,r,h in [(.235,.22,.51),(.68,.212,.46),(1.12,.20,.44),(1.53,.18,.42)]:
            fang(x*s,-2.34,.39,r,h,-s*.015,True)
        fang(2.22*s,-2.17,.39,.252,.36,s*.125)
        brush(mirrored(s,[(.125,-3.18),(.75,-2.76),(1.26,-3.06),(1.65,-2.72)]),
              .45,'gold',.074,n=9)
        for i in range(3):
            x = .66+i*.66
            brush(mirrored(s,[(x,-3.21+.12*i),(x+.18,-2.94+.13*i),(x+.2,-2.8+.13*i),
                    (x+.35,-2.76+.11*i)]),.32,'soot',.10,n=6)
    cut([(0,-2.77),(.30,-3.035),(0,-3.34),(-.30,-3.035)],.544,.36,'soot')
    cut([(0,-2.84),(.225,-3.035),(0,-3.24),(-.225,-3.035)],.60,.16,'patina')
    disk(0,-3.035,.64,.09,'sun',8)
    joint('jaw',0)


def ear(s,parent):
    at = (2.77*s,5.57,-.56)
    for x,y,z,r,c in [(3.03,5.97,-.60,1.14,'soot'), (3.03,5.97,-.40,1.02,'gold'),
                      (3.03,5.97,-.22,.93,'persimmon'),(3.08,6,-.08,.78,'soot'),
                      (3.11,6,.01,.66,'berry'),(3.11,5.88,.08,.56,'poppy')]:
        disk(s*x,y,z,r,c,20,1.045,.10)
    for i in range(3):
        brush(mirrored(s,[(2.99,5.51),(2.96,5.75),(3.08+.17*i,6.16),
            (3.29+.15*i,6.34-.21*i)]),.219,'rice',.126,n=7)
    joint('earL' if s<0 else 'earR',0,p(*at),parent)


def eye(s,parent):
    x,y = s*1.48,4.64
    disk(x,y,.86,1.173,'soot',28,lip=.125)
    disk(x,y,1.023,1.044,'gold',28,lip=.096)
    disk(x,y,1.13,.90,'soot',28,lip=.073)
    puff(x,y,1.18,.839,.839,.34,'porcelain',n=20,steps=10)
    px,py = x-s*.278,y-.117+(s*.043)
    puff(px,py,1.451,.463,.51,.11,'soot',n=16,steps=8)
    disk(px-.105,py+.174,1.57,.148,'white',12)
    disk(px+.171,py-.08,1.565,.076,'sky',9,lip=.019)
    brush([(px-.22,py-.29),(px-.05,py-.45),(px+.17,py-.40),(px+.26,py-.25)],
          1.553,'peacock',.044,n=8)
    joint('eyeL' if s<0 else 'eyeR',0,p(x,y,1.21),parent)


def mane(s):
    # Five overlapping paper fans on each side of the mask. Cut ink silhouette,
    # fold the orange sheets, then paint a single broad stripe down each ridge.
    for i,(tx,ty,bx,by) in enumerate([
            (4.43,5.79,2.63,4.48),(4.82,4.54,2.71,3.87),
            (4.91,3.41,2.72,3.23),(4.84,1.86,2.74,2.59),
            (4.19,.52,2.85,2.30)]):
        a = .35-i*.18
        z = -.26 + .12*i
        shape = [(bx-.48,by+.26),(bx+.41,by+.88),(tx-.86,ty+.24-a),
                 (tx-.38,ty+.07-.58*a),(tx,ty),(tx-.19,ty-.40),(tx-.51,ty-.64),
                 (tx-.80,ty-.73+a),(bx+.32,by-.82),(bx-.26,by-.58)]
        cut(mirrored(s,shape),z,1.05,'soot',.068)
        cut(mirrored(s,[(bx+.83+(x-bx-.83)*.89,by+(y-by)*.85) for x,y in shape]),
            z+.10,.24,'gold',.071)
        cut(mirrored(s,[(bx+.83+(x-bx-.83)*.76,by+(y-by)*.69) for x,y in shape]),
            z+.19,.19,'persimmon',.05)
        brush(mirrored(s,[(bx-.09,by+.15),(bx+.83,by-.20),(tx-.82,ty-.25),(tx-.34,ty-.18)]),
              z+.21,'soot',.175,.155,n=8)


def norigae(s,parent):
    # Tied to the lowest point of each paper fan. Small cloud-coloured beads
    # above a knotted ribbon and two folded tails of scarlet silk.
    x = 4.13*s
    rod(p(x,1.13,.06),p(x,.013,.06),.064,'tea',8,0)
    ring(p(x,.659,.056),FRONT,.145,.043,'gold',12)
    for side in [-1,1]:
        ring(p(x+side*.126,.293,.142),FRONT,.136,.057,'poppy',11)
    puff(x,.26,.192,.083,.13,.076,'gold',n=8,steps=4)
    turned(p(x,0,.09),[(-.154,.083),(-.095,.159),(.073,.159),(.155,.077)],'jade',n=9)
    puff(x-.044,.027,.224,.072,.077,.039,'cloud',n=7,steps=4)
    for side in [-1,1]:
        brush([(x,-.18),(x,-.46),(x+side*.21,-.58),(x+side*.19,-1.20+.15*s*side)],
              .075,'ruby',.178,.041,.162,.135,n=7)
        brush([(x,-.21),(x,-.48),(x+side*.21,-.56),(x+side*.189,-1.12+.15*s*side)],
              .211,'poppy',.068,.025,.066,n=7)
    turned(p(x,0,.097),[(-.39,.20),(-.29,.20),(-.14,.093)],'gold',n=10)
    joint('tasselL' if s<0 else 'tasselR',0,p(x,.754,.06),parent)


def upper_face():
    for s in [-1,1]:
        mane(s)
    cut(paired([(0,6.71),(1.1,6.63),(2,6.36),(2.87,5.88),(3.46,5.22),(3.73,4.04),
                (3.73,2.97),(3.52,1.67),(3.08,1.10),(2.86,1.8),(2.72,2.27),
                (2.33,2.60),(1.68,2.69),(0,2.45)]),.36,2.50,'soot',.153)
    cut(paired([(0,6.58),(1.18,6.47),(2.03,6.20),(2.81,5.75),(3.36,4.97),
                (3.64,3.78),(3.42,2.17),(3.15,1.64),(2.73,2.42),
                (2.21,2.7),(1.24,2.79),(0,2.52)]),.54,1.32,'persimmon',.093)
    cut(paired([(0,6.44),(1.33,6.32),(2.51,5.70),(2.99,4.81),(3.07,3.19),
                (2.6,2.59),(1.44,2.92),(0,2.6)]),.68,.77,'tangerine',.087)
    cut(paired([(0,2.42),(1.72,2.38),(2.63,2.31),(3.19,1.46),(3.14,2.21),
                (2.65,2.94),(1.95,3.32),(0,3.63)]),.72,1.42,'berry',.092)
    # The forehead stripes suggest 王. Three arched strokes, a broad
    # descending stem and matching ink curls behind the eyes.
    for w,y,h in [(1.38,6.25,.21),(1.01,5.94,.18),(.74,5.52,.12)]:
        brush([(-w,y-h),(-.25*w,y+.077),(.20*w,y+.077),(w,y-h)],.74,
              'soot',.107,n=14)
    brush([(0,6.46),(-.018,6.06),(.011,5.56),(0,4.55)],.785,'soot',.16,.122,n=12)
    for s in [-1,1]:
        for coords,width in [
            ([(1.16,6.38),(2.11,6.29),(2.95,5.85),(2.89,5.15)],.14),
            ([(3.43,5.13),(2.89,5.15),(2.77,4.51),(2.30,4.42)],.174),
            ([(3.59,4.58),(3.22,4.18),(2.97,4.05),(2.43,4.12)],.167),
            ([(3.61,4.02),(3.25,3.53),(2.87,3.69),(2.52,3.81)],.12),
            ([(3.6,3.48),(3.26,3.02),(2.81,3.22),(2.19,3.37)],.142)]:
            brush(mirrored(s,coords),.72,'soot',width,n=9)
        # Cream eyebrow feathers curl towards the temple over black liner.
        for i in range(2):
            line = mirrored(s,[(.51+.63*i,5.42+.23*i),(1.01+.84*i,6.06+.05*i),
                               (2.28+.31*i,6.05-.18*i),(2.86+.22*i,5.21-.35*i)])
            brush(line,.79+i*.11,'soot',.201,n=11)
            brush(line,.88+i*.11,'rice',.126,n=11)
        for x,r,h in [(.238,.22,.68),(.697,.212,.65),(1.146,.203,.59),(1.562,.185,.56)]:
            fang(x*s,2.67,.703,r,-h,s*.027,True)
        fang(s*2.29,3.11,.88,.42,-1.29,-s*.315)
        puff(s*2.51,3,.90,.58,.55,.20,'rice',-s*.15,16)
        disk(s*2.59,3.227,1.09,.243,'poppy',14)
        disk(s*2.645,3.293,1.141,.079,'blush',8)
        # Pillowy double muzzle and three flicked whiskers per cheek.
        puff(s*1.03,3.004,1.01,1.226,.733,.445,'soot',s*.058,20,8)
        puff(s*1.02,3.055,1.2,1.186,.69,.558,'rice',s*.058,20,8)
        for i in range(3):
            line = mirrored(s,[(1.45+i*.05,3.1-.12*i),(2.56,3.52-.46*i),
                               (4.07,2.93-.63*i),(5-.12*i,3.81-1.12*i)])
            brush(line,1.585-.044*i,'soot',.079,.118,n=13)
            brush(line,1.655-.044*i,'rice',.054,.079,n=13)
        for x,y,z in [(1.00,3.04,1.753),(1.29,3.24,1.726),(1.36,2.92,1.714),
                      (.78,2.748,1.69),(1.13,2.758,1.708)]:
            disk(s*x,y,z,.066,'bark',7,lip=.018)
        medallion(3.34*s,1.441,.797,.512)
    # Rounded triangle nose, a shiny red lacquer dab and flared nostrils.
    nose = paired([(0,3.97),(.49,3.98),(.80,3.86),(.866,3.67),(.779,3.5),
                   (.37,3.26),(.183,3.067),(0,3.018)])
    cut(nose,1.76,.640,'soot',.095)
    cut([(x*.91,3.56+(y-3.56)*.868) for x,y in nose],1.923,.351,'poppy',.127)
    for s in [-1,1]:
        puff(.449*s,3.54,1.94,.193,.085,.044,'tea',s*.45,10,4)
    puff(-.243,3.75,1.949,.252,.058,.046,'blush',.07,10,4)
    return joint('upper',0)


def magpie(parent):
    for s in [-1,1]:
        x = s*.22
        rod(p(x+.03,7.21,-.47),p(x,6.636,-.27),.046,'soot',7,0)
        for i in [-1,0,1]:
            rod(p(x,6.69,-.27),p(x+.15*i,6.56,.034-.035*abs(i)),.041,'soot',7,0)
    start = len(art.vertices)
    for i in range(3):
        line = [(.47,7.18),(1.41,7.11),(2.1-.09*i,7.44-.2*i),(2.64-.13*i,7.86-.35*i)]
        brush(line,-.573+i*.09,'soot',.149,.07,n=11)
        brush(line,-.528+i*.09,'peacock' if i%2 else 'jade',.089,n=10)
    puff(.12,7.258,-.45,.85,.504,.51,'soot',.225,16,8)
    puff(.028,7.181,-.34,.653,.47,.489,'porcelain',.24,16)
    puff(.414,7.302,-.041,.686,.301,.194,'peacock',.245,14)
    for i in range(3):
        line = [(.01,7.35-.085*i),(.412,7.50-.20*i),(.74,7.53-.15*i),(1.24-.086*i,7.58-.20*i)]
        brush(line,.126-.016*i,'sky' if i==0 else 'jade',.094,n=8)
    puff(.16,7.35,.103,.258,.187,.077,'porcelain',.23,11)
    puff(-.452,7.63,-.30,.512,.55,.486,'soot',-.40,16,8)
    puff(-.448,7.38,-.132,.425,.31,.282,'soot',-.18)
    for i in range(2):
        brush([(-.55,8.04),(-.30,8.17),(-.14,8.18),(.07+.13*i,8.34-.18*i)],
              -.38,'soot',.072,n=7)
    cut([(-.842,7.726),(-1.445,7.548),(-.838,7.542),(-.72,7.65)],-.06,.528,'blueink',.097)
    cut([(-.84,7.526),(-1.296,7.341),(-.89,7.364),(-.74,7.492)],-.096,.505,'blueink',.097)
    brush([(-1.194,7.559),(-1.049,7.554),(-.917,7.567),(-.8,7.58)],
          -.022,'straw',.026,n=6)
    disk(-.606,7.754,.151,.156,'gold',12)
    disk(-.632,7.754,.199,.125,'soot',12)
    disk(-.673,7.788,.247,.049,'white',8,lip=.016)
    for v in art.vertices[start:]:
        v.z += .219
    joint('magpie',0,p(0,6.665,-.294),parent)


def main():
    out,preview=parse_argv()
    reset_scene()
    art.shared=principled('Festival hanji',0xffffff,roughness=.72,specular=.22,srgb=True)
    tree=art.shared.node_tree
    enamel=tree.nodes.new('ShaderNodeVertexColor')
    enamel.layer_name='Enamel'
    tree.links.new(enamel.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    throat()
    chin()
    head=upper_face()
    for s in [-1,1]:
        norigae(s,head)
        ear(s,head)
        eye(s,head)
    magpie(head)
    export_glb(out)

    bpy.ops.mesh.primitive_plane_add(size=80,location=(0,4,2),rotation=(pi/2,0,0))
    bpy.context.object.data.materials.append(principled('Evening',0x3D2954,srgb=True,roughness=.85))
    render_preview(preview,look_at=(0,0,2.4),camera_loc=(2.9,-22.8,3.55),lens=60,res=1180,
        lights=[('Awning',(-6,-9,11),2090,6,0xFFF4CD),('Fill',(6,-12,4),1690,7.6,0xFFF6F8),
                ('Mint',(-7,1,7),2300,3.6,0x4DEFCF),('Neon',(6,2,6),1970,3.5,0xFF847B)])


if __name__=='__main__':
    main()
