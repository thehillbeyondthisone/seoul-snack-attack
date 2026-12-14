"""낙지 막차 · Last Octobus. The conductor IS the village bus.

Blender metres, nose towards -Y, roof seat faces the same way. After glTF
export each of the eight arm meshes turns about its own shoulder in Three.
The paper route boards stay blank for the game's two language settings.
"""
from math import cos, sin, pi, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib import export_glb, hex_rgba, parse_argv, principled, render_preview, reset_scene

palette = dict(
    ink=0x191D37, violet=0x3A2B50, hull=0x15495A, petrol=0x0B6971,
    bay=0x008B84, aqua=0x0AB5A3, mint=0x65DBC0, sea=0xB1F0D2,
    glass=0x273D61, tide=0x39587B, sky=0x5886A6, mist=0x95CACB,
    metal=0x62969A, steel=0xA5CFBD, white=0xFFFFEA, paper=0xFFF0BF,
    toast=0xEEBA7A, gold=0xFFAD2D, brass=0xBE692A, yellow=0xFFDD66,
    bean=0x60233A, berry=0x99304D, jam=0xBE364C, red=0xE93942,
    pink=0xFF605E, melon=0xFF826D, blush=0xFFAC83, pearl=0xFFD1A3,
    sun=0xFFDC93, cherry=0xFF4026, lemon=0xFFF6BF,
)
body, cabin, lamps, stops, eyes = 'octoCoach', 'octoCabin', 'octoLamps', 'octoBrake', 'octoEyes'
glow = {cabin:(0xFF620D,.66), lamps:(0xFFAC43,1.65), stops:(0xFF0801,1.95),
        eyes:(0xFFF0D6,.32)}
batch = {name:[] for name in [body,cabin,lamps,stops,eyes]}
origin = {}
up, front = Vector((0,0,1)), Vector((0,-1,0))


def face(points, colour, part=body):
    batch[part].append((points,colour))


def skin(rings, colour, part=body, caps=True):
    for a,b in zip(rings,rings[1:]):
        for i in range(len(a)):
            face([a[i-1],a[i],b[i],b[i-1]],colour,part)
    if caps:
        face(rings[0][::-1],colour,part)
        face(rings[-1],colour,part)


def rounded(w,h,r,n=3):
    if not r:
        return [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
    corners = [(w/2-r,h/2-r),(r-w/2,h/2-r),(r-w/2,r-h/2),(w/2-r,r-h/2)]
    return [(x+r*cos((i+j/n)*pi/2),y+r*sin((i+j/n)*pi/2))
            for i,(x,y) in enumerate(corners) for j in range(n+1)]


def circle(w,h,n=20):
    return [(cos(i*tau/n)*w/2,sin(i*tau/n)*h/2) for i in range(n)]


def tube(points, radius, colour, n=6, normal=front, closed=False, part=body):
    path = [Vector(pt) for pt in points]
    rings = []
    for i,p in enumerate(path):
        a = path[i-1] if i or closed else p
        b = path[(i+1)%len(path)] if i+1<len(path) or closed else p
        axis = (b-a).normalized()
        v = axis.cross(normal).normalized()
        u = v.cross(axis)
        rings.append([p+(cos(j*tau/n)*u+sin(j*tau/n)*v)*radius for j in range(n)])
    if closed:
        rings.append(rings[0])
    skin(rings,colour,part,not closed)


def stack(x,y,levels,shape):
    # The paint specified at each level runs to the next station.
    rows = [[(x+dx,y+dy,z) for dx,dy in shape(*dims)] for z,col,*dims in levels]
    face(rows[0][::-1],levels[0][1])
    for i,level in enumerate(levels[:-1]):
        skin(rows[i:i+2],level[1],caps=False)
    face(rows[-1],levels[-1][1])


def shell(x,y,z,w,d,h,r,col):
    stack(x,y,[(z-h/2,col,w,d,r),(z+h/2,col,w,d,r)],rounded)


class Wall:
    """Draw fittings in their local elevation, positive depth out of the bus."""
    def __init__(self, x, y, normal):
        self.normal = Vector(normal)
        self.right = up.cross(self.normal)
        self.origin = Vector((x,y,0))

    def p(self,x,z,d):
        return self.origin+self.right*x+up*z+self.normal*d

    def patch(self,points,d,col,part=body):
        face([self.p(x,z,d) for x,z in points],col,part)

    def shape(self,x,z,d,points,col,depth=0,part=body):
        edge = [self.p(x+s,z+t,d) for s,t in points]
        if depth:
            skin([[p-self.normal*depth for p in edge],edge],col,part)
        else:
            face(edge,col,part)

    def rect(self,x,z,d,w,h,r,col,depth=0,part=body):
        self.shape(x,z,d,rounded(w,h,r,2),col,depth,part)

    def oval(self,x,z,d,w,h,col,depth=0,part=body,n=16):
        self.shape(x,z,d,circle(w,h,n),col,depth,part)

    def wire(self,points,d,r,col,closed=False,n=6,part=body):
        tube([self.p(x,z,d) for x,z in points],r,col,n,self.normal,closed,part)


def coach():
    # Pressed steel belly and a rolled, continuous enamel waistline.
    stack(0,0,[
        (.21,'ink',1.53,4.12,.28),(.335,'hull',1.94,4.60,.24),
        (.445,'petrol',2.084,4.73,.22),(.48,'bay',2.14,4.79,.22),
        (.57,'aqua',2.16,4.86,.22),(.965,'bay',2.16,4.86,.22),
        (1.004,'paper',2.16,4.86,.22),(1.025,'red',2.16,4.86,.22),
        (1.076,'gold',2.16,4.86,.22),(1.105,'paper',2.16,4.86,.22),
        (1.152,'toast',2.16,4.86,.22),(1.177,'paper',2.16,4.86,.22),
        (2.383,'mint',2.16,4.86,.22),(2.403,'petrol',2.195,4.90,.23),
        (2.455,'aqua',2.195,4.90,.23),(2.504,'mint',2.14,4.84,.23),
        (2.56,'aqua',1.94,4.66,.27),(2.571,'aqua',1.78,4.44,.28)
    ],rounded)
    shell(0,0,.491,2.194,4.98,.116,.25,'hull')
    shell(0,0,.537,2.201,4.99,.057,.25,'steel')
    for s in [-1,1]:
        wall = Wall(0,s*2.43,(0,s,0))
        # A recessed cream writing surface, bordered by thin brass and navy.
        wall.rect(0,2.245,.028,1.716,.35,.075,'hull',.04)
        wall.rect(0,2.245,.044,1.658,.316,.06,'gold',.018)
        wall.rect(0,2.245,.060,1.61,.291,.045,'paper',.019)
        for a in [-1,1]:
            wall.oval(a*.919,2.245,.029,.084,.102,'brass',.054,n=10)
            wall.oval(a*.919,2.245,.036,.06,.071,'sun',.01,lamps,n=10)
        # Stamped bumper pads and a miniature route-eight plate.
        for a in [-1,1]:
            wall.rect(a*.56,.495,.105,.208,.148,.038,'ink',.079)
            wall.rect(a*.56,.506,.106,.163,.08,.022,'metal')
        wall.rect(0,.508,.104,.432,.151,.018,'petrol',.056)
        wall.rect(0,.508,.106,.401,.124,.012,'yellow')
        for i in [-1,0,1]:
            wall.oval(i*.11,.508,.108,.075,.081,'hull',n=8)
            for j in ([-1,1] if i==1 else [0]):
                wall.oval(i*.11,.508+j*.016,.11,.038,.042 if i!=1 else .02,'yellow',n=8)


def windows(wall):
    # Sea-coloured glazing under a bright transfer strip. Shadows of
    # passengers and a row of ring pulls are painted across the warm glass.
    for i,x in enumerate([-1.77,-.89,0,.89,1.77]):
        if i==2:
            door(wall)
            continue
        wall.rect(x,1.619,.022,.842,.825,.092,'petrol',.031)
        wall.rect(x,1.619,.026,.782,.765,.072,'ink')
        wall.rect(x,1.624,.028,.731,.698,.056,'sun',part=cabin)
        wall.rect(x,1.919,.031,.728,.122,.047,'toast')
        wall.rect(x,1.857,.035,.747,.037,0,'berry')
        wall.wire([(x-.203,1.853),(x-.203,1.77)],.036,.011,'brass',n=4)
        wall.wire([(x-.203+u,1.719+v) for u,v in circle(.10,.115,10)],.037,.012,'jam',True,4)
        wall.rect(x,1.332,.036,.705,.104,.041,'brass')
        # Three round little commuters. One has fallen asleep standing up.
        if i!=3:
            a=x+.048
            wall.oval(a,1.445,.038,.365,.29,'bean')
            wall.rect(a,1.31,.040,.457,.087,.04,'bean')
            if i==0:
                wall.patch([(a-.27,1.36),(a-.088,1.46),(a-.271,1.542)],.042,'bean')
                wall.oval(a+.108,1.463,.044,.036,.036,'gold',n=8)
            elif i==1:
                wall.wire([(a,1.568),(a+.06,1.663)],.04,.021,'bean',n=4)
                wall.oval(a+.104,1.656,.04,.144,.062,'bean',n=10)
            else:
                wall.oval(a-.14,1.555,.04,.118,.118,'bean',n=10)
                wall.oval(a+.14,1.555,.04,.118,.118,'bean',n=10)
        wall.patch([(x+.165,1.61),(x+.31,1.812),(x+.31,1.832),(x+.24,1.832),(x+.088,1.61)],.043,'paper')
        wall.rect(x,1.213,.049,.826,.049,.018,'bay',.054)
        # Paper fare strip with a punched-off corner, two perforations
        # and successive sun / wave cancellation marks.
        wall.rect(x,.83,.008,.856,.224,.022,'paper')
        for dx in [-.407,.407]:
            for j in [-1,0,1]:
                wall.oval(x+dx,.83+j*.072,.01,.033,.036,'aqua',n=7)
        wall.rect(x-.268,.83,.012,.168,.19,.014,'red')
        wall.oval(x-.268,.83,.014,.097,.097,'yellow',n=12)
        wall.patch([(x-.34,.765),(x-.203,.765),(x-.246,.808),(x-.27,.79),(x-.304,.818)],.016,'paper')
        for j in range(2):
            wall.rect(x+.036,.862-j*.064,.011,.357-j*.076,.029,0,'petrol')
        wall.oval(x+.303,.831,.012,.135,.135,'brass',n=12)
        wall.oval(x+.303,.831,.014,.106,.106,'paper',n=12)
        wall.patch([(x+.258,.83),(x+.278,.85),(x+.305,.823),(x+.338,.86),(x+.352,.847),(x+.303,.794)],.016,'jam')
        wall.rect(x,2.274,.01,.685,.046,.02,'toast')
        for a in [-1,1]:
            wall.oval(x+a*.277,2.274,.014,.018,.018,'metal',n=6)
    for x in [-2.073,2.073]:
        wall.rect(x,.643,.012,.195,.083,.03,'petrol',.031)
        wall.rect(x,.643,.016,.152,.055,.022,'sun',part=cabin)
    x=-wall.normal.x*1.35
    wall.rect(x,2.255,.021,1.456,.287,.047,'petrol',.026)
    wall.rect(x,2.255,.035,1.397,.263,.034,'gold',.017)
    wall.rect(x,2.255,.04,1.355,.234,.031,'paper',.009)


def door(wall):
    wall.rect(0,1.286,.025,.901,1.66,.087,'hull',.038)
    for a in [-1,1]:
        x=a*.209
        wall.rect(x,1.303,.039,.392,1.536,.066,'bay',.018)
        wall.rect(x,1.594,.042,.325,.859,.065,'ink')
        wall.rect(x,1.599,.044,.276,.791,.048,'tide')
        wall.patch([(x-.138,1.453),(x+.138,1.742),(x+.138,1.878),(x-.138,1.589)],.047,'sky')
        wall.rect(x,.821,.043,.31,.446,.059,'mint')
        wall.rect(x-a*.101,1.14,.061,.042,.255,.017,'gold',.018)
        for j in range(3):
            wall.rect(x,.681+j*.057,.046,.225,.025,0,'petrol')
    wall.rect(0,.501,.111,.918,.097,.03,'yellow',.121)
    wall.rect(0,2.175,.03,.509,.08,.025,'gold',.045)
    wall.rect(0,2.175,.032,.452,.05,.023,'lemon',part=lamps)


def faceplate():
    w=Wall(0,-2.43,front)
    w.rect(0,1.62,.028,1.933,.895,.158,'petrol',.057)
    w.rect(0,1.62,.036,1.867,.844,.152,'ink')
    w.rect(0,1.648,.042,1.814,.725,.134,'glass')
    w.rect(0,1.837,.046,1.755,.249,.117,'tide')
    for a in [-1,1]:
        x = a*.426
        w.oval(a*.684,1.364,.047,.223,.078,'pink')
        for j in [-1,1]:
            w.oval(a*.684+j*.04,1.373,.048,.027,.034,'pearl',n=8)
        # Sleepy half-open eyes in the reflection. The wiper blades are
        # the heavy eyelids, with the spindles at the lower inner corners.
        def eye(points,d,col):
            w.patch([(x+a*s,1.621+t) for s,t in points[::a]],d,col,eyes if col=='white' else body)
        eye([(-.296,-.004),(-.25,-.113),(-.143,-.188),(.02,-.211),
             (.16,-.174),(.243,-.085),(.276,.064)],.052,'ink')
        eye([(-.266,-.008),(-.227,-.089),(-.136,-.156),(.007,-.18),
             (.143,-.147),(.217,-.072),(.244,.056)],.055,'white')
        eye([(-.196,-.015),(-.174,-.074),(-.113,-.118),(-.019,-.132),
             (.059,-.103),(.101,-.042),(.105,.031)],.058,'ink')
        w.oval(x-.101,1.575,.063,.062,.044,'white',part=eyes,n=10)
        w.oval(x+.037,1.531,.062,.034,.027,'mist',n=8)
        w.wire([(a*.121,1.248),(a*.234,1.391),(a*.336,1.655)],.073,.018,'ink')
        w.oval(a*.121,1.251,.091,.092,.092,'hull',.049,n=12)
        w.oval(a*.121,1.251,.093,.044,.044,'steel',n=10)
        w.wire([(a*.113,1.613),(a*.25,1.631),(a*.554,1.667),(a*.747,1.678)],.093,.034,'ink')
        w.wire([(a*.122,1.628),(a*.615,1.687)],.126,.009,'metal',n=4)
        w.wire([(a*.215,1.843),(a*.319,1.878),(a*.44,1.868)],.054,.021,'mist')
        # Catchlight from the overhead fluorescent tube.
        w.patch([(u*a,v) for u,v in [(.551,1.847),(.624,1.955),(.742,1.955),(.654,1.847)][::-a]],.049,'sky')
        w.wire([(a*.704,1.857),(a*.763,1.937)],.05,.012,'sky',n=4)
        # Twin vintage headlight surrounds, bright dipped lamp, amber lower marker.
        x=a*.737
        for d,r,col,name in [(.032,.422,'petrol',body),(.055,.373,'paper',body),(.071,.312,'brass',body),
                             (.087,.277,'ink',body),(.098,.233,'lemon',lamps)]:
            w.oval(x,.875,d,r,r,col,.024,name,n=18)
        w.rect(x,.637,.035,.194,.062,.024,'sun',.041,cabin)
        for j in range(3):
            w.rect(a*.395,.726+j*.077,.018,.187,.042,.019,'petrol',.024)
        # Offset booms and deep two-tone mirror shells.
        tube([(a*.925,-2.397,1.99),(a*1.133,-2.377,2.017),(a*1.32,-2.357,1.957),
              (a*1.36,-2.34,1.88),(a*1.36,-2.34,1.714)],.029,'hull')
        w.rect(a*1.36,1.59,-.032,.23,.425,.086,'ink',.137)
        w.rect(a*1.36,1.602,-.01,.213,.397,.081,'aqua',.044)
        w.rect(a*1.36,1.617,-.008,.133,.276,.054,'mint')
        w.rect(a*1.36,1.481,-.006,.167,.048,.019,'sun',part=cabin)
        mirror=Wall(0,-2.43,-front)
        mirror.rect(a*1.36,1.6,.17,.187,.365,.072,'sky')
        mirror.rect(a*1.36,1.684,.171,.168,.13,.049,'mist')
    # Blushing, trumpet-shaped siphon.
    lip = [(.005,.502,.424,.928,'jam'),(.124,.33,.294,.903,'red'),
           (.179,.43,.385,.893,'pink'),(.22,.464,.415,.889,'melon'),
           (.261,.43,.382,.889,'blush'),(.277,.325,.289,.89,'pink'),
           (.254,.243,.216,.89,'berry'),(.184,.221,.204,.889,'bean')]
    rings = [[w.p(s,z+t,d) for s,t in circle(u,v)] for d,u,v,z,col in lip]
    for i,row in enumerate(rings[:-1]):
        skin([row,rings[i+1]],lip[i][-1],caps=False)
    face(rings[-1],'bean')
    w.oval(-.091,1.021,.273,.076,.036,'paper',n=10)


def tail():
    w=Wall(0,2.43,-front)
    w.rect(0,1.658,.026,1.882,.804,.147,'hull',.051)
    w.rect(0,1.658,.029,1.785,.733,.123,'ink')
    w.rect(0,1.658,.032,1.713,.665,.106,'sun',part=cabin)
    # Scalloped café curtain and two plump commuters, watching the road.
    for i in range(7):
        x=(i-3)*.224
        w.oval(x,1.888,.037,.25,.215,'red',n=12)
        w.rect(x,1.942,.038,.223,.088,0,'red')
        w.oval(x,1.826,.04,.057,.046,'yellow',n=8)
    for a in [-1,1]:
        x=a*.334
        w.shape(x,1.465,.048,[(u,v) for u,v in circle(.52,.478,20) if v>-.12],'berry')
        w.shape(x,1.461,.051,[(u,v) for u,v in circle(.474,.437,20) if v>-.12],'pink' if a==1 else 'gold')
        for s in [-1,1]:
            w.oval(x+s*.093,1.559,.053,.037,.071,'bean',n=10)
            w.oval(x+s*.149,1.506,.053,.054,.026,'paper',n=8)
        w.oval(x,1.498,.054,.085,.065,'bean',n=12)
        w.oval(x,1.5,.056,.049,.033,'blush',n=10)
        w.wire([(x-.096,1.658),(x-.044,1.709),(x+.097,1.74)],.053,.019,'petrol')
        w.oval(x,1.691,.058,.218,.051,'bay',n=12)
        w.oval(x-.015,1.729,.058,.043,.041,'yellow',n=10)
        x=a*.754
        w.rect(x,.832,.037,.294,.508,.087,'paper',.053)
        w.rect(x,.832,.051,.261,.474,.085,'ink',.018)
        w.oval(x,.926,.069,.211,.21,'cherry',.024,stops)
        w.oval(x,.96,.071,.159,.046,'blush')
        w.rect(x,.763,.068,.203,.096,.04,'sun',.021,cabin)
        w.rect(x,.664,.068,.188,.065,.027,'lemon',.021,lamps)
    w.rect(0,1.355,.077,1.679,.139,.064,'hull',.047)
    w.rect(0,1.38,.078,1.545,.034,.016,'mint')
    w.rect(0,1.17,.025,1.164,.116,.044,'ink',.034)
    w.rect(0,.842,.022,.978,.346,.074,'bay',.03)
    for i in range(4):
        w.rect(0,.728+i*.071,.025,.822,.041,.019,'hull')
        w.rect(0,.745+i*.071,.027,.824,.014,0,'mint')
    # Hand-marked route badge above the engine louvres, like a stop button.
    w.oval(0,.835,.059,.34,.333,'paper',.042)
    w.oval(0,.835,.068,.293,.291,'red',.018)
    for z in [.78,.893]:
        w.oval(0,z,.071,.148,.146,'yellow')
        w.oval(0,z,.072,.075,.071,'red')


def conductor():
    # Large soft mantle just above the destination blinds.
    x,y=0,-1.487
    stack(x,y,[
        (2.503,'jam',1.685,1.586),(2.546,'red',1.919,1.753),
        (2.631,'pink',1.965,1.813),(2.807,'pink',1.904,1.77),
        (2.98,'melon',1.748,1.674),(3.155,'melon',1.49,1.438),
        (3.283,'blush',1.154,1.151),(3.364,'blush',.786,.773),
        (3.392,'blush',.321,.322)],circle)
    for a in [-1,1]:
        # Dappled cheeks on both sides. Offset flat spots along the local tangent.
        for angle,z,r,paint in [(.83,2.738,.077,'blush'),(1.27,2.77,.086,'pearl'),
                               (1.545,2.853,.065,'blush'),(1.75,2.728,.11,'melon'),
                               (2.245,2.768,.077,'blush'),(2.443,2.888,.05,'pearl'),
                               (2.59,2.692,.042,'blush')]:
            angle*=a
            radius=.957-(z-2.776)*.23
            normal=Vector((sin(angle),-cos(angle),0))
            spot=Wall(radius*normal.x,y+(radius-.063)*normal.y,normal)
            spot.oval(0,z,.014,r*2,r*1.63,paint,.048,n=12)
    # Peaked marine cap with a ticket-punch badge and brass wing bars.
    stack(0,y-.164,[
        (3.153,'ink',1.201,1.143),(3.242,'hull',1.308,1.262),
        (3.35,'gold',1.344,1.287),(3.392,'toast',1.389,1.331),
        (3.417,'paper',1.621,1.465),(3.544,'white',1.669,1.555),
        (3.654,'paper',1.331,1.319),(3.685,'paper',.819,.824)
    ],circle)
    stack(0,y-.621,[(3.113,'ink',1.342,.765),(3.145,'hull',1.436,.849),
                         (3.208,'tide',1.391,.836),(3.232,'hull',1.228,.632)],circle)
    w=Wall(0,y-.909,front)
    for a in [-1,1]:
        for j in range(3):
            w.rect(a*(.273-j*.019),3.45-j*.052,-.021,.292-j*.043,.041,.018,'gold',.125)
        side=Wall(a*.61,y,(a,0,0))
        side.oval(-a*.243,3.318,.053,.123,.123,'yellow',.04,n=12)
    w.oval(0,3.424,.034,.374,.372,'brass',.078,n=20)
    w.oval(0,3.424,.041,.33,.33,'yellow')
    w.oval(0,3.424,.044,.271,.272,'petrol')
    w.wire([(-.087,3.433),(-.078,3.385),(0,3.348),(.077,3.385),(.087,3.433)],.048,.014,'yellow')
    w.rect(0,3.415,.065,.03,.139,0,'yellow')
    w.rect(0,3.448,.065,.114,.026,0,'yellow')
    w.oval(0,3.492,.065,.06,.06,'yellow',n=10)
    w.oval(0,3.492,.066,.029,.029,'petrol',n=8)


def ticket_seat():
    # A cream-piped fabric cushion under the rider and brass grab handles.
    stack(0,.5,[
        (2.556,'hull',1.057,1.013,.163),(2.623,'jam',1.066,1.014,.165),
        (2.679,'paper',1.063,1.012,.167),(2.703,'red',1.066,1.012,.168),
        (2.743,'pink',1.018,.976,.181),(2.77,'red',.931,.884,.181)
    ],rounded)
    for a in [-1,1]:
        x=a*.554
        tube([(x,.012,2.554),(x,.012,2.782),(x,.048,2.877),(x,.142,2.915),
              (x,.942,2.915),(x,1.044,2.818),(x,1.044,2.541)],.034,'gold',8,Vector((1,0,0)))
        for y in [.012,1.044]:
            shell(x,y,2.622,.116,.116,.132,.025,'petrol')
        tube([(a*.842,-.456,2.547),(a*.842,-.456,2.73),(a*.842,-.41,2.782),
              (a*.842,1.943,2.782),(a*.842,2,2.73),(a*.842,2,2.548)],.026,'steel',8,Vector((1,0,0)))
        for j in range(4):
            y=.185+j*.202
            face([(x*.706-.046,y-.015,2.772),(x*.706+.046,y-.015,2.772),
                  (x*.706+.046,y+.015,2.772),(x*.706-.046,y+.015,2.772)],'paper')
    stack(.554,.215,[(2.871,'hull',.197,.193),(2.937,'gold',.212,.21),
                      (2.966,'jam',.207,.202),(3.007,'red',.166,.165),
                      (3.015,'red',.124,.124)],circle)
    # Rear seat bolster leaves ample space for the backpack.
    shell(0,1.162,2.823,1.104,.18,.47,.084,'jam')
    for a in [-1,1]:
        w=Wall(0,1.162,(0,a,0))
        w.rect(0,2.897,.099,1.089,.479,.143,'paper',.097)
        w.rect(0,2.897,.116,1.025,.413,.118,'red',.022)
        for i in range(-3,4):
            w.rect(i*.119,2.88,.118,.014,.35,.006,'jam')
        for z in [2.836,2.957]:
            w.oval(0,z,.119,.164,.163,'paper')
            w.oval(0,z,.121,.085,.081,'red')
    # Non-slip roof treads and a compact baggage vent.
    for j in range(4):
        shell(0,-.116-j*.094,2.575,.931,.051,.012,.023,'petrol')
    shell(0,1.786,2.614,1.331,.757,.127,.112,'petrol')
    shell(0,1.786,2.672,1.364,.772,.055,.117,'mint')
    for i in range(7):
        shell(0,1.52+.087*i,2.703,1.06,.047,.019,.018,'hull')


def arm(side,index):
    # Mirrored extremities wrap around the bumpers. The middle pair
    # inch down the road in opposite directions. Curves are sampled into
    # a tapered, striped skin with two-colour cups on its exposed belly.
    name='octoArm'+('L' if side==1 else 'R')+str(index)
    batch[name]=[]
    y=[-1.788,-.625,.625,1.788][index]
    direction=-1 if y<0 else 1
    if index in [0,3]:
        path=[(.846,0,.602,.257),(1.018,.071,.446,.254),
              (1.113,.198,.291,.236),(1.167,.392,.205,.205),
              (1.128,.583,.175,.177),(1.001,.748,.176,.152),
              (.821,.796,.23,.117),(.739,.765,.347,.084),
              (.779,.716,.424,.05),(.841,.716,.428,.022)]
    else:
        path=[(.848,0,.609,.254),(.991,-.125,.437,.246),
              (1.113,-.188,.275,.232),(1.16,-.129,.205,.203),
              (1.218,.058,.17,.169),(1.261,.257,.174,.146),
              (1.307,.429,.247,.117),(1.338,.463,.374,.09),
              (1.363,.397,.468,.062),(1.377,.303,.46,.038),
              (1.372,.274,.406,.019)]
    knots=[Vector((x*side,y+direction*dy,z,r)) for x,dy,z,r in path]
    curve=[]
    for i,b in enumerate(knots[:-1]):
        a,c,d=knots[max(i-1,0)],knots[i+1],knots[min(i+2,len(knots)-1)]
        curve.extend([b,(b+c)*.5625-(a+d)*.0625])
    curve.append(knots[-1])
    outside=Vector((side,0,0))
    rings=[]
    cups={}
    for i,k in enumerate(curve):
        p,r=k.xyz,k.w
        t=(curve[min(i+1,len(curve)-1)]-curve[max(0,i-1)]).xyz.normalized()
        # Parallel transport the facing direction around both end curls.
        v=t.cross(outside).normalized()
        u=v.cross(t)
        outside=u
        rings.append([p+(u*cos(j*pi/6)+v*sin(j*pi/6))*r for j in range(12)])
        if 4<=i<len(curve)-1 and i%2==0:
            cups[i]=(p,u,v,t,r)
    for a,b in zip(rings,rings[1:]):
        for i in range(12):
            j=min(i,11-i)
            col=['blush','melon','pink','pink','red','jam'][j]
            if (a[i].z+b[i].z)*.5<.073:
                col='jam'
            face([a[i],a[(i+1)%12],b[(i+1)%12],b[i]],col,name)
    face(rings[0][::-1],'jam',name)
    face(rings[-1],'pink',name)
    for i,(p,u,v,t,r) in cups.items():
        # Tangent × transverse points inward, so use V × tangent for cups.
        w=min(.069,.42*r,(curve[i+1]-curve[i-1]).xyz.length*.411)
        cup=[]
        for dist,size in [(-.32,.76),(.16,1),(.29,.89),(.25,.56)]:
            cup.append([p+u*(r+w*dist)+(v*cos(j*pi/4)+t*sin(j*pi/4))*w*size for j in range(8)])
        for a,b,col in zip(cup,cup[1:],['pink','pearl','paper']):
            skin([a,b],col,name,caps=False)
        face(cup[-1],'jam',name)
    floor=min(p.z for points,_ in batch[name] for p in points)
    origin[name]=knots[0].xyz-up*floor
    batch[name]=[([p-up*floor for p in points],col) for points,col in batch[name]]


def emit():
    materials={}
    for name,polys in batch.items():
        paint=name if name in glow else body
        if paint not in materials:
            emission,strength=glow.get(paint,(None,0))
            mat=principled(paint,0xFFFFFF,roughness=.44,specular=.36,
                           emission_hex=emission,emission_strength=strength,srgb=True)
            tree=mat.node_tree
            node=tree.nodes.new('ShaderNodeVertexColor')
            node.layer_name='Enamel'
            tree.links.new(node.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
            materials[paint]=mat
        vertices,faces,colours=[],[],[]
        pivot=origin.get(name,Vector())
        for points,col in polys:
            faces.append(tuple(range(len(vertices),len(vertices)+len(points))))
            vertices.extend(Vector(p)-pivot for p in points)
            colours.extend([hex_rgba(palette[col])]*len(points))
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(vertices,[],faces)
        mesh.update()
        if mesh.validate(verbose=True):
            raise ValueError('Invalid mesh: '+name)
        swatches=mesh.color_attributes.new(name='Enamel',type='BYTE_COLOR',domain='POINT')
        for item,rgba in zip(swatches.data,colours):
            item.color_srgb=rgba
        mesh.materials.append(materials[paint])
        obj=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location=pivot
        print(name,sum(len(f)-2 for f in faces),'triangles')


def main():
    out,preview=parse_argv()
    reset_scene()
    coach()
    windows(Wall(1.08,0,(1,0,0)))
    windows(Wall(-1.08,0,(-1,0,0)))
    faceplate()
    tail()
    conductor()
    ticket_seat()
    for side in [-1,1]:
        for index in range(4):
            arm(side,index)
    emit()
    export_glb(out)
    # The curved floor is preview-only. Keep its distant horizon out of shot.
    mesh=bpy.data.meshes.new('Cyclorama')
    profile=[(-30,-.002)]+[(4+5*sin(i*pi/32),4.998-5*cos(i*pi/32)) for i in range(17)]+[(9,30)]
    mesh.from_pydata([(x,y,z) for y,z in profile for x in [-38,38]],[],
                     [(i,i+1,i+3,i+2) for i in range(0,2*len(profile)-2,2)])
    for polygon in mesh.polygons:
        polygon.use_smooth=True
    mesh.materials.append(principled('Evening',0x403052,srgb=True,roughness=.75))
    bpy.context.collection.objects.link(bpy.data.objects.new('Cyclorama',mesh))
    render_preview(preview,look_at=(0,-.31,1.529),camera_loc=(6.38,-9.32,5.77),lens=60,
                   res=1120,world_strength=.69,lights=[
                       ('Morning',(1,-6,3.2),221,4,0xFFFFFF),
                       ('Evening',(5,-6,8),385,5,0xFFEFD3),
                       ('Peach tea',(-5,-3,6),287,5,0xFFE9B8),
                       ('Shore',(2,3,7),439,4,0x82CAFF),
                       ('Rear',(-5,4,5),362,4,0xFFA563)])


if __name__=='__main__':
    main()
