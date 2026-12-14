"""The Night Shift percussion line. Three original roadside snack musicians.
Shared enamel palette, separate shoulder, eyes and crown pivots. Local +Z
is up, -Y faces the lens. All rotations for the portrait follow export.
"""
from math import cos, sin, tau, pi
from pathlib import Path
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import midnight_hosts as art
from midnight_hosts import ball, rod, ring, turned, joint, strip, eye, boots, FRONT
from lib import export_glb, parse_argv, principled, render_preview, reset_scene

art.COLOURS.update({
    "lapis":0x2D53BD, "berry":0xF5265C, "puff":0xFFF6E7,
    "gim":0x14464A, "kelp":0x083335, "sprout":0xB9E637,
    "brass":0xFCB726, "blue":0x0C899E, "rose":0xF99CAB,
    "golden":0xFFE368, "glint":0x1D6661, "navy":0x211B4A,
})


def glove(p, color):
    x,y,z=p
    ball(x,y,z,.089,.091,.091,color,9,steps=4)
    ball(.89*x,y-.043,z+.02,.049,.06,.051,color,8,steps=4)


def arms(root, width, cuffs, instrument):
    for s in [-1,1]:
        a=Vector((s*width,0,.485))
        b=a+Vector((s*.176,-.12,-.083))
        c=Vector((s*(width+.15),-.345,.505))
        if instrument=='gong' and s==1:
            c=Vector((.4,-.336,.67))
        if instrument=='sogo' and s==-1:
            c=Vector((-.469,-.314,.59))
        rod(a,b,.068,'navy',8,0)
        ball(*b,.07,.07,.07,'navy',7,steps=4)
        rod(b,c,.061,'navy',8,0)
        rod(b.lerp(c,.37),b.lerp(c,.84),.08,cuffs,8)
        rod(b.lerp(c,.52),b.lerp(c,.66),.083,'golden',8,0)
        if instrument=='gong' and s==1:
            rod(c,c+Vector((0,-.08,-.12)),.024,'poppy')
            q=(.38,-.412,.394)
            turned(q,[(-.051,.23),(-.036,.257),(.021,.257),(.045,.236),
                (.028,.218),(.029,.112),(.05,.084),(.06,.045)],'brass',FRONT,24)
            ring((q[0],-.45,q[2]),FRONT,.235,.01,'cream',24,.04,pi*.94)
            ring((q[0],-.448,q[2]),FRONT,.176,.013,'toast',24)
        elif instrument=='sogo' and s==-1:
            q=(-.334,-.421,.433)
            turned(q,[(-.064,.185),(-.049,.21),(.062,.21)],'berry',FRONT,22)
            turned(q,[(.06,.199),(.076,.193)],'puff',FRONT,22)
            for j,col in enumerate(['poppy','lapis','brass']):
                phase=j*tau/3+.55
                x,y=cos(phase)*.067,sin(phase)*.067
                ball(q[0]+x,-.503,q[2]+y,.083,.011,.062,col,12,-phase+.68,steps=4)
            ring((q[0],-.50,q[2]),FRONT,.18,.009,'brass',20)
        else:
            # Beater and two-tone winding on the grip.
            if instrument=='gong':
                end=Vector((.179,-.624,.575))
            elif instrument=='sogo':
                end=Vector((-.062,-.695,.676))
            else:
                end=Vector((s*.371,-.535,.684))
            rod(c.lerp(end,-.32),end,.016,'toast')
            rod(c.lerp(end,.18),c.lerp(end,.41),.023,'lapis',7,0)
            if instrument=='gong':
                ball(*end,.074,.077,.073,'poppy',9,steps=5)
            else:
                ball(*end,.043,.041,.039,'brass',8,steps=4)
        glove(c,'puff')
        joint(root.name+('L' if s<0 else 'R'),0,a,root)


def grin(y,z,eyes=.134):
    for s in [-1,1]:
        ball(s*(eyes+.067),y+.023,z-.056,.054,.018,.032,'pink',8,steps=4)
    ring((0,y-.038,z-.015),FRONT,.065,.016,'ink',9,pi*1.13,pi*1.87)


def blink(root,y,z,gap):
    for s in [-1,1]:
        eye(s*gap,y,z,.042,.064)
    joint(root.name+'Eyes',0,(0,y,z),root)


def onion():
    boots()
    turned((0,0,0),[(.116,.184),(.186,.294),(.425,.325),(.59,.27)],'lapis',n=18)
    # White stem and the three green tops, cut at the ends.
    turned((0,0,0),[(.43,.239),(.53,.317),(.70,.35),(.91,.318),(1.08,.245)],'puff',n=24)
    for s in [-1,0,1]:
        d=Vector((s*.108,.032, .58 if s==0 else .441))
        a=Vector((s*.114,0,1.007))
        top=a+d
        rod(a,top,.124,'leaf' if s!=0 else 'onion',12)
        rod(a.lerp(top,.86),top,.127,'onion' if s!=0 else 'sprout',12)
        rod(top,top+d*.008,.088,'jade',12,0)
    turned((0,0,0),[(.899,.326),(.992,.299),(1.012,.288)],'chilli',n=24)
    turned((0,0,0),[(.907,.327),(.938,.32)],'brass',n=24)
    ball(-.275,-.174,.972,.098,.052,.084,'poppy',9)
    for angle in [-.85,-.12]:
        rod((-.289,-.16,.968),(-.29+.25*angle,-.165,1.17-.09*angle),.046,'poppy')
    ring((0,0,.52),(0,0,1),.321,.045,'brass',20)
    rod((-.20,-.253,.525),(.172,-.292,.209),.066,'poppy')
    rod((-.243,-.223,.495),(.097,-.298,.18),.029,'cream')
    grin(-.34,.749,.124)
    root=joint('pa',-1.44)
    blink(root,-.318,.748,.123)
    arms(root,.274,'berry','gong')
    return root


def drummer():
    boots()
    turned((0,0,0),[(.119,.21),(.18,.31),(.554,.339),(.637,.309)],'jade',n=20)
    turned((0,0,0),[(.484,.24),(.553,.338),(.599,.366),(1.036,.366),
        (1.103,.327),(1.125,.189)],'puff',n=26)
    # Black brim, vermilion knot and spinning white streamer.
    turned((0,0,0),[(.989,.382),(1.029,.386),(1.061,.373)],'berry',n=28)
    turned((0,0,0),[(1.03,.38),(1.06,.471),(1.09,.475),(1.127,.337),
      (1.21,.28),(1.268,.132)],'ink',n=26)
    turned((0,0,0),[(1.11,.366),(1.132,.34)],'lapis',n=24)
    ball(0,0,1.268,.133,.133,.1,'poppy',12)
    ring((0,0,.571),(0,0,1),.34,.042,'poppy',20)
    # Horizontal janggu with two fan-shaped shells and laced skins.
    axle=(1,0,0)
    mid=(0,-.428,.354)
    turned(mid,[(-.33,.187),(-.29,.197),(-.119,.083),(.119,.083),(.29,.197),(.33,.187)],
           'chilli',axle,18)
    for s in [-1,1]:
        rod((s*.243,mid[1],mid[2]),(s*.253,mid[1],mid[2]),.175,'brass',18,0)
        rod((s*.308,mid[1],mid[2]),(s*.347,mid[1],mid[2]),.214,'ink',18,0)
        rod((s*.347,mid[1],mid[2]),(s*.36,mid[1],mid[2]),.195,'puff',18,0)
    for j in range(10):
        a,b=j*tau/10,(j+1)*tau/10
        p=Vector((-.311,mid[1]+.204*cos(a),mid[2]+.204*sin(a)))
        q=Vector((.311,mid[1]+.204*cos(b),mid[2]+.204*sin(b)))
        rod(p,q,.009,'cream',6,0)
        rod(p.lerp(q,.452),p.lerp(q,.538),.025,'blue',6,0)
    grin(-.36,.796)
    root=joint('tteok',0)
    blink(root,-.35,.794,.134)
    arms(root,.302,'poppy','janggu')
    # A fabric ribbon with an elliptical cross section, curling overhead.
    rod((0,0,1.322),(0,0,1.464),.026,'cream')
    ball(0,0,1.443,.054,.054,.051,'golden',8)
    bands=[]
    for i in range(36):
        t=i/35
        a=2.18*pi*t
        radius=(t**.66)*.68
        p=Vector((radius*cos(a),radius*sin(a),1.46+.317*sin(pi*t)+.061*sin(a*2)))
        bands.append([p+Vector((.008*cos(u)*cos(a),.008*cos(u)*sin(a),.042*sin(u))) for u in [k*tau/6 for k in range(6)]])
    strip(bands,'puff')
    joint('ribbon',0,(0,0,1.364),root)
    return root


def triangle():
    boots()
    # Rice triangle with soft corners, a nori lower half and a red tab.
    outline=[(-.414,.18),(-.44,.25),(-.412,.40),(-.151,.931),(-.079,1.024),
             (0,1.047),(.079,1.024),(.151,.931),(.412,.40),(.44,.25),(.414,.18),(.33,.147),(-.33,.147)]
    rows=[]
    for y,w in [(-.278,.85),(-.26,.97),(-.202,1),(.202,1),(.26,.97),(.278,.85)]:
        rows.append([Vector((x*w,y,.52+(z-.52)*w)) for x,z in outline])
    strip(rows,'kelp')
    for i in range(8):
        x=(i-3.5)*.051
        ball(x,-.208,.888-abs(x)*1.31,.056,.094,.091,'puff' if i%2 else 'cream',7,steps=4)
    for z in [.167,.202]:
        rod((-.321,-.233,z),(.321,-.233,z),.018,'glint')
    for s in [-1,1]:
        rod((s*.226,-.228,.289),(s*.359,-.114,.522),.048,'lapis')
        rod((s*.254,-.228,.273),(s*.365,-.138,.511),.021,'golden')
    turned((0,0,0),[(.783,.326),(.815,.346),(.836,.344),(.911,.294)],'poppy',n=24)
    ball(0,0,.875,.333,.326,.194,'berry',16,steps=7)
    for j in range(8):
        a=j*tau/8
        ball(.168*cos(a),.168*sin(a),1.043,.119,.12,.097,'brass',8,steps=4)
    ball(0,0,1.09,.12,.124,.128,'golden',10)
    # Pink cheeks and light features over the dark wrapper.
    for s in [-1,1]:
        ball(s*.189,-.29,.47,.059,.026,.029,'pink',8,steps=4)
    ring((0,-.30,.49),FRONT,.059,.016,'cream',9,pi*1.12,pi*1.88)
    root=joint('gim',1.44)
    for s in [-1,1]:
        x=s*.12
        ball(x,-.286,.575,.055,.028,.074,'puff',10)
        ball(x,-.31,.568,.036,.014,.057,'ink',9)
        ball(x-.012,-.326,.598,.014,.006,.014,'white',7,steps=4)
    joint('gimEyes',0,(0,-.29,.575),root)
    arms(root,.34,'brass','sogo')
    return root


def main():
    out,preview=parse_argv()
    reset_scene()
    art.shared=principled('Street enamel',0xffffff,roughness=.56,srgb=True)
    tree=art.shared.node_tree
    enamel=tree.nodes.new('ShaderNodeVertexColor')
    enamel.layer_name='Enamel'
    tree.links.new(enamel.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    a,b,c=onion(),drummer(),triangle()
    export_glb(out)
    a.rotation_euler.z=.19
    c.rotation_euler.z=-.22
    bpy.data.objects['gimR'].rotation_euler.x=.42
    b.location.y=-.12
    bpy.ops.mesh.primitive_plane_add(size=80,location=(0,0,-.009))
    bpy.context.object.data.materials.append(principled('Street',0x403055,srgb=True,roughness=.77))
    render_preview(preview,look_at=(0,0,.79),camera_loc=(.24,-7.28,2.44),lens=57,res=920,
        lights=[('Awning',(-2.4,-2,4.4),265,3.4,0xFFF4CD),('Fill',(2.3,-3.7,2.4),191,2.6,0xFFF6F8),
                ('Mint',(-2,.7,2.75),199,1.6,0x4DEFCF),('Neon',(1.1,1.1,2.36),227,1.5,0xFF847B)])


if __name__=='__main__':
    main()
