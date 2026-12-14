// Brush-painted silhouettes, not additional houses or collision. The renderer
// uses a single cutout atlas for the whole hillside, with wind at the tips.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import { districtFrame } from '../world/rural-valley.js';
import { clearOfTidalTrail } from './shore-verge.js';

const TAU = 2*Math.PI;

// Sample the very triangles the player sees. The raw elevation grid and the
// analytic ground function both miss some of the authored apron transitions.
function terrainGrid(world) {
  const terrain=world.group.children.find(o=>o.name.startsWith('Copernicus crop'));
  const a=terrain.geometry.attributes.position;
  const x0=a.getX(0), z0=a.getZ(0);
  let width=1;
  while(width<a.count && a.getZ(width)===z0) width++;
  const rows=a.count/width;
  const sizeX=(a.getX(width-1)-x0)/(width-1), sizeZ=(a.getZ(a.count-1)-z0)/(rows-1);
  function at(x,z) {
    const gx=(x-x0)/sizeX, gz=(z-z0)/sizeZ;
    if(gx<0 || gz<0 || gx>=width-1 || gz>=rows-1) return -Infinity;
    const i=Math.floor(gx),j=Math.floor(gz), u=gx-i,v=gz-j,k=j*width+i;
    if(u+v<1) return a.getY(k)*(1-u-v)+a.getY(k+1)*u+a.getY(k+width)*v;
    return a.getY(k+width+1)*(u+v-1)+a.getY(k+1)*(1-v)+a.getY(k+width)*(1-u);
  }
  return {at,x0,z0,x1:a.getX(width-1),z1:a.getZ(a.count-1)};
}

export function brushLayout(world,circuit) {
  const grid=terrainGrid(world), rng=mulberry32(0x5a6e77), strokes=[];
  function hill(x,z) {
    const y=grid.at(x,z);
    if(y<.6) return null;
    const hit=world.findGround(x,z);
    return hit && Math.abs(hit.point.y-y)<.12 ? y : null;
  }
  function plant(x,z,kind,width,height) {
    const tree=kind<3, radius=width*.51;
    const distance=world.index.nearest(x,z).distance;
    if(distance < Math.max(6.2+radius,tree ? 14 : 0)) return;
    for(const d of world.districts) {
      const {along,offset}=districtFrame(d,x,z);
      if(Math.abs(along)<d.halfLength+radius+1.5 && offset>0 && offset<d.depth+radius+1.5) return;
    }
    const y=hill(x,z);
    if(y==null || (tree && y<4)) return;
    if(tree) {
      // Keep trunks out of rooflines and windows at the edge of the village.
      const room=radius*.72;
      for(const [dx,dz] of [[-room,0],[room,0],[0,room],[0,-room]]) {
        if(hill(x+dx,z+dz)==null) return;
      }
    }
    strokes.push({x,y,z,kind,width,height,shade:rng(),flip:rng()<.5});
  }
  function grove(x,z,n,tint) {
    for(let j=0;j<n;j++) {
      const a=rng()*TAU,r=rng()*12;
      const size=5.7+rng()*7.9;
      const kind=rng()<.39 ? Math.floor(rng()*2) : tint;
      plant(x+Math.cos(a)*r,z+Math.sin(a)*r,kind,size*(.8+rng()*.39),size*(.91+rng()*.27));
    }
  }
  for(let i=0;i<circuit.spans;i++) for(const side of [-1,1]) {
    const tint=rng()<.15 ? 2 : Math.floor(rng()*2);
    const p=circuit.sample(i+rng(),side*(17+24*rng()));
    if(rng()<.89) grove(p.x,p.z,5,tint);
    // Narrow strips of cream seed heads, camellias and blue-green thickets.
    for(let cluster=0;cluster<3;cluster++) {
      if(rng()<.16) continue;
      const center=circuit.sample(i+(cluster+rng())/3,side*(8.9+rng()*4.6));
      const silver=rng()<.37 || center.y<5;
      for(let j=0;j<6;j++) {
        const x=center.x+(rng()-.5)*8,z=center.z+(rng()-.5)*8;
        const size=1.45+rng()*2.83;
        const kind=(silver && rng()<.75) ? 4 : rng()<.54 ? 3 : 5;
        plant(x,z,kind,size,size*(kind===4 ? .49 : .34+rng()*.35));
      }
    }
  }
  // The trail of pines breaks along natural contours, opening up views of
  // the bay from the low road. Leave large clear areas between groups.
  for(let z=grid.z0+9;z<grid.z1;z+=18) for(let x=grid.x0+9;x<grid.x1;x+=18) {
    const y=grid.at(x,z);
    if(y<6 || rng()>(y>32 ? .82 : .25)) continue;
    const ridge=.5+.25*Math.sin(.08*x+.11*y)+.25*Math.cos(.05*z-.21*y);
    if(ridge<.26) continue;
    grove(x,z,2+Math.floor(ridge*4),rng()<.125 ? 2 : Math.floor(rng()*2));
  }
  const borders=strokes.filter(s=>s.kind>=3 && rng()<.62);
  for(const {x,z,width,kind} of borders) {
    const a=rng()*TAU, size=.25+.19*rng();
    plant(x+width*.46*Math.cos(a),z+width*.46*Math.sin(a),kind===4 ? 4 : 3,width*size,width*size*.43);
  }
  // Keep both shore turns and the view up the sauna drive clear, only
  // after seeding so the rest of the landscape remains identical.
  return strokes.filter(s=>clearOfTidalTrail(s) &&
    !(s.x>-259 && s.x<-209 && Math.abs(s.z-400)<6.5+s.width*.54));
}

function hillsideBrushes() {
  const canvas=document.createElement('canvas');
  canvas.width=1536; canvas.height=1024;
  const c=canvas.getContext('2d'), rng=mulberry32(0x911022);
  function mark(x,y,rx,ry,color,angle=0) {
    c.beginPath(); c.ellipse(x,y,rx,ry,angle,0,TAU); c.fillStyle=color; c.fill();
  }
  function stroke(x,y,cx,cy,ex,ey,width,color) {
    c.strokeStyle=color; c.lineWidth=width;
    c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(cx,cy,ex,ey); c.stroke();
  }
  // Short, layered brush marks leave ragged edges and little gaps of sky.
  function cloud(x,y,width,depth,colors) {
    for(let i=0;i<47;i++) {
      const a=rng()*TAU,r=Math.sqrt(rng());
      const u=r*Math.cos(a), v=r*Math.sin(a);
      const index=v>.34 ? 0 : v>-.37 ? 1 : rng()<.7 ? 2 : 3;
      const px=x+u*width,py=y+v*depth;
      mark(px,py,width*(.11+.26*rng()),depth*(.23+.35*rng()),colors[index],(rng()-.5)*.44);
      for(let j=0;j<5;j++) mark(px+(rng()-.5)*width*.44,py+(rng()-.5)*depth*.89,
        2+rng()*8,1+rng()*3,colors[Math.min(3,index+1)],(rng()-.5)*1.6);
    }
  }
  const needles=[
    ['#161934','#1c3448','#285454','#638174'],
    ['#181632','#212748','#343557','#5a5b75'],
    ['#471f40','#7d334f','#bc5059','#f8996e'],
  ];
  function pine(style) {
    const bark=style===2 ? '#382039' : '#201a36';
    const bend=style===1 ? -1 : 1;
    const center=y=>253+bend*(36*Math.sin(y*.016-1.9)-.11*(492-y));
    let last=255;
    for(let y=508;y>73;y-=14) {
      const x=center(y);
      stroke(last,y+14,last,y,x,y,10+y*.055,bark);
      stroke(last-y*.019,y+14,x-y*.019,y+4,x-y*.019,y,2,'#805465');
      last=x;
    }
    for(let j=0;j<12;j++){
      const t=j/12, side=j%2 ? -1 : 1;
      const base=style===1 ? 418 : 358;
      const y=base-(base-98)*t+(rng()-.5)*40, x=center(y);
      const pole=side*(.92-.49*t)*(123+51*rng());
      const end=THREE.MathUtils.clamp(x+pole,87,420);
      const crownY=y-(22+34*rng());
      stroke(x,y+16,(x+end)*.5,y+10,end,crownY,11-6*t,bark);
      stroke(x,y+21,end*.65+x*.35,y,end+side*31,crownY+2,4,bark);
      cloud(end,crownY,52+rng()*21,style===2 ? 44 : 15+rng()*11,needles[style]);
      if(style===2 || j%3===0) cloud((x+end)*.5,crownY-12,62,32,needles[style]);
    }
    cloud(center(78),60,82,29,needles[style]);
    cloud(252,456,78,46,needles[0]);
  }
  function camellia(bloom) {
    const colors=bloom ? ['#13172d','#20324b','#2d535b','#51816f'] : ['#191c36','#2a2947','#55516a','#92706a'];
    for(let i=0;i<46;i++) {
      const a=i*2.4, r=rng();
      const u=Math.cos(a)*r;
      const x=254+143*u, y=390-220*Math.abs(Math.sin(a))*r+80*u;
      cloud(x,y,62,74,colors);
      if(bloom && rng()<.61) for(let j=0;j<3;j++){
        const px=x+(rng()-.5)*66, py=y-30+(rng()-.5)*67;
        mark(px,py,8,9,'#a93650');
        mark(px+1,py-2,5,6,'#f4766e');
        mark(px+1,py-1,2.5,3,'#ffd291');
      }
    }
  }
  function reeds() {
    for(let i=0;i<136;i++){
      const x=180+rng()*132, px=44+rng()*425;
      const y=66+rng()*297+Math.abs(px-253)*.32;
      stroke(x,512,px*.32+x*.68,y+22,px,y,3+rng()*5,i%2?'#494257':'#49565a');
      if(i%4) continue;
      const a=(px-x)*.0038+.27, dx=55*Math.sin(a),dy=-55*Math.cos(a);
      stroke(px,y,px+dx*.21,y+dy*.56,px+dx,y+dy,5,'#ae8374');
      for(let k=0;k<24;k++) {
        const t=rng();
        mark(px+t*dx+(rng()-.5)*12,y+t*dy,1.8,5+rng()*7,
          k%3 ? '#ddb4a3' : '#ffdfae',a+(rng()-.5)*1.33);
      }
    }
  }
  for(let i=0;i<6;i++) {
    c.save(); c.translate(i%3*512,Math.floor(i/3)*512);
    c.beginPath(); c.rect(5,5,502,507); c.clip(); c.lineCap='round';
    if(i<3) pine(i);
    else if(i===4) reeds();
    else camellia(i===3);
    c.restore();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.name='유달산 · hand-painted hillside brushes';
  return texture;
}

// The same roots paint dusk-coloured turf and soft contact shadows onto the
// terrain, including slopes where an extra horizontal decal would hover.
function paintGround(grid,strokes) {
  const rng=mulberry32(0x61a325);
  const paper=document.createElement('canvas'), daub=document.createElement('canvas');
  paper.width=paper.height=1536; daub.width=daub.height=80;
  const c=paper.getContext('2d'), brush=daub.getContext('2d');
  const scale=paper.width/(grid.x1-grid.x0);
  c.fillStyle='#273557'; c.fillRect(0,0,1536,1536);
  c.scale(scale,scale);
  c.translate(-grid.x0,-grid.z0);
  function color(pigment) {
    const g=brush.createRadialGradient(40,40,3,40,40,40);
    g.addColorStop(0,pigment); g.addColorStop(.46,pigment+'91');g.addColorStop(1,pigment+'00');
    brush.clearRect(0,0,80,80);
    brush.fillStyle=g;
    brush.fillRect(0,0,80,80);
  }
  for(const pigment of ['#365b5b','#3d4359','#273454','#305150','#172f46']) {
    color(pigment);
    for(let i=0;i<520;i++) {
      const x=THREE.MathUtils.lerp(grid.x0,grid.x1,rng());
      const z=THREE.MathUtils.lerp(grid.z0,grid.z1,rng());
      const width=9+58*rng();
      c.drawImage(daub,x,z,width,width*(.22+.48*rng()));
    }
  }
  color('#08102d');
  for(const s of strokes) {
    const size=s.width;
    c.globalAlpha=.85;
    if(s.kind<3) c.drawImage(daub,s.x-.58*size,s.z-size,size*1.47,size*1.51);
    c.drawImage(daub,s.x-size*.59,s.z-size*.53,size*1.18,size*1.06);
    c.globalAlpha=.16;
    c.fillStyle=s.kind===2 ? '#ad5c69' : s.kind===4 ? '#7b6d70' : '#51857c';
    for(let i=0;i<8;i++) {
      const a=rng()*TAU, r=(.31+rng()*.44)*size;
      c.fillRect(s.x+Math.cos(a)*r,s.z+Math.sin(a)*r,.25+.83*rng(),.21+.39*rng());
    }
  }
  const texture=new THREE.CanvasTexture(paper);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  texture.flipY=false;
  texture.name='야산 · dusk turf';
  return texture;
}

export function addHills(group,world,circuit,uniforms) {
  const strokes=brushLayout(world,circuit);
  const roots=[],styles=[];
  for(const {x,y,z,kind,width,height,shade,flip} of strokes){
    roots.push(x,y-height*(kind<3 ? .068 : .137),z);
    styles.push(flip ? -width : width,height,kind,shade);
  }
  const g=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  g.setAttribute('root',new THREE.InstancedBufferAttribute(new Float32Array(roots),3));
  g.setAttribute('brush',new THREE.InstancedBufferAttribute(new Float32Array(styles),4));
  g.instanceCount=strokes.length;
  const atlas=globalThis.document?.createElement('canvas').getContext ? hillsideBrushes() : null;
  const grid=terrainGrid(world);
  const turf=atlas ? paintGround(grid,strokes) : null;
  uniforms.turf={value:turf};
  uniforms.turfBounds={value:new THREE.Vector4(grid.x0,grid.z0,grid.x1-grid.x0,grid.z1-grid.z0)};
  const m=new THREE.ShaderMaterial({
    uniforms:{...uniforms,atlas:{value:atlas}},toneMapped:false,
    vertexShader: /* glsl */ `
      uniform float clockTime, motion;
      attribute vec3 root;
      attribute vec4 brush;
      varying vec2 coord;
      varying float tint, range;
      void main() {
        vec3 right=normalize(vec3(viewMatrix[0].x,0.,viewMatrix[2].x));
        float wind=sin(root.x*.4-root.z*.12+clockTime*1.78)*motion;
        float tip=wind*uv.y*uv.y*(brush.z<3. ? .007 : .039);
        vec3 p=root+vec3(0.,uv.y*brush.y,0.)+right*((position.x+tip)*brush.x);
        vec4 eye=viewMatrix*vec4(p,1.);
        coord=(vec2(mod(brush.z,3.),1.-floor(brush.z/3.))+mix(vec2(.011),vec2(.989),uv))/vec2(3.,2.);
        tint=brush.w;
        range=length(eye.xyz);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D atlas;
      varying vec2 coord;
      varying float tint, range;
      void main() {
        vec4 paint=texture2D(atlas,coord);
        if(paint.a<.38 || range<2.5) discard;
        vec3 color=paint.rgb*mix(vec3(.54,.64,.89),vec3(1.21,1.06,.91),tint);
        float fog=1.-exp(-.0000372*range*range);
        color=mix(color,vec3(.168,.084,.227),fog);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const hills=new THREE.Mesh(g,m);
  hills.name='유달산 · hillside brushwork';
  hills.frustumCulled=false;
  group.add(hills);
  return ()=>{atlas?.dispose();turf?.dispose();};
}
