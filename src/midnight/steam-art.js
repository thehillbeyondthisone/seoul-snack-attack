import * as THREE from 'three';

const {smoothstep,damp}=THREE.MathUtils;
const TAU=2*Math.PI;
const HALO=-1, VAPOR=0, WIND=1, EMBER=2, ONION=3, SPROUT=4, STAR=5, CLOUD=6;
const mint='#67ffdc', flame='#ff6170', gold='#ffcf48', milk='#fff8d5', plum='#472449';

// Hand-inked steam hoops, silk knots and garnish. The clear aperture in
// the print is 264 texels in radius. Keep that matched to the scored area.
function steamerSheet() {
  const canvas=globalThis.document?.createElement?.('canvas');
  if(!canvas?.getContext)return null;
  canvas.width=896;
  canvas.height=1024;
  const c=canvas.getContext('2d');
  c.lineJoin='round'; c.lineCap='round';
  function draw(path,fill,stroke,width) {
    if(typeof path==='string')path=new Path2D(path);
    if(stroke){ c.strokeStyle=stroke;c.lineWidth=width;c.stroke(path); }
    if(fill){ c.fillStyle=fill;c.fill(path); }
  }
  function circle(r,fill,stroke,width) {
    const p=new Path2D();
    p.arc(0,0,r,0,TAU);
    draw(p,fill,stroke,width);
  }
  const sparkle='M0 -53Q4 -4 38 0Q4 4 0 53Q-4 4 -38 0Q-4 -4 0 -53Z';
  const cloud='M-51 16C-32 13 -41 -14 -20 -13C-13 -46 39 -34 33 -5Q48 -9 56 -19Q48 5 28 5Q22 15 9 14Q23 24 41 19Q28 36 3 25Q-15 18 -24 24Q-20 17 -12 16Q-31 22 -51 16Z';
  const curl='M-38 14Q-24 7 -24 0Q-21 9 -10 7C-28 -4 -5 -33 14 -22C30 -15 24 4 10 6C-3 9 -6 -8 7 -9Q1 -4 9 -2C21 -4 14 -22 1 -15C-14 -8 -9 14 17 10Q12 19 -9 15Q-20 13 -38 14Z';
  function scroll() {
    draw(cloud,mint,plum,4);
    draw(curl,milk);
    draw('M-24 24Q-12 16 5 23T39 20Q20 30 6 26Q-10 20 -24 24Z',gold);
  }
  c.save();
  c.translate(448,448);
  const glow=c.createRadialGradient(0,0,196,0,0,382);
  glow.addColorStop(0,'#ffcf4600');
  glow.addColorStop(.42,'#ffb335ca');
  glow.addColorStop(.58,'#ff8c424c');
  glow.addColorStop(1,'#ff604900');
  circle(382,glow);
  // A double luminous rim. Keep a narrow aubergine keyline so the gate
  // remains legible against the bright eastern sky on the return flight.
  circle(281,null,plum,39);
  circle(281,null,flame,31);
  circle(278,null,gold,26);
  circle(272,null,milk,17);
  circle(271,null,'#fff',7);
  c.setLineDash([9,13]);
  circle(286,null,'#fff1a8',4.5);
  c.setLineDash([]);
  for(let i=0;i<24;i++){
    c.save(); c.rotate(i*TAU/24);
    if(i%6!==0) {
      const dye=[mint,flame,'#ffed98','#9ee4ff'][i%4];
      draw('M-11 -290L-16 -311L0 -306L15 -318L10 -290Z',dye,plum,6);
      draw('M-9 -293L10 -293',null,milk,4);
    }
    c.restore();
  }
  for(const side of [1,-1]) {
    c.save(); c.scale(side,1);
    // Twin norigae tassels hang outside the flight path.
    c.save(); c.translate(205,189);
    draw('M0 0V88',null,plum,13);
    draw('M0 0V88',null,gold,5);
    draw('M-9 85Q-10 126 -32 153L-16 148L-23 161Q-9 160 4 148L3 157Q24 135 9 85Z',flame,plum,8);
    draw('M-1 87Q0 117 -19 148Q5 126 4 90M8 91L12 126L4 133Z',gold);
    c.translate(0,88);circle(11,flame,plum,6);circle(6,milk);
    c.translate(0,-33);
    draw('M-19 0L0 -23L19 0L0 23Z',mint,plum,8);
    circle(8,milk,plum,4);
    c.restore();
    c.save(); c.translate(325,4); c.rotate(-.13); c.scale(1.75,1.75);scroll();c.restore();
    c.save(); c.translate(351,-67); c.scale(.35,.42);draw(sparkle,milk);c.restore();
    c.save(); c.translate(322,69); c.scale(.24,.33);draw(sparkle,gold);c.restore();
    c.save(); c.translate(31,-292); c.rotate(.52);
    draw('M0 0Q4 -52 55 -61Q32 -51 34 -25Q31 -3 0 0Z',mint,plum,7);
    draw('M2 -3Q21 -8 27 -36Q15 -27 2 -3Z',milk);
    c.restore();
    c.restore();
  }
  c.translate(0,-298);
  circle(38,gold,plum,8);circle(32,flame,milk,5);
  c.scale(.6,.53);draw(sparkle,milk);
  c.restore();

  // The last 128px row is a strip of small camera-facing decals.
  c.translate(64,960);
  const next=()=>c.translate(128,0);
  draw('M-19 58C20 33 -33 6 -19 -34C-12 -53 14 -58 21 -41C30 -18 -2 -12 -1 -30Q7 -19 13 -31C15 -45 -7 -44 -8 -25C-9 4 36 33 -19 58Z','#fffce1');
  draw('M15 38Q22 19 7 0Q34 19 15 38M-21 23Q-19 2 -27 -17Q-29 4 -21 23Z','#fff');
  next();
  draw('M-59 8Q-16 1 4 -17C43 -49 54 15 21 14C-4 13 10 -19 23 -5C14 -8 11 6 22 6C43 6 36 -31 12 -16Q-17 9 -59 8Z','#fffee7');
  draw('M-36 15Q-5 11 3 5C13 25 39 24 55 5Q43 39 1 14Q-9 20 -36 15Z','#fff');
  next();
  const fire=c.createRadialGradient(0,0,0,0,0,58);
  fire.addColorStop(0,'#ffffd7');fire.addColorStop(.18,'#ffde83');
  fire.addColorStop(.4,'#ff8a36ac');fire.addColorStop(1,'#ff693400');
  circle(58,fire);
  draw('M-9 11L-5 -1L7 -24L10 -4L-4 21Z',milk);
  next();
  c.save(); c.scale(1,.74);
  circle(36,null,plum,31);
  circle(36,null,'#6bec94',22);
  circle(30,null,'#efffb4',10);
  draw('M3 -42Q23 -39 34 -19L15 -30Z',milk);
  c.restore();
  next();
  draw('M-5 48L-15 49L-21 -3L-37 -40L-19 -48L-8 -14L1 -54L16 -50L5 -2L28 -36L41 -28L9 10L8 49Z','#64db83',plum,7);
  draw('M-17 2L-4 20L5 1L6 47L-13 47Z','#eeffb7');
  draw('M3 -44L10 -47L-2 -11Z',milk);
  next();draw(sparkle,milk);
  next();scroll();
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

// One transparent draw for all five upright gates and the drifting steam.
// Project the hoops into the actual crossing plane, never toward the camera.
function prints(scene) {
  const map=steamerSheet();
  const side={value:new THREE.Vector3()};
  const limit=176;
  const geometry=new THREE.InstancedBufferGeometry();
  const quad=new THREE.PlaneGeometry(1,1);
  geometry.setIndex(quad.index);
  geometry.setAttribute('position',quad.attributes.position);
  geometry.setAttribute('uv',quad.attributes.uv);
  function channel(name){
    const a=new THREE.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name,a);
    return a;
  }
  const loc=channel('loc'), art=channel('art');
  const material=new THREE.ShaderMaterial({
    uniforms:{sheet:{value:map},across:side},
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,
    vertexShader:`
      uniform vec3 across;
      attribute vec4 loc, art;
      varying vec2 st;
      varying float opacity;
      void main(){
        vec4 p=modelViewMatrix*vec4(loc.xyz,1.);
        bool hoop=art.x<0.;
        float fade=smoothstep(hoop ? 2. : 1.,hoop ? 5. : 3.,-p.z);
        vec2 offset=position.xy*vec2(loc.w,art.y);
        if(hoop) {
          p.xyz+=mat3(modelViewMatrix)*(across*offset.x+vec3(0.,offset.y,0.));
          st=vec2(uv.x,.125+uv.y*.875);
        } else {
          float a=cos(art.z),b=sin(art.z);
          p.xy+=mat2(a,b,-b,a)*offset;
          st=(.03+.94*uv+vec2(art.x,0.))/vec2(7.,8.);
        }
        opacity=art.w*fade;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D sheet;
      varying vec2 st;
      varying float opacity;
      void main(){
        gl_FragColor=texture2D(sheet,st);
        gl_FragColor.a*=opacity;
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='모락모락 · steam hoops';
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.renderOrder=3;
  scene.add(mesh);
  let count=0;
  return {
    side:side.value,
    add(cell,p,size,alpha,angle=0,height=size){
      if(alpha<=.012 || count>=limit)return;
      loc.setXYZW(count,p.x,p.y,p.z,size);
      art.setXYZW(count++,cell,height,angle,alpha);
    },
    show(){
      mesh.visible=count>0;
      geometry.instanceCount=count;
      if(count)loc.needsUpdate=art.needsUpdate=true;
      count=0;
    },
    dispose(){
      mesh.removeFromParent(); geometry.dispose();material.dispose();map?.dispose();
    }
  };
}

export function createSteamArt({scene,street}) {
  const stops=street.singers.filter(s=>s.id==='mandu'||s.id==='cake');
  const panel=prints(scene), add=panel.add;
  const p=new THREE.Vector3();
  let time=0, pulse=0, flight=null, path=null, passed=[], began=0, disposed=false;

  function simmer(origin,spicy,small){
    const t=small ? 0 : time;
    for(let i=0;i<(small ? 4 : 32);i++){
      const wisp=i<7;
      const seed=i*2.4;
      const k=(.125+i*.382+t*(wisp ? .29 : .47))%1;
      const a=seed+t*.53;
      const r=2.55+.42*Math.sin(seed+6*k);
      const wave=Math.sin(k*Math.PI);
      p.copy(origin);
      p.x+=Math.cos(a)*r;
      p.z+=Math.sin(a)*r;
      p.y+=.36+k*(wisp ? 4.24 : 6);
      if(wisp)add(VAPOR,p,.91+wave*.46,.6*wave,Math.cos(a+k*5)*.31,1.69+wave);
      else if(i%6===1) add(i%12===1 || spicy ? ONION : SPROUT,p,.45+.18*wave,.86*wave,seed+4*k);
      else add(EMBER,p,(spicy ? .5 : .33)+wave*.26,wave);
    }
  }

  function decorate(a,g,alpha,age) {
    const hit=g.result==='hit';
    for(let i=0;i<18;i++){
      const angle=i*TAU/18+time*.32;
      const glow=.5+.5*Math.cos(time*2.72-i*2.4);
      const r=g.radius*(1.14+glow*.16+age*1.4);
      p.copy(g.point).addScaledVector(a.side,r*Math.cos(angle));
      p.y+=r*Math.sin(angle);
      if(hit && i%2) add(i%3 ? ONION : SPROUT,p,.73,alpha,i+age*9);
      else if(i%3===0) add(STAR,p,.32+glow*.44+pulse*.13,alpha*.96,0);
      else add(EMBER,p,.64+glow*.85,alpha*.89);
    }
  }

  function airborne(a,small){
    const gates=a.gates;
    if(flight!==a){
      flight=a;
      began=time;
      passed=gates.map(()=>null);
      path=new THREE.CatmullRomCurve3([a.origin,...gates.map(g=>g.point),a.dest]);
    }
    panel.side.copy(a.side);
    const next=gates.findIndex(g=>!g.result);
    for(let i=gates.length-1;i>=0;i--){
      const g=gates[i];
      const primary=i===next;
      if(g.result)passed[i]??=time;
      const age=g.result ? time-passed[i] : 0;
      const alpha=g.result ? (small ? 0 : 1-smoothstep(age,0,g.result==='hit' ? .36 : .24))
        : primary ? 1 : .68/(i-next);
      if(alpha<.02)continue;
      add(HALO,g.point,g.radius*(896/264)*(1+age*.61),alpha);
      if(!small && (primary || g.result==='hit'))decorate(a,g,alpha,age);
    }
    if(small)return;
    const launch=(time-began)/.68;
    if(launch<1)for(let i=0;i<9;i++){
      const angle=i*TAU/9, r=1.55+2.8*launch;
      p.copy(a.origin).addScaledVector(a.side,Math.cos(angle)*r)
        .addScaledVector(a.dir,Math.sin(angle)*r);
      p.y+=.44+launch*(2.6+i*.31);
      add(CLOUD,p,(i%2 ? -1 : 1)*(1+launch*2),1-launch,.15*Math.sin(angle),1+launch*2);
    }
    // Wind curls straddle a smooth line through the actual gate centres.
    // Keep the seam of the stream empty for the courier and umbrella.
    for(let i=0;i<88;i++){
      const t=(i*.618034+time*.026)%1;
      path.getPoint(t,p);
      const ahead=(p.x-a.origin.x)*a.dir.x+(p.z-a.origin.z)*a.dir.z-a.progress;
      if(ahead< -4 || ahead>93)continue;
      const alpha=smoothstep(ahead,-4,7)*(1-smoothstep(ahead,42,93));
      const sign=i%2 ? -1 : 1;
      const bend=Math.sin(t*26+i*13);
      p.addScaledVector(a.side,sign*(5.8+bend*1.5));
      p.y+=Math.cos(t*27+i)*3.2;
      if(i%5===0)add(WIND,p,sign*3.6,alpha*.68,-sign*(.24+bend*.44),2.25);
      else if(i%9===0)add(i%2 ? ONION : SPROUT,p,.73,alpha*.93,i+time*1.46);
      else add(EMBER,p,.48+.15*bend,alpha);
    }
  }

  function update(dt,{beat=0,reduced=false,active=null,near=null}={}) {
    if(disposed)return;
    time+=dt;
    pulse=damp(pulse,beat,9,dt);
    if(active)airborne(active,reduced);
    else {
      flight=path=null;
      const stop=near && stops.find(s=>s.id===near);
      if(stop)simmer(stop.point,near==='cake',reduced);
    }
    panel.show();
  }
  return {update,dispose(){if(!disposed)panel.dispose();disposed=true;}};
}
