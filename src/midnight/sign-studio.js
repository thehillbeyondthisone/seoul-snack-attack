import * as T from 'three';

function print(size,height=size) {
  const c=document.createElement('canvas');c.width=size;c.height=height;
  return c.getContext('2d');
}
function map(c) {
  const m=new T.CanvasTexture(c.canvas);m.colorSpace=T.SRGBColorSpace;
  m.generateMipmaps=false;m.minFilter=T.LinearFilter;return m;
}

// One flat turntable print, including contact patches under all four tyres.
function turntable(wheels) {
  const c=print(1024),center=512;
  c.translate(center,center);c.scale(128,128);
  const disc=(r,color)=>{c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.fill();};
  disc(3.96,'#1a122f');disc(3.84,'#f49162');disc(3.74,'#3b3152');
  disc(3.42,'#65527c');disc(3.4,'#382c50');
  for(let i=0;i<96;i++){
    c.fillStyle=i%8===0?'#ffe697':'#87798e';c.fillRect(-.018,3.5,.036,i%8===0?.22:.11);
    c.rotate(Math.PI/48);
  }
  const shadow=(x,z,w,h,alpha)=>{
    c.save();c.translate(x,z);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba(9,4,21,'+alpha+')');g.addColorStop(.52,'rgba(9,4,21,'+alpha*.8+')');
    g.addColorStop(1,'rgba(9,4,21,0)');disc(1,g);c.restore();
  };
  shadow(0,0,2.3,3.5,.91);
  for(const {localPos:p} of Object.values(wheels))shadow(p.x+.25,p.z,.42,.78,1);
  const table=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshBasicMaterial({
    map:map(c),transparent:true,toneMapped:false,depthWrite:false}));
  table.renderOrder=-1;table.rotation.x=-Math.PI/2;table.position.y=-2.367;
  return table;
}

function backdrop(c,w,h,x,y,size){
  const g=c.createRadialGradient(x,y*.76,0,x,y,size*.96);
  g.addColorStop(0,'#a66688');g.addColorStop(.42,'#743950');g.addColorStop(.87,'#311c40');g.addColorStop(1,'#22172f');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  c.save();c.translate(x,y);
  for(let i=0;i<28;i++) {
    c.rotate(Math.PI/14);
    c.beginPath();c.moveTo(0,0);c.lineTo(w*2,0);c.lineTo(w*2,w*.24);c.fillStyle='#ffae7520';c.fill();
  }
  // Irregular foil sparkles around the body silhouette.
  for(let i=0;i<35;i++){
    const a=i*2.4,r=size*(.39+(i%7)*.064);
    c.save();c.translate(Math.cos(a)*r,Math.sin(a)*r*.65);
    const side=size*(i%4===0?.015:.0065);c.scale(side,side);
    c.fillStyle=i%3===0?'#fbbd73':'#fff0ad9c';c.beginPath();c.moveTo(0,-1.32);
    for(let k=0;k<4;k++){c.quadraticCurveTo(0,0,1.32,0);c.rotate(Math.PI/2);}
    c.fill();c.restore();
  }
  c.restore();
  const floor=y+size*.16;
  c.fillStyle='#21142f';c.fillRect(0,floor,w,h);
  c.fillStyle='#f57c65';c.fillRect(0,floor,w,3);
  c.fillStyle='#b34657';c.fillRect(0,floor+5,w,2);
  c.beginPath();
  for(let i=-22;i<=22;i++){
    c.moveTo(x+i*size*.15,floor);c.lineTo(x+i*size*.65,h);
  }
  for(let i=1;i<=10;i++){const v=floor+size*.011*i**1.75;c.moveTo(0,v);c.lineTo(w,v);}
  c.strokeStyle='#482846';c.stroke();
}

// Share the actual shell and sign materials, never the physics transforms.
// Framing follows the free part of the window in portrait and landscape.
export function signStudio({truck,renderer,cutaway,input,tailLights}) {
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,50),scene=new T.Scene();
  const body=truck.body.parent.clone(),graphics=truck.makeover.graphics.clone();
  const shell=body.getObjectByName('body');
  shell.position.y=graphics.position.y=0;graphics.visible=shell.visible=true;
  for(const {pivot,localPos} of Object.values(truck.wheels)){
    const wheel=body.getObjectByName(pivot.name);
    wheel.position.copy(localPos);wheel.rotation.set(0,0,0);
  }
  const spin=new T.Group(),center=new T.Group();
  const lenses=tailLights.face.clone();
  lenses.position.y-=truck.body.position.y;
  lenses.visible=true;lenses.material=lenses.material.clone();
  for(const u of Object.values(lenses.material.uniforms))u.value=0;
  center.position.x=.25;center.add(body,graphics,lenses);
  spin.add(center,turntable(truck.wheels));scene.add(spin);
  const fill=new T.HemisphereLight(0xfff4eb,0xb0a1db,1.85);
  const key=new T.DirectionalLight(0xffebc9,2.45);key.position.set(-4,5,4);
  const rim=new T.DirectionalLight(0xadcaff,3);rim.position.set(4,3,-3);
  scene.add(key,fill,rim);
  camera.position.set(0,4.6,15);camera.lookAt(0,-.23,0);
  const ink=print(2);scene.background=map(ink);
  let target,rect,drag;
  function frame() {
    const w=innerWidth,h=innerHeight,b=target.getBoundingClientRect();
    const x=b.x+b.width/2,y=b.y+b.height/2;
    const scale=Math.min(b.width/7.92,b.height/6.02);
    camera.left=-x/scale;camera.right=(w-x)/scale;
    camera.top=y/scale;camera.bottom=(y-h)/scale;
    camera.updateProjectionMatrix();
    const resolution=Math.min(1,1920/w,1200/h);
    // Reuse the same GPU allocation between paints.
    scene.background.dispose();
    ink.canvas.width=Math.round(w*resolution);ink.canvas.height=Math.round(h*resolution);
    ink.scale(resolution,resolution);backdrop(ink,w,h,x,y,scale*7.8);
    scene.background.needsUpdate=true;rect=[w,h];
  }
  function attach(el) {
    target=el;spin.rotation.y=1.04;frame();
    target.onpointerdown=e=>{target.setPointerCapture(e.pointerId);drag=e.clientX;};
    target.onpointermove=e=>{
      if(drag==null)return;
      spin.rotation.y+=(e.clientX-drag)*.013;drag=e.clientX;
    };
    target.onlostpointercapture=()=>{drag=null;};
  }
  function draw(dt) {
    if(innerWidth!==rect[0]||innerHeight!==rect[1])frame();
    const right=input.keys.has('KeyD')||input.gamepad?.buttons[5]?.pressed;
    const left=input.keys.has('KeyA')||input.gamepad?.buttons[4]?.pressed;
    spin.rotation.y+=(Boolean(right)-Boolean(left))*dt*2.4;
    const old=cutaway.level.value;cutaway.level.value=0;
    renderer.render(scene,camera);
    cutaway.level.value=old;
  }
  return {attach,draw,detach(){target=null;drag=null;}};
}
