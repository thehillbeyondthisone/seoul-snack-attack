// Distant painted port, beyond the playable crop. The cranes and light bridge
// are fictional night scenery. Nothing in this horizon is a navigable route.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';

function paintPort() {
  const canvas=document.createElement('canvas');
  canvas.width=4096;
  canvas.height=192;
  const c=canvas.getContext('2d'), rng=mulberry32(0x95283);
  c.translate(0,186);
  c.scale(1,-1);
  const palette=['#ffdaac','#fff4bd','#fcaa78','#92e3ed'];
  function line(x,y,x1,y1,width,color) {
    c.lineWidth=width; c.strokeStyle=color;
    c.beginPath(); c.moveTo(x,y); c.lineTo(x1,y1); c.stroke();
  }
  function light(x,y,s,color) {
    c.fillStyle=color;
    c.globalAlpha=.13;
    c.fillRect(x-s*1.6,y-s*1.6,s*3.2,s*3.2);
    c.globalAlpha=1;
    c.fillRect(x-s/2,y-s/2,s,s);
  }
  for(let i=0;i<3;i++){
    c.beginPath(); c.moveTo(0,-6);
    for(let x=0;x<=4096;x+=3) {
      const a=2*Math.PI*x/4096+i*.42;
      const hill=15*Math.sin(a*8)+6*Math.sin(a*21)+3*Math.sin(a*47);
      c.lineTo(x,Math.max(5,40-12*i+hill*.82+rng()*1.16));
    }
    c.lineTo(4096,-6); c.closePath();
    c.fillStyle=['#a66585','#86597d','#664d75'][i]; c.fill();
  }
  // Individual neighbourhoods, separated by long stretches of dark coast.
  for(const [center,length,height] of [[150,108,27],[920,210,38],[1670,135,40],
    [1910,70,27],[2160,90,18],[2475,114,35],[3140,221,44],[3518,92,26],[4060,53,32]]) {
    let x=center-length;
    while(x<center+length){
      const w=5+Math.floor(rng()*15);
      const h=Math.round(7+rng()*height*(1.2-Math.abs(x-center)/length*.54));
      c.fillStyle=rng()<.5 ? '#483c63' : '#574167';
      c.fillRect(x,-3,w,h);
      c.fillRect(x+3,h-3,w*.36,4+rng()*4);
      if(rng()<.38) {
        line(x+w*.5,h,x+w*.5,h+7,1,'#4d3865');
        light(x+w*.5,h+7,1.52,'#ff997d');
      }
      const tone=palette[Math.floor(rng()*palette.length)];
      for(let j=2;j<h-2;j+=4) for(let k=2;k<w-1;k+=3) {
        if(rng()<.43) light(x+k,j,1.32,tone);
      }
      x+=w+Math.floor(rng()*5);
    }
  }
  function crane(x,height,direction) {
    const ink='#46365b', y=height*.73;
    line(x-7,0,x,y,3,ink); line(x+8,0,x,y,3,ink);
    line(x,y,x,height,3,ink);
    c.fillStyle=ink; c.fillRect(x-4,y-5,8,7);
    const tip=x+direction*height*.89;
    line(x-direction*11,y,tip,y+2,2.1,ink);
    line(x-direction*11,y,x,height,1,ink); line(x,height,tip,y+2,.9,ink);
    line(tip,y+2,tip,y-15,.85,ink);
    light(x,height,1.75,'#ff746d');
    light(tip,y+2,1.63,'#fff8c1');
  }
  for(const [x,h,d] of [[1716,53,-1],[1784,47,-1],[1908,44,1],[2458,39,-1],
    [3069,56,-1],[3120,41,-1],[3383,60,1],[3454,46,-1]]) crane(x,h,d);
  function bridge(mid) {
    const ink='#473554', deck=18, height=85, span=108, d=269;
    for(const sign of [-1,1]){
      const t=mid+sign*span;
      for (const s of [-1,1]) {
        line(t+s*7,0,t+s*2,height,3,ink);
        line(t+s*7,0,t+s*2,height,1.25,'#ff846e');
        light(t+s*2,height,2.1,'#fff5b3');
      }
      for(const y of [22,44,62]) line(t-4.5,y,t+4.5,y,2.3,ink);
      for(let j=-12;j<=12;j++){
        if(!j) continue;
        const end=t+sign*Math.sign(j)*(j<0?span:d-span)*Math.abs(j)/12;
        line(t,height-3,end,deck,.86,j%2===0 ? '#ffda91' : '#fd967a');
      }
      for (let k=0;k<4;k++) line(mid+sign*(d-26*k),-2,mid+sign*(d-26*k),deck,3,ink);
    }
    line(mid-d,deck,mid+d,deck,4,ink);
    line(mid-d,deck+1,mid+d,deck+1,1.4,'#ffa96e');
    for(let i=-d;i<=d;i+=8) light(mid+i,deck+3,1.7,i%3 ? '#fff2ab' : '#81e7ed');
  }
  bridge(2797);
  for(let i=0;i<580;i++){
    const x=rng()*4096;
    if(Math.abs(x-2797)>192) light(x,1+rng()*3,1.1+rng(),palette[i%4]);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.name='항구 · painted horizon';
  texture.wrapS=THREE.RepeatWrapping;
  return texture;
}

// Trace the intersection of the water plane and the visible terrain triangles.
// A narrow, one-channel distance field lets the foam follow even the steep
// inlets without additional geometry or per-frame collision work.
function traceTide(world,level){
  const terrain=world.group.children.find(o=>o.name.startsWith('Copernicus crop'))?.geometry;
  const p=terrain?.attributes.position, index=terrain?.index?.array??[];
  const segments=[];
  const cross=(a,b)=>{
    const u=(level-p.getY(a))/(p.getY(b)-p.getY(a));
    return [p.getX(a)+(p.getX(b)-p.getX(a))*u,p.getZ(a)+(p.getZ(b)-p.getZ(a))*u];
  };
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    const x=p.getY(a)>level,y=p.getY(b)>level,z=p.getY(c)>level;
    if(x===y && y===z)continue;
    if(x===y)segments.push([...cross(c,a),...cross(c,b)]);
    else if(y===z)segments.push([...cross(a,b),...cross(a,c)]);
    else segments.push([...cross(b,a),...cross(b,c)]);
  }
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(const [a,b,c,d] of segments){
    x0=Math.min(x0,a,c);x1=Math.max(x1,a,c);
    z0=Math.min(z0,b,d);z1=Math.max(z1,b,d);
  }
  if(!segments.length){x0=z0=0;x1=z1=1;}
  const scale=Math.min(3,2048/(Math.max(x1-x0,z1-z0)+12));
  const w=Math.ceil((x1-x0+12)*scale),h=Math.ceil((z1-z0+12)*scale);
  x0-=6;z0-=6;
  const pixels=new Uint8Array(w*h).fill(255);
  for(const [a,b,c,d] of segments){
    const dx=c-a,dz=d-b,inv=1/Math.max(.00001,dx*dx+dz*dz);
    const xEnd=(Math.max(a,c)+5-x0)*scale,zEnd=(Math.max(b,d)+5-z0)*scale;
    for(let j=Math.floor((Math.min(b,d)-5-z0)*scale);j<zEnd;j++){
      for(let i=Math.floor((Math.min(a,c)-5-x0)*scale);i<xEnd;i++){
        const x=x0+(i+.5)/scale-a,z=z0+(j+.5)/scale-b;
        const f=Math.min(1,Math.max(0,(x*dx+z*dz)*inv));
        const gap=Math.sqrt((x-f*dx)**2+(z-f*dz)**2);
        pixels[j*w+i]=Math.min(pixels[j*w+i],Math.round(gap*51));
      }
    }
  }
  const texture=new THREE.DataTexture(pixels,w,h,THREE.RedFormat);
  texture.name='물결 · shore distance';
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return {texture,uv:new THREE.Vector4(x0,z0,scale/w,scale/h)};
}

export function addHarbor(world,uniforms) {
  const port=globalThis.document?.createElement('canvas').getContext ? paintPort() : null;
  uniforms.port={value:port};
  const water=world.group.children.find(o=>o.name==='Sea level · visual');
  const previous=water.material, culled=water.frustumCulled;
  const tide=traceTide(world,water.geometry.attributes.position.getY(0));
  uniforms.tideMap={value:tide.texture};
  uniforms.tideUv={value:tide.uv};
  // The launch camera can see past all four edges of the study's southern
  // water sheet. Re-centre and extend those same four vertices at draw time,
  // leaving the ground, camera raycasts and other game modes unchanged.
  water.frustumCulled=false;
  water.material=new THREE.ShaderMaterial({
    uniforms, side:THREE.DoubleSide, toneMapped:false,
    vertexShader: /* glsl */ `
      varying vec3 point;
      void main() {
        vec3 sheet=position;
        sheet.xz=(sheet.xz-vec2(0.,900.))*4.;
        point=(modelMatrix*vec4(sheet,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float clockTime, motion, downpour;
      uniform sampler2D port, tideMap;
      uniform vec3 moon;
      uniform vec4 turfBounds, tideUv;
      varying vec3 point;
      float showers(vec2 p,float t,float range) {
        vec2 cell=floor(p);
        vec3 hash=fract(cell.xyx*vec3(.1031,.11369,.13787));
        hash+=dot(hash,hash.yzx+19.19);
        vec2 salt=fract((hash.xx+hash.yz)*hash.zy);
        float spin=fract(salt.x*8.1+salt.y*2.3);
        float age=fract(t*(.91+.51*salt.y)+salt.x)*(1.36+.56*spin);
        vec2 offset=fract(p)-.27-.46*salt;
        float dist=length(offset);
        float w=.013+min(.07,fwidth(dist)*.71);
        float front=dist-.018-(.15+.093*salt.x)*age;
        float arc=abs(dot(offset,normalize(vec2(spin-.5,.22))))/max(.012,dist);
        float ring=(.32+.68*arc)*(1.-smoothstep(.0,w,abs(front)));
        float echo=1.-smoothstep(.0,w,abs(front+.068));
        float bead=(1.-smoothstep(.0,.032,dist))*(1.-smoothstep(.03,.21,age));
        return (ring+echo*.27+bead)*(.53+.47*salt.x)*max(0.,1.-age)*(1.-smoothstep(8.,21.,range));
      }
      void main(){
        vec3 d=normalize(point-cameraPosition);
        float az=atan(d.x,d.z), y=abs(d.y);
        float t=clockTime*motion;
        float range=distance(point,cameraPosition);
        // Long ribbons follow the coast in world space. Filter each scale
        // before it collapses to a pixel, then use the painted horizon.
        vec2 p=mat2(.862,-.507,.507,.862)*point.xz;
        float footprint=fwidth(p.y);
        float bend=sin(p.x*.72+t*.43)+sin(p.x*.34-p.y*.47-t*.3);
        float swell=.49*sin(p.y*1.53+bend*.9+t*1.34);
        swell+=.39*sin(p.y*3.36+p.x*.84+bend+t*2.1)*(1.-smoothstep(.25,1.19,footprint));
        float chop=sin(p.y*8.3+bend*2.6+sin(p.x*2.2-t*.93)+t*2.47);
        swell+=(.2+.09*downpour)*chop*(1.-smoothstep(.11,.57,footprint));
        float farWave=sin(y*606.+sin(az*53.)+t*.8)*.35+
                      sin(y*173.+az*21.-t*.9)*.4+
                      sin(y*331.+cos(az*77.+t*.35))*.25;
        swell=mix(swell,farWave,smoothstep(.23,1.28,footprint));
        float horizon=.5-az*.15915494;
        vec2 uv=vec2(horizon+swell*.0029,.032+abs(y+swell*.018)*2.94);
        vec3 sea=mix(vec3(.284,.225,.392),vec3(.067,.157,.25),smoothstep(.005,.134,y));
        vec4 reflection=texture2D(port,uv);
        sea=mix(sea,reflection.rgb*.84,reflection.a*.68);
        float streak=dot(normalize(moon.xz),normalize(d.xz));
        float light=smoothstep(.965,1.,streak+swell*.011);
        float glint=smoothstep(.41,.83,swell);
        sea+=vec3(.53,.311,.17)*light*max(0.,.51+.71*swell)*exp(-1.52*y);
        sea+=vec3(.28,.15,.17)*glint*exp(-2.8*y);
        // The two golden bridge towers in paintPort catch on the crests.
        float pier=abs(abs(horizon*4096.-2797.+swell*6.)-108.);
        float gold=(1.-smoothstep(1.,24.,pier))*(.14+.57*glint+.13*swell)*exp(-4.7*y);
        sea+=vec3(1.,.58,.22)*gold;
        sea=mix(sea,sea*vec3(.78,.89,.99)+vec3(0.,.008,.016),downpour);

        vec2 bank=(point.xz-tideUv.xy)*tideUv.zw;
        float gap=5.*texture2D(tideMap,bank).r;
        float shoal=(1.-smoothstep(.2,3.8,gap))*(1.-smoothstep(77.,171.,range));
        float ebb=.28*sin(t*1.4+p.x*.43);
        float lace=sin(p.x*6.6+sin(p.y*6.3+chop)+t*1.8);
        float edge=gap+.12*bend+.13*chop+.064*lace;
        float froth=1.-smoothstep(.03,.19,abs(edge-.56-ebb));
        froth+=.43*(1.-smoothstep(.03,.15,abs(edge-1.37+ebb)));
        froth+=.61*(1.-smoothstep(.0,.29,gap))*(.61+.39*lace);
        sea=mix(sea,vec3(.15,.44,.50),shoal*.57);
        sea+=vec3(.49,.55,.48)*shoal*froth*(.44+.56*glint);
        if(downpour>.5 && motion>.5 && range<21.) {
          float drops=showers(point.xz*1.53,t,range);
          sea+=mix(vec3(.31,.55,.68),vec3(.93,.75,.48),light)*drops*.81;
        }
        // The true waterline is at the south end of the height field. Veil
        // the exposed sides of the crop in the same mist as the hills.
        float south=turfBounds.y+turfBounds.w;
        float bay=smoothstep(south-184.,south-32.,point.z);
        sea=mix(vec3(.447,.322,.514),sea,.14+.86*bay);
        // Match the ink at the foot of the painted hills before the far clip.
        float haze=smoothstep(170.,940.,range);
        vec4 shore=texture2D(port,vec2(.5-az*.15915494,.03125+d.y*3.3953));
        sea=mix(sea,mix(vec3(.29,.218,.391),shore.rgb,shore.a),haze);
        // Leave a few broken strokes of light in the distant haze when
        // looking down from an umbrella. Reuse the bridge reflection.
        float spill=haze*(1.-smoothstep(1370.,2130.,range))*smoothstep(10.,66.,cameraPosition.y);
        sea+=spill*reflection.a*max(vec3(0.),reflection.rgb-.34)*(.4+swell*.16);
        gl_FragColor=sRGBTransferEOTF(vec4(sea,1.));
        #include <colorspace_fragment>
      }`,
  });
  return ()=>{
    water.material.dispose();
    water.material=previous;
    water.frustumCulled=culled;
    port?.dispose();
    tide.texture.dispose();
  };
}
