import * as THREE from 'three';
import {mulberry32} from '../core/rng.js';

// Four little ink portraits. The first pose watches the street, then the
// arm, paw or leaf bends across the other three exposures of the wave.
function cutouts() {
  const paper=globalThis.document?.createElement?.('canvas');
  if(!paper?.getContext)return null;
  paper.width=paper.height=768;
  const c=paper.getContext('2d');
  c.scale(1.5,1.5);
  const ink='#321d36', rim='#ffdc8e', cream='#fff1b1', red='#ff7357', jade='#8de9bb';
  c.lineCap=c.lineJoin='round';
  function print(p,fill=ink,line=rim,w=3) {
    if(typeof p==='string')p=new Path2D(p);
    if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke(p);}
    if(fill){c.fillStyle=fill;c.fill(p);}
  }
  function dot(x,y,r,color=ink,line=null) {
    const p=new Path2D(); p.arc(x,y,r,0,Math.PI*2);print(p,color,line);
  }
  function stroke(path,color,width){print(path,null,color,width);}
  for(let role=0;role<4;role++)for(let pose=0;pose<4;pose++) {
    const wave=pose>0;
    c.save();
    c.translate(pose*128,role*128);
    c.beginPath();c.rect(4,4,120,120);c.clip();
    // A plum shadow and the warm line of a kitchen lamp around its edge.
    print('M19 128Q21 85 46 81Q82 76 89 128');
    if(wave){
      c.save();c.translate(96,94);c.rotate((pose-2)*.205);
      print('M-31 3Q-8 0 -7 -16C-14 -20 -17 -30 -10 -30L-6 -26L-7 -36Q-6 -43 -1 -40L1 -35Q4 -47 8 -40L9 -35Q15 -41 15 -33L13 -22L8 -14Q9 18 -25 23Z');
      stroke('M-7 -10L8 -7',role===1 ? jade : red,6);
      if(role===0){
        dot(3,-24,4,red);
        for(const x of [-3,3,9])dot(x,-31,2,red);
      }
      c.restore();
    }
    if(role===0) { // A market cat in a bell collar.
      print('M21 76Q13 68 20 54L18 24L40 41Q53 36 65 40L84 21L83 55Q98 83 62 91Q31 94 21 76Z');
      print('M24 35L34 44L26 49ZM78 34L70 44L77 48Z',red,null);
      stroke('M19 68L7 64M19 72L9 78M82 67L94 63M82 72L95 76',ink,3);
      stroke('M32 92Q49 98 70 92',red,7);dot(52,98,6,cream);
      stroke('M44 73Q48 78 52 72Q55 78 61 73',cream,3.4);
      dot(52,68,3,red);
    } else if(role===1) { // Perm, giant spectacles and a jade housecoat.
      for(let k=0;k<8;k++)dot(52+26*Math.cos(k*.78),47+19*Math.sin(k*.78),14);
      dot(52,57,33);
      stroke('M34 93L57 110L73 92',jade,5);
      for(const x of [36,68])dot(x,60,13,ink,rim);
      stroke('M49 59L55 59',cream,4);
      stroke('M47 79Q53 84 60 78',red,4);
    } else if(role===2) { // A radish who has taken root upstairs.
      c.save();c.translate(51,43);c.rotate((pose-1)*.12);
      print('M1 3C-9 -19 -2 -40 6 -35Q13 -34 8 -9C17 -33 38 -35 32 -19Q27 -5 1 3C-26 2 -43 -23 -27 -25Q-12 -25 1 3Z',jade,ink,6);
      c.restore();
      print('M22 63Q18 42 45 40Q78 32 83 59L73 89Q66 101 49 106L52 94Q23 92 22 63Z');
      stroke('M28 73L35 75M70 74L78 71',red,4);
      stroke('M47 78Q53 83 58 77',cream,3);
    } else { // A port regular with a watch cap and serious moustache.
      dot(52,60,34);
      print('M21 43Q20 16 46 13Q77 8 82 42Z',ink,red,4);
      print('M15 39Q54 32 88 38L88 50Q50 45 16 52Z',red,ink,5);
      stroke('M32 26L29 34M44 21L42 33M58 20L58 32M70 23L71 33',red,3);
      print('M51 73Q41 67 34 76L25 77Q32 90 52 82Q75 88 79 75Q71 82 62 71Q59 69 51 73Z',rim,null);
      stroke('M47 100L51 108L60 100',red,5);
    }
    for(const x of [36,68]) {
      if(wave)stroke('M'+(x-6)+' 62q6 -10 12 0',cream,4.5);
      else dot(x,60,4.8,cream);
    }
    if(pose===2) {
      print('M101 10Q103 24 113 25Q102 26 101 40Q99 26 89 25Q99 24 101 10Z',cream,ink,3);
    }
    c.restore();
  }
  const tex=new THREE.CanvasTexture(paper);
  tex.name='창가에서 · ink portraits';
  tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function sills(world) {
  const mesh=world.group.getObjectByName('mokpo-art/glass');
  const glow=mesh?.geometry.getAttribute('midnightWindows');
  if(!glow)return [];
  const pos=mesh.geometry.getAttribute('position');
  const rng=mulberry32(0xd005e);
  const sites=[], eye=new THREE.Vector3(), ray=new THREE.Vector3();
  // The base pane, its upper tint and the shopfront are separate quads.
  // Read only the apron of each lit window, never the transom or tint.
  for(let i=0;i<pos.count;i+=6) {
    if(glow.getX(i)+glow.getY(i)+glow.getZ(i)<.14)continue;
    const h=pos.getY(i+2)-pos.getY(i), shop=Math.abs(h-2.2)<.01;
    if(!shop && Math.abs(h-1.18)>.01)continue;
    const left=new THREE.Vector3().fromBufferAttribute(pos,i);
    const right=new THREE.Vector3().fromBufferAttribute(pos,i+1).sub(left);
    const width=right.length();right.normalize();
    const center=left.addScaledVector(right,width*.5);
    const near=world.index.nearest(center.x,center.z);
    if(near.distance>52)continue;
    const outward=new THREE.Vector3(-right.z,0,right.x);
    eye.set(near.x,near.y+2,near.z);
    ray.subVectors(center,eye).y+=h*.5;
    const range=ray.length();ray.normalize();
    if(ray.dot(outward)>-.2 || world.raycast(eye,ray,range-.12))continue;
    if(!shop && (rng()>.67 || sites.some(s=>s.point.distanceToSquared(center)<9)))continue;
    // The art batch uses opaque glazing with a second tint 5mm forward.
    // Place the ink just above both opaque panes, below the timber and bars.
    center.addScaledVector(outward,.011).addScaledVector(right,width*(shop ? 1/6 : .25)*(rng()<.5 ? -1 : 1));
    center.y+=shop ? .48 : .01;
    sites.push({point:center,right,width:shop ? 1.3 : .795,height:shop ? 1.56 : 1.11,
      role:shop ? (rng()<.5 ? 1 : 3) : Math.floor(rng()*4),seed:rng()});
  }
  // The two delivery shops have transparent glass and actual furnished
  // pockets. Use the third-floor room above the pocha lanterns and the
  // second-floor balcony at the narrower hotteok shop.
  for(const lot of world.placements) {
    const pocha=lot.id==='patchwork-pocha';
    if(!pocha && lot.id!=='moon-hotteok')continue;
    if(!world.group.getObjectByName(lot.key+'/Glass_glass'))continue;
    const right=new THREE.Vector3(Math.cos(lot.angle),0,-Math.sin(lot.angle));
    const outward=new THREE.Vector3(-right.z,0,right.x);
    const point=new THREE.Vector3(lot.x,lot.y+(pocha ? 7.42 : 4.32),lot.z)
      .addScaledVector(right,pocha ? 2.58 : -.57).addScaledVector(outward,4.72);
    sites.push({point,right,width:pocha ? .94 : 1.13,height:pocha ? 1.36 : 1.65,role:pocha ? 0 : 1,seed:pocha ? .6 : .15});
  }
  return sites;
}

export function createWindows({scene,world,player}) {
  const rooms=sills(world);
  if(!rooms.length)return {update(){},ring(){},dispose(){}};
  const sheet=cutouts();
  const geom=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  const attr=(name,fn)=>geom.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(rooms.flatMap(fn)),4));
  attr('sill',r=>[r.point.x,r.point.y,r.point.z,r.role]);
  attr('frame',r=>[r.right.x,r.right.z,r.width,r.height]);
  geom.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(rooms.map(r=>r.seed)),1));
  geom.instanceCount=rooms.length;
  const u={
    sheet:{value:sheet},time:{value:0},pulse:{value:0},motion:{value:1},
    courier:{value:new THREE.Vector3()},bell:{value:new THREE.Vector3()},since:{value:10},
  };
  const mat=new THREE.ShaderMaterial({
    uniforms:u,toneMapped:false,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 sill,frame;
      attribute float seed;
      uniform float time,pulse,motion,since;
      uniform vec3 courier,bell;
      varying vec2 cell;
      varying float alpha,reflection;
      void main(){
        vec3 base=sill.xyz;
        vec3 eye=cameraPosition-base;
        float range=length(eye);
        if(range>69.){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 right=vec3(frame.x,0.,frame.y);
        float pass=1.-smoothstep(10.,29.+seed*9.,distance(courier,base));
        float heard=distance(bell,base);
        float lag=since-.25*seed-heard*.008;
        float cheer=smoothstep(0.,.25,lag)*(1.-smoothstep(1.68,2.8,lag))*
          (1.-smoothstep(26.,57.,heard));
        float approach=max(pass,cheer);
        float tempo=time*(1.9+.4*seed)+seed*39.;
        float sway=motion*sin(tempo)*(.03+.04*cheer);
        float size=.54+.34*approach+.105*cheer;
        float bob=motion*(.016*sin(tempo*2.)+.04*pulse)*approach;
        float x=position.x*size+sway*uv.y;
        float y=(uv.y-.011)*(size+bob);
        vec3 point=base+right*(frame.z*x);
        point.y+=frame.w*y;
        float pose=0.;
        if(cheer>.3 || pass>.64 && sin(tempo*.89)>.16){
          pose=motion>0. ? 2.+floor(.5+sin(tempo*5.)) : 2.;
        }
        vec2 uvCell=vec2(seed>=.5 ? uv.x : 1.-uv.x,uv.y);
        cell=(vec2(pose,3.-sill.w)+.033+uvCell*.934)*.25;
        alpha=(.42+.4*approach+.096*cheer)*(1.-smoothstep(35.,69.,range));
        reflection=x-.46*y+.45*dot(right,eye)/max(.01,range);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      uniform sampler2D sheet;
      varying vec2 cell;
      varying float alpha,reflection;
      void main(){
        vec4 art=texture2D(sheet,cell);
        float gleam=1.-smoothstep(.048,.065,abs(reflection+.26));
        gleam+=1.-smoothstep(.006,.018,abs(reflection+.14));
        gl_FragColor=vec4(art.rgb,art.a*alpha*(1.-gleam*.118));
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geom,mat);
  mesh.name='창가에서 · window neighbors';
  mesh.frustumCulled=false;
  mesh.renderOrder=-1;
  scene.add(mesh);
  function update(dt,{beat=0,reduced=false}={}){
    u.motion.value=reduced ? 0 : 1;
    u.time.value+=dt*u.motion.value;
    u.pulse.value=THREE.MathUtils.damp(u.pulse.value,beat,11,dt);
    u.since.value=Math.min(10,u.since.value+dt);
    u.courier.value.copy(player.activePosition);
  }
  update(0);
  function ring(){
    u.bell.value.copy(player.activePosition);
    u.since.value=0;
  }
  let disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    mesh.removeFromParent();geom.dispose();mat.dispose();sheet?.dispose();
  }
  return {update,ring,dispose};
}
