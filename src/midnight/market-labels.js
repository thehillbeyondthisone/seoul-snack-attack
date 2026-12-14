import * as THREE from 'three';

// One sheet of painted wrappers, plate stamps, cap seals and edge patterns.
// All coordinates refer to unscaled, world-baked project GLBs in metres.
const size=1536;
const bottle=[0,0,1024,512],cup=[0,512,1024,512];
const pancakePlate=[1024,0,512,512],sausagePlate=[1024,512,512,512];
const circlets=Array.from({length:6},(_,i)=>[256*(i%3),1024+256*Math.floor(i/3),256,256]);
const trims=Array.from({length:4},(_,i)=>[768,1024+96*i,768,96]);
const plateTop=[768,1408,128,128], casing=[896,1408,384,128], white=[1280,1408,256,128];
const tau=2*Math.PI;

// The exported cylindrical surfaces already split the back vertices at the
// seam. Keep that split and all indices, even at the rolled lip of the cup.
// Planar endcaps use the entire disk, facing out on both sides.
export function labelUV(g,name) {
  const {position:p,normal:n,uv}=g.attributes;
  let tile,u,v,i;
  function disk(rect,x,z,r) {
    tile=rect;u=.5+.5*x/r;v=.5+(n.getY(i)<-.9?-.5:.5)*z/r;
  }
  function wrap(rect,y,height) {
    tile=rect;
    u=uv.getX(i);
    v=1-y/height;
  }
  for(i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const end=Math.abs(n.getY(i))>.99;
    tile=white;u=v=.5;
    if(name==='banana_body') {
      if(end)disk(circlets[4],x,z,y<.04?.023:.028);
      else wrap(bottle,y,.082);
    } else if(name==='banana_cap') {
      if(end)disk(circlets[4],x,z,.0155);
      else wrap(trims[0],y-.097,.012);
    } else if(name==='cup_paper') {
      if(Math.hypot(x,z)<.0335)disk(circlets[5],x,z,.033);
      else {
        wrap(cup,y,.095);
        // Keep the inside of the cup unprinted above the gochujang.
        if(x*n.getX(i)+z*n.getZ(i)<0)v=.012;
      }
    } else if(name==='paper_tray'||name==='platter_steel') {
      const cake=name==='paper_tray';
      if(!cake && end && n.getY(i)>0)disk(plateTop,x,z,.078);
      else if(end)disk(cake?pancakePlate:sausagePlate,x,z,cake?.072:.078);
      else wrap(trims[cake?1:2],y,cake?.008:.007);
    } else if(name==='hotteok_sugar') {
      // Three individual glazed tops in a single object. The back pair
      // face away from the front pancake, like a little round table.
      if(y>.043)disk(circlets[0],x,z-.018,.032);
      else if(y>.035)disk(circlets[1],.02-x,-.008-z,.032);
      else disk(circlets[2],-.018-x,-.012-z,.032);
    } else if(name==='soondae_casing' && i<174) {
      // The three long casings precede the three coins. Project along
      // each cylinder's own end-to-end axis, derived from its cap vertices.
      const a=Math.floor(i/58)*58,b=a+3;
      const dx=(p.getX(b)-p.getX(a))/.072,dz=(p.getZ(b)-p.getZ(a))/.072;
      const sx=x-p.getX(a),sz=z-p.getZ(a);
      tile=casing;
      u=(sx*dx+sz*dz)/.072;
      v=.5+(sx*dz-sz*dx)/.026;
    } else if(name==='soondae_stuffing') {
      const a=x<0?-.038:z<0?.032:.04,b=x<0?.028:z<0?-.032:.018;
      disk(circlets[3],x-a,z-b,.009);
    } else if(name==='banana_neck' && !end)wrap(trims[3],y-.082,.016);
    const [left,top,w,h]=tile;
    uv.setXY(i,(left+6+THREE.MathUtils.clamp(u,0,1)*(w-12))/size,
      (top+6+THREE.MathUtils.clamp(v,0,1)*(h-12))/size);
  }
}

const ink='#301836',cream='#fff5ce',gold='#ffd43a',pink='#ff468b',red='#ea2c37',jade='#10d1af';

function line(c,d,stroke,width=6,fill=null) {
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
}
function dot(c,x,y,w,h,color,angle=0) {
  c.beginPath();c.ellipse(x,y,w,h,angle,0,tau);c.fillStyle=color;c.fill();
}
function star(c,x,y,r,color) {
  c.save();c.translate(x,y);c.scale(r/20,r/20);
  line(c,'M0 -22 Q3 -3 17 0 Q3 3 0 22 Q-3 3 -17 0 Q-3 -3 0 -22Z',null,0,color);
  c.restore();
}
function stripe(c,y,h,color,w=1024) {
  c.fillStyle=color;c.fillRect(0,y,w,h);
}

// Rounded sign-painter's strokes. No dependency on fonts, browser fallback
// or the current subtitle language. The print on the food stays in Korean.
const letters={
  바:'M12 16V81H54V16 M13 47H53 M77 8V92 M78 43H94',
  나:'M14 16V78Q34 80 56 76 M76 8V92 M76 43H94',
  우:'M50 9C9 9 9 50 50 50S91 9 50 9Z M8 69H92 M50 69V94',
  유:'M50 9C9 9 9 50 50 50S91 9 50 9Z M8 69H92 M31 69V94 M69 69V94',
  떡:'M23 12H7V51H23 M54 12H40V51H54 M71 31H89 M89 7V55 M20 72H87V94',
  볶:'M21 3V31H79V3 M21 17H79 M50 46V58 M8 58H92 M16 74H41V95 M57 74H82V95',
  이:'M36 16C1 16 1 80 36 80S71 16 36 16Z M84 8V92',
  호:'M36 7H64 M16 23H84 M50 37C13 37 13 65 50 65S87 37 50 37Z M50 66V88 M8 89H92',
  순:'M49 6Q44 24 17 33 M48 14Q59 27 82 33 M7 48H93 M53 48V72 M20 65V91H84',
  대:'M43 15H12V79L45 77 M60 9V89 M60 44H86 M87 7V93',
};
function word(c,text,y,width,height,color,edge,shadow) {
  const unit=width/text.length;
  for(const [w,dy,pigment] of [[29,5,shadow],[26,0,edge],[13,0,color]]) {
    for(let j=0;j<text.length;j++) {
      const i=j-(text.length-1)*.5;
      c.save();c.translate(i*unit,y+i*i*7+dy);c.rotate(i*.065);
      c.scale(unit/117,height/100);c.translate(-50,-50);
      line(c,letters[text[j]],pigment,text[j]==='볶'?w*.85:w);
      c.restore();
    }
  }
}

function face(c,x,y,scale,mode=0) {
  c.save();c.translate(x,y);c.scale(scale,scale);
  for(const side of [-1,1]) {
    dot(c,side*47,11,13,7,'#ff7069');
    if(mode===2 && side===1)line(c,'M22 -6Q32 -19 42 -6',ink,8);
    else {
      dot(c,side*32,-8,7.5,11,ink);
      dot(c,side*32-2,-12,2.6,3,'#fff');
    }
  }
  if(mode===1) {
    dot(c,0,13,13,15,ink);
    dot(c,0,20,8,5,'#ff7994');
  } else line(c,'M-12 7Q0 25 12 7',ink,6);
  c.restore();
}

function banana(c) {
  // A smiling peeled banana with a little green tuft.
  line(c,'M-26 -38Q-46 -75 -16 -72L0 -48Q4 -87 49 -73Q41 -43 9 -39Z',ink,7,jade);
  line(c,'M-70 8Q-51 -63 8 -56Q50 -52 68 7Q50 35 -5 36Q-48 34 -70 8Z',ink,7,'#fff5b2');
  line(c,'M-108 -8 Q-80 8 -43 16 Q10 24 67 -8 L84 -23 L102 -12 L92 3 Q66 75 -15 64Q-96 55 -108 -8Z',ink,8,gold);
  line(c,'M-82 15 Q-4 77 73 10', '#f3981e',7);
  line(c,'M-37 -33Q-25 -43 -10 -43',cream,8);
  face(c,0,-15,.86);
}

function fire(c) {
  line(c,'M-91 58Q-129 25 -106 -30Q-95 -13 -79 -10Q-83 -58 -42 -78Q-50 -52 -36 -44Q4 -70 6 -113Q59 -80 52 -31Q85 -47 82 -67Q131 -9 89 50Q17 95 -91 58Z',
    ink,9,'#ff8926');
  line(c,'M-62 53Q-103 27 -87 0Q-68 17 -50 8Q-46 -23 -11 -53Q-22 -24 21 -17Q36 -41 32 -57Q105 -8 66 47Z',
    null,0,'#ffe230');
  c.save();c.rotate(-.14);
  line(c,'M-68 34V-17C-68 -74 68 -74 68 -17V34C68 71 -68 71 -68 34Z',ink,8,cream);
  line(c,'M-65 27Q-22 48 66 27V45Q33 75 -64 48Z',ink,6,red);
  face(c,0,-7,.84,1);
  c.restore();
}

function wrapper(c,milk) {
  stripe(c,0,512,milk?'#ffe67b':'#ec2b35');
  if(milk) {
    stripe(c,0,32,ink);stripe(c,10,16,jade);
    stripe(c,154,95,ink);stripe(c,162,82,pink);
    stripe(c,245,227,cream);
    stripe(c,467,45,ink);stripe(c,475,29,jade);
  } else {
    stripe(c,0,37,ink);stripe(c,8,22,'#ffac26');
    stripe(c,395,117,ink);stripe(c,406,95,'#ff9621');
    stripe(c,415,62,'#ffd53a');
  }
  for(let i=0;i<32;i++) {
    const x=i*32;
    if(milk)dot(c,x+16,489,7,6,cream);
    else {
      c.save();c.translate(x,447);c.rotate(.36);
      stripe(c,-31,62,i%2?cream:red,16);
      c.restore();
    }
  }
  for(const x of [0,512,1024]){
    c.save();c.translate(x,0);
    for(const s of [-1,1]){
      c.save();c.scale(s,1);
      star(c,157,milk?294:120,18,milk?'#fe9e1b':gold);
      star(c,121,milk?354:205,12,milk?pink:cream);
      star(c,199,milk?131:252,22,milk?cream:gold);
      dot(c,189,milk?334:79,7,7,milk?jade:cream);
      if(milk) {
        line(c,'M220 52Q245 85 218 98Q192 84 220 52Z','#16745e',5,jade);
        line(c,'M144 416Q177 369 226 356Q200 410 144 416Z','#207263',5,jade);
        line(c,'M145 429Q195 425 221 439',pink,9);
      } else {
        line(c,'M158 195Q191 112 202 178Q201 209 158 195Z',ink,7,'#ffb72e');
        line(c,'M132 229L177 219M129 249L160 254',gold,9);
      }
      c.restore();
    }
    if(milk) {
      word(c,'바나나',85,294,87,'#15474a',cream,'#ef9223');
      c.save();c.translate(0,316);c.scale(.95,.86);banana(c);c.restore();
      word(c,'우유',416,216,77,'#15474a',cream,pink);
    } else {
      c.save();c.translate(0,170);c.scale(1.02,1.19);fire(c);c.restore();
      word(c,'떡볶이',317,314,114,cream,ink,'#ad1838');
    }
    c.restore();
  }
}

function griddle(c,look) {
  dot(c,0,0,104,104,ink);
  dot(c,0,0,97,97,'#d66721');
  dot(c,0,-6,91,86,'#ffad3b');
  line(c,'M-63 -41Q-16 -105 62 -45','#ffdf77',11);
  line(c,'M-47 55Q-9 77 40 60','#e27c20',7);
  for(const [x,y] of [[-63,-20],[-37,-41],[-5,-56],[12,40],[51,42],[65,27]]){
    dot(c,x,y,5,3,'#b96028',.56);
  }
  face(c,0,-1,.89,look);
}

function sausage(c) {
  dot(c,0,0,110,110,ink);
  dot(c,0,0,103,103,'#932f50');
  dot(c,0,0,87,87,'#ffd08e');
  for(let i=0;i<19;i++) {
    const a=tau*i/19;
    dot(c,72*Math.cos(a),72*Math.sin(a),4,9,[ink,'#c14342','#327058'][i%3],a+.52);
  }
  face(c,0,0,.86,2);
}

function medallion(c,i) {
  c.translate(128,128);
  if(i<3 || i===4) {
    const lid=i===4;
    dot(c,0,0,194,194,lid?'#118579':'#b4571b');
    dot(c,0,0,117,117,lid?jade:gold);
    if(!lid){griddle(c,i);return;}
    dot(c,0,0,99,99,cream);
    banana(c);
    star(c,-65,-54,14,pink);star(c,51,67,13,'#ff971c');
  } else if(i===3) {
    dot(c,0,0,192,192,'#5a213d');sausage(c);
  } else {
    dot(c,0,0,192,192,red);dot(c,0,0,111,111,cream);
    c.translate(0,12);c.scale(.84,.84);fire(c);
  }
}

function plate(c,cake) {
  const tint=cake?'#e84c33':'#147075', edge=cake?'#ffbd40':jade;
  c.translate(256,256);
  for(const [r,color] of [[370,ink],[247,edge],[237,tint],[208,cream],[195,ink],[188,cream]]){
    dot(c,0,0,r,r,color);
  }
  for(let j=0;j<28;j++) {
    c.rotate(tau/28);
    if(j%2)dot(c,0,-222,6,6,cream);
    else line(c,'M-18 -222Q0 -241 18 -222Q0 -203 -18 -222Z',null,0,gold);
  }
  for(const s of [-1,1]){
    star(c,s*131,-54,17,tint);
    dot(c,s*110,-101,7,7,edge);
    c.save();c.translate(s*130,10);c.rotate(s*.24);
    line(c,'M-14 7L12 4 M-10 26L9 22',tint,7);
    c.restore();
  }
  c.save();c.translate(0,-55);
  if(cake)griddle(c,1);
  else sausage(c);
  c.restore();
  word(c,cake?'호떡':'순대',95,224,84,ink,cream,edge);
}

function trim(c,i) {
  if(i===3) {
    stripe(c,0,96,cream);
    stripe(c,22,47,pink);
    stripe(c,32,9,'#ffbb99');
    return;
  }
  const tint=['#128274','#d82c45','#117773'][i];
  const edge=[jade,'#ffaf35',jade][i];
  stripe(c,0,96,ink);
  stripe(c,9,78,tint);
  stripe(c,14,8,edge);
  stripe(c,76,5,edge);
  if(i===0) {
    for(let j=0;j<32;j++) {
      c.fillStyle=jade;c.fillRect(j*24,15,14,63);
      c.fillStyle='#89ffe0';c.fillRect(j*24,21,5,42);
    }
  } else for(let j=0;j<24;j++) {
    c.save();c.translate(16+j*32,49);
    line(c,'M-13 -20L0 0L-13 20 M0 -20L13 0L0 20',j%2?edge:cream,6);
    c.restore();
  }
}

function dishTop(c) {
  c.translate(64,64);
  for(const [r,color] of [[98,ink],[62,jade],[59,'#147075'],[52,cream],[49,ink],[47,'#ffde94']])
    dot(c,0,0,r,r,color);
  for(let i=0;i<24;i++) {
    c.rotate(tau/24);
    dot(c,0,-55,i%2?1.6:3.6,1.7,i%2?cream:gold);
    if(i%3===0)star(c,0,-40,6,'#f59052');
  }
}

function sausageGlaze(c) {
  stripe(c,0,128,'#491e45');
  stripe(c,9,111,'#732343');
  stripe(c,21,77,'#9d3553');
  line(c,'M32 42Q145 29 269 40 M299 41L341 44','#e18373',12);
  line(c,'M47 47L82 43 M106 40L134 40','#ffc594',6);
  for(let j=0;j<12;j++)dot(c,19+j*31,80+Math.sin(j*7)*12,7,4,j%2?'#5d1b40':'#de715a',j*.2);
}

export function marketLabels() {
  const paper=globalThis.document?.createElement('canvas');
  if(!paper?.getContext)return null;
  paper.width=paper.height=size;
  const c=paper.getContext('2d');
  c.fillStyle='#ffffff';c.fillRect(0,0,size,size);
  c.lineCap='round';c.lineJoin='round';
  function tile([x,y,w,h],paint,id) {
    c.save();c.translate(x,y);
    c.beginPath();c.rect(0,0,w,h);c.clip();
    c.translate(6,6);c.scale((w-12)/w,(h-12)/h);
    paint(c,id);
    c.restore();
    // Extrude a small gutter for the lower mip levels. Use the opposite
    // edge for the wraps, whose back seam runs through the second mascot.
    const wrap=w===1024;
    c.drawImage(paper,x+6,y+6,w-12,1,x+6,y,w-12,6);
    c.drawImage(paper,x+6,y+h-7,w-12,1,x+6,y+h-6,w-12,6);
    c.drawImage(paper,x+(wrap?w-12:6),y,wrap?6:1,h,x,y,6,h);
    c.drawImage(paper,x+(wrap?6:w-7),y,wrap?6:1,h,x+w-6,y,6,h);
  }
  tile(bottle,wrapper,true);tile(cup,wrapper,false);
  tile(pancakePlate,plate,true);tile(sausagePlate,plate,false);
  circlets.forEach((r,i)=>tile(r,medallion,i));
  trims.forEach((r,i)=>tile(r,trim,i));
  tile(plateTop,dishTop);
  tile(casing,sausageGlaze);
  const map=new THREE.CanvasTexture(paper);
  map.name='심야 분식 · street food wrappers';
  map.flipY=false;map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}

// The unused corner of the atlas is white. All other parts carry the ink
// from the sheet, leaving the original vertex pigments for the food itself.
export function applyLabels(geometry) {
  const {uv,color}=geometry.attributes;
  for(let i=0;i<uv.count;i++)if(uv.getY(i)<white[1]/size || uv.getX(i)<white[0]/size)color.setXYZ(i,1,1,1);
  color.needsUpdate=true;
}
