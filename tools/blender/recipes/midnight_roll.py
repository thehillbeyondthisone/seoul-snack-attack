"""Gimbap on tour. The cut end looks back at the truck chasing it.

Roll axis +X, race direction +Z in game. The stationary copper fork supports
the singer, so each sesame seed can spin while the face stays upright.
The two shops and the racer use the same low-poly enamel geometry helpers.
"""
import sys
from math import pi, tau, sin, cos
from pathlib import Path
import bpy
from mathutils import Vector, Matrix

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
sys.path.insert(0, str(here))
from lib import parse_argv, reset_scene, export_glb, principled, render_preview
import midnight_hosts as h
from midnight_hosts import rod, ball, turned, strip

R = 1.15
CENTER = (0,0,R)
FRONT = (0,-1,0)
AXLE = (1,0,0)
HEAD = (0,-1.065,1.616)
PAINT = {
    'gim':0x133334,'rind':0x10232E,'glint':0x296054,'salt':0x8BADA1,
    'spinach':0x4AB654,'stem':0x137B47,'pickled':0xFFCE18,'egg':0xFFE974,
    'ham':0xFB7580,'rice':0xFFFAE6,'sea':0x42CDFF,
    'sash':0xF92247,'maroon':0x9B1646,'orange':0xFF7628,'copper':0xD7834B,
}


def part(name,pivot):
    # Build against a -Y studio view. Flip the whole mesh and its local origin
    # before export so the X rotation in game is positive for forward motion.
    obj = h.joint(name,0,pivot)
    turn = Matrix.Rotation(pi,4,'Z')
    obj.data.transform(turn)
    obj.location = turn @ Vector(pivot)
    return obj


def tile(center,normal,width,height,angle,colour,depth=.053):
    """An irregular, bevelled filling in either cross-section."""
    n=Vector(normal)
    u=Vector((1,0,0)) if abs(n.x)<.5 else Vector((0,n.x,0))
    v=n.cross(u)
    outline=[(-.49,-.28),(-.39,-.5),(.34,-.46),(.49,-.34),
             (.47,.34),(.31,.48),(-.32,.5),(-.5,.29)]
    rows=[]
    for k,d in [(1,0),(1,depth*.72),(.92,depth)]:
        row=[]
        for x,y in outline:
            a,b=x*width*k,y*height*k
            row.append(Vector(center)+d*n+u*(a*cos(angle)-b*sin(angle))+v*(a*sin(angle)+b*cos(angle)))
        rows.append(row)
    strip(rows,colour)


def grain(x,y,z,rx,ry,rz,colour,angle=0):
    ball(x,y,z,rx,ry,rz,colour,n=6,angle=angle,steps=3)


def cylinder():
    # The oily seaweed wrapper has two raised edges and interrupted turquoise
    # race stripes, leaving an unbroken 1.15 m rolling circumference.
    turned(CENTER,[(-1.14,1.03),(-1.09,1.103),(1.09,1.103),(1.14,1.03)],'gim',AXLE,36)
    for s in (-1,1):
        n=(s,0,0)
        turned(CENTER,[(.863,1.09),(.89,R),(.908,R),(.928,1.137),(1.05,1.137),(1.078,R),(1.111,1.082)],'rind',n,36)
        turned(CENTER,[(.789,1.11),(.842,1.113)],'sash',n,36)
        turned(CENTER,[(.743,1.11),(.764,1.11)],'rice',n,36)
        # Cream rice, rice grains, danmuji, carrot, egg, ham and spinach.
        turned(CENTER,[(1.105,1.03),(1.158,.974),(1.168,.793)],'cream',n,32)
        turned(CENTER,[(1.142,.981),(1.175,.93),(1.183,.711)],'rice',n,32)
        for i in range(18):
            t=tau*i/18
            y=.833*cos(t)
            z=R+.833*sin(t)
            grain(1.17*s,y,z,.038,.053+.028*abs(sin(t)),.062,'white' if i%4 else 'cream')
        for y,z,w,d,a,col in [
            (-.285,.359,.65,.459,-.18,'pickled'),(-.282,.408,.604,.291,-.18,'egg'),
            (.253,.427,.36,.386,.44,'ham'),(.509,.268,.165,.485,.51,'orange'),
            (.475,-.124,.422,.273,-.26,'spinach'),(.51,-.234,.28,.17,.08,'stem'),
            (.317,-.377,.411,.224,.85,'onion'),(-.068,-.477,.333,.37,-.3,'yolk'),
            (-.423,-.259,.209,.625,.72,'orange'),(-.515,-.109,.258,.378,.75,'sauce')]:
            tile((s*1.166,y*s,R+z),n,w,d,a,col,.064 if col in ('egg','onion','sauce') else .048)
    for i in range(28):
        t=tau*i/28
        for lane in (-1,1):
            x=lane*(.26+(.37*(i*13%17)/17))
            # Four-point sesame kernels lie tangentially on the cylinder.
            normal=Vector((0,cos(t),sin(t)))
            tangent=Vector((0,-sin(t),cos(t)))
            u=Vector(AXLE)
            along=.85*u+lane*.52*tangent
            across=normal.cross(along)
            point=Vector(CENTER)+1.101*normal+x*u
            rows=[]
            for r,d in [(1,-.015),(1,.012),(.34,.024)]:
                rows.append([point+normal*d+r*(along*cos(j*tau/6)*.088+across*sin(j*tau/6)*.038) for j in range(6)])
            strip(rows,('sesame','rice','glint','glint')[i%4])
    # Repeating chevrons stay legible in the chase camera at low resolution.
    for i in range(12):
        t=tau*i/12
        for s in [-1,1]:
            rows=[]
            for a in (t,t+.215):
                rows.append([Vector((s*(.989+dx),r*cos(a+da*s),R+r*sin(a+da*s))) for dx,da,r in
                             [(-.056,-.056,1.125),(.056,.056,1.125),(.056,.056,R),(-.056,-.056,R)]])
            strip(rows,'mint' if i%3 else 'sea')
    part('rollDrum',CENTER)


def fork():
    for s in [-1,1]:
        n=(s,0,0)
        turned(CENTER,[(1.21,.269),(1.283,.286),(1.353,.231)],'rind',n,18)
        turned(CENTER,[(1.344,.213),(1.374,.172)],'sash',n,16)
        turned(CENTER,[(1.374,.124),(1.402,.114)],'pickled',n,16)
        turned(CENTER,[(1.402,.073),(1.434,.063)],'ink',n,6)
        # Fixed, bent axle fork with a brass ferrule and a rice mitten.
        a=(s*1.29,0,R)
        b=(s*1.29,-1.027,R-.085)
        c=(s*.873,-1.153,R+.035)
        rod(a,b,.089,'jade')
        rod((s*1.29,-.511,R-.042),(s*1.29,-.733,R-.058),.103,'copper')
        ball(*b,.1,.108,.104,'rind',8)
        rod(b,c,.082,'ink')
        rod(c,(s*.648,-1.143,1.235),.106,'jade')
        ball(s*.982,-1.185,1.11,.158,.155,.173,'rice',12)
        ball(s*.899,-1.26,1.194,.092,.099,.094,'shell',8)
        for i in [-1,0,1]:
            ball(s*(.979+.065*i),-1.296,1.073,.058,.058,.097,'white',8)
    part('rollAxle',CENTER)


def face():
    turned(HEAD,[(-.209,.747),(-.072,.921),(.126,.919),(.184,.884)],'rind',FRONT,32)
    turned(HEAD,[(.128,.885),(.19,.861),(.206,.814)],'glint',FRONT,32)
    turned(HEAD,[(.187,.82),(.216,.784),(.223,.653)],'rice',FRONT,32)
    for i in range(18):
        a=tau*i/18
        grain(.736*cos(a),-1.282,HEAD[2]+.736*sin(a),.04,.015,.071,'cream' if i%3 else 'white',-a)
    # The label follows the singer's enamel sticker, with a small egg and a
    # bright carrot on top of the face. The cutaway peeks above the sweatband.
    for x,z,w,d,a,col in [
        (-.35,2.039,.42,.406,.12,'pickled'),(-.349,2.086,.33,.118,.12,'egg'),
        (.077,2.184,.255,.319,-.12,'stem'),(.048,2.21,.187,.217,.12,'onion'),
        (.347,2.064,.373,.327,.47,'orange'),(.417,2.022,.243,.094,.42,'sauce'),
        (-.129,2.25,.207,.13,.3,'ham')]:
        tile((x,-1.281,z),FRONT,w,d,a,col,.065 if col in ['egg','onion','sauce'] else .041)
    # A crimson sash with white piping, a zigzag team mark, and two tails.
    for z,d,offset,c in [(1.949,.208,.01,'maroon'),(1.95,.179,0,'sash'),
                          (2.024,.024,-.009,'rice'),(1.876,.018,-.008,'cream')]:
        rows=[]
        for j in range(21):
            t=j/10-1
            y=-1.392+.236*t**6+offset
            rows.append([Vector((.849*t,y+dy,z+.059*t+height*d)) for dy,height in
                        [(0,-.5),(.104,-.5),(.104,.5),(0,.5)]])
        strip(rows,c)
    for x in [-.495,-.38,-.265]:
        tile((x,-1.391,1.95+.068*x),FRONT,.068,.108,-.389,'pickled',.019)
    ball(.825,-1.197,2.046,.185,.192,.168,'maroon',12)
    ball(.874,-1.252,2.08,.149,.171,.137,'sash',12)
    for s in [-1,1]:
        ball(s*.485,-1.293,1.342,.128,.044,.066,'melon',12)
        rod((s*.146,-1.314,1.694),(s*.421,-1.315,1.783),.042,'ink',10)
    ball(0,-1.306,1.271,.202,.064,.169,'ink',16)
    ball(.009,-1.346,1.2,.134,.039,.075,'pink',12)
    ball(-.032,-1.361,1.349,.113,.026,.031,'white',12)
    part('rollFace',HEAD)
    for s in [-1,1]:
        h.eye(s*.317,-1.316,1.508,.112,.157)
        ball(s*.316-.009,-1.348,1.55,.039,.01,.039,'white',8)
    part('rollEyes',(0,-1.29,1.51))


def flourish():
    pivot=(.843,-1.18,2.081)
    for i,(reach,dz,colour) in enumerate([(.73,.278,'sash'),(.586,-.109,'maroon')]):
        rows=[]
        for j in range(8):
            t=j/7
            center=Vector(pivot)+Vector((reach*t,-.305*t+.044*sin(6*t),dz*t+.068*sin(7*t)))
            rows.append([center+Vector((dx,y,z)) for dx,y,z in
                        [(0,-.018,-.072),(0,.018,-.072),(0,.018,.086),(0,-.018,.086)]])
        strip(rows,colour)
        if not i:
            tile((1.457,-1.49,2.281),FRONT,.047,.156,-.56,'rice',.024)
    part('rollTails',pivot)
    # A daikon sprout bends in the wind. Faceted veins pick up the shop light.
    pivot=(-.08,-1.022,2.362)
    crown=(-.134,-1.009,2.753)
    rod(pivot,crown,.055,'stem')
    for s in [-1,1]:
        rows=[]
        for j in range(9):
            t=j/8
            width=.176*sin(pi*t)**.8+.009
            base=Vector(crown)+Vector(((.552 if s<0 else .379)*s*t,-.044*sin(pi*t),(.24 if s<0 else .436)*t+.086*sin(t*pi)))
            center=base+Vector((0,-.036,0))
            vein=Vector((-.434*s,0,.881))*width
            rows.append([base-vein,base+Vector((0,.064,0)),base+vein,center])
        strip(rows,'spinach' if s>0 else 'onion')
        rod(Vector(crown)+Vector((0,-.034,0)),rows[3][-1],.019,'lime',6)
        rod(rows[3][-1],rows[6][-1],.014,'lime',6)
    part('rollSprout',pivot)


def main():
    out,preview=parse_argv()
    reset_scene()
    h.COLOURS.update(PAINT)
    h.shared=principled('Gim and sesame',0xffffff,srgb=True,roughness=.47)
    nodes=h.shared.node_tree.nodes
    color=nodes.new('ShaderNodeVertexColor')
    color.layer_name='Enamel'
    h.shared.node_tree.links.new(color.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
    cylinder()
    fork()
    face()
    flourish()
    export_glb(out)
    bpy.ops.mesh.primitive_plane_add(size=120,location=(0,0,-.01))
    bpy.context.object.data.materials.append(principled('Counter',0x48364C,srgb=True,roughness=.8))
    render_preview(preview,look_at=(0,.09,1.5),camera_loc=(-5.52,7.4,4.23),lens=62,res=896,
        lights=[('Sun',(-3.2,4.4,5.8),430,4.3,0xFFEDCB),('Fill',(3,3.8,3.6),256,3.3,0xF8F5FF),
                ('Turquoise',(-2,-1.6,4.2),312,2.9,0x43FFDD),('Tail',(2.7,-.2,4),343,2.5,0xFF6780)])


if __name__=='__main__':
    main()
