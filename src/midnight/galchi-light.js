import * as THREE from 'three';

// Project the shop colours onto the actual road mesh. Fragment noise breaks
// up the longer streaks in rain, independent of the size of road triangles.
function paint(site){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
  const c=canvas.getContext('2d');
  c.scale(8,8);c.translate(188,-456);
  c.globalCompositeOperation='lighter';
  for(const {at,yaw,color} of site){
    for(const [u,w,r,h,tint] of [[0,2.8,6,6.7,'#ff9948'],[-3.8,4.6,4,6.9,color],
      [2.82,4.3,2.5,5.8,'#ff6037'],[2.9,3,1.65,5.9,'#3ffcf9']]){
      const p=at(u,0,w);
      c.save();c.translate(p.x,p.z);c.rotate(-yaw);c.scale(r,h);
      const gradient=c.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,tint);gradient.addColorStop(.53,tint+'72');gradient.addColorStop(1,tint+'00');
      c.fillStyle=gradient;c.fillRect(-1,-1,2,2);c.restore();
    }
  }
  const tex=new THREE.CanvasTexture(canvas);tex.flipY=false;return tex;
}

export function galchiLight(group,world,site,lights,u){
  const points=[];
  for(const o of world.group.children){
    if(!/^(8 m game road|Flush shoulder|Copernicus crop · grass verge)/.test(o.name))continue;
    const {attributes:{position:p},index}=o.geometry;
    for(let j=0;j<index.count;j+=3){
      const a=index.getX(j);
      if(p.getX(a)<-190 || p.getX(a)>-58 || p.getZ(a)<446)continue;
      for(let k=0;k<3;k++){
        const v=index.getX(j+k);
        points.push(p.getX(v),p.getY(v),p.getZ(v));
      }
    }
  }
  const ground=new THREE.BufferGeometry();
  ground.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const mat=new THREE.ShaderMaterial({
    uniforms:{...u,printMap:{value:paint(site)}},
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    blending:THREE.AdditiveBlending,side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:`
      varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 p;
      uniform float wet,bass,sourceX,wave,amount;
      uniform sampler2D printMap;
      uniform vec3 truck;
      float noise(vec2 q){
        vec3 h=fract(q.xyx*vec3(.1031,.11369,.13787));
        h+=dot(h,h.yzx+19.19);
        return fract((h.x+h.y)*h.z);
      }
      void main(){
        vec2 uv=(p.xz-vec2(-188.,456.))/vec2(128.,32.);
        float detail=1.-smoothstep(7.,22.,distance(cameraPosition,p));
        float grain=mix(.5,noise(floor(p.xz*vec2(22.,45.))),detail);
        float streak=mix(.4,noise(floor(p.xz*vec2(13.,2.))),detail);
        vec4 paint=texture2D(printMap,uv+vec2((grain-.5)*.004,.0));
        float halo=max(0.,1.-abs(abs(p.x-sourceX)-wave)*.145)*amount;
        float contact=smoothstep(.86,2.44,length((truck-p).xz));
        float w=paint.a*(.125+.075*bass+.17*halo+wet*streak*.16)*(.72+.4*grain);
        w*=contact*(1.-smoothstep(42.,95.,distance(cameraPosition,p)));
        gl_FragColor=vec4(paint.rgb,w);
      }`,
  });
  const spill=new THREE.Mesh(ground,mat);spill.renderOrder=-6;group.add(spill);
  // The same billboards carry the stove steam and the soft halos. One
  // instanced draw, even with every sign and both ends of the block in view.
  const g=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  const roots=[],styles=[],pigment=[];
  const add=(p,size,c,id)=>{
    roots.push(p.x,p.y,p.z);styles.push(size,id);pigment.push(...new THREE.Color(c).toArray());
  };
  for(const {p,size,color} of lights)add(p,size,color,0);
  for(const {i,at} of site)if(i%2)for(let j=0;j<11;j++)add(at(-2.6,1.81,2.19),1.41,'#fff1cf',1+j*.183+i);
  g.setAttribute('base',new THREE.InstancedBufferAttribute(new Float32Array(roots),3));
  g.setAttribute('style',new THREE.InstancedBufferAttribute(new Float32Array(styles),2));
  g.setAttribute('tint',new THREE.InstancedBufferAttribute(new Float32Array(pigment),3));
  g.instanceCount=styles.length/2;
  const glow=new THREE.Mesh(g,new THREE.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float clockTime,bass,amount,sourceX,wave;
      attribute vec3 base,tint;
      attribute vec2 style;
      varying vec2 d;
      varying vec4 color;
      void main(){
        vec3 p=base;
        float size=style.x;
        float a=.21+.105*bass+.23*amount*max(0.,1.-abs(abs(p.x-sourceX)-wave)*.125);
        if(style.y>0.){
          float age=fract(clockTime*.42+style.y);
          p.y+=age*2.68;
          p.z+=age*1.52;
          p.x+=.56*sin(style.y*38.+age*4.);
          a=.1*sin(age*3.14159);
          size*=.5+age;
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        color=vec4(tint,a*smoothstep(.7,3.,-eye.z)*(1.-smoothstep(48.,120.,-eye.z)));
        d=2.*uv-1.;
        eye.xy+=position.xy*size;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 d;
      varying vec4 color;
      void main(){
        float f=max(0.,1.-length(d));
        gl_FragColor=vec4(color.rgb,color.a*f*f);
      }`,
  }));
  glow.frustumCulled=false;group.add(glow);
}
