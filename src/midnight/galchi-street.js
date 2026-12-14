import * as THREE from 'three';
import {board,blade,ticket,marquee,printMarket} from './galchi-print.js';
import {mulberry32} from '../core/rng.js';

const ink='#231937',wine='#55243f',cream='#ffebbd',gold='#ffc22f',mint='#56ffdc',red='#fa334f';

// Bake the entire block in one indexed draw. Warm fill and cool roof light
// are baked in linear space. Animated attributes carry paw and neon weights.
export function batch(segments=8,rings=6){
  const xyz=[],rgb=[],uv=[],indices=[],motion=[];
  const cube=new THREE.BoxGeometry(),plane=new THREE.PlaneGeometry(),
    ball=new THREE.SphereGeometry(.5,segments,rings),drum=new THREE.CylinderGeometry(.5,.5,1,12),
    cone=new THREE.ConeGeometry(.5,1,6);
  const p=new THREE.Vector3(),normal=new THREE.Vector3(),tint=new THREE.Color();
  const rot=new THREE.Euler(),scale=new THREE.Vector3();
  let origin=new THREE.Vector3(),yaw=0;
  function shape(geo,x,y,z,w,h,d,color,lit=0,rx=0,ry=0,rz=0,move=0,print){
    const {position:a,normal:n,uv:v}=geo.attributes;
    const base=xyz.length/3;
    const s=Math.sin(yaw),c=Math.cos(yaw);
    tint.set(color);rot.set(rx,ry,rz,'YXZ');scale.set(w,h,d);
    for(let j=0;j<a.count;j++){
      p.fromBufferAttribute(a,j).multiply(scale).applyEuler(rot);
      p.x+=x;p.z+=z;
      xyz.push(origin.x+p.x*c+p.z*s,origin.y+y+p.y,origin.z+p.z*c-p.x*s);
      normal.fromBufferAttribute(n,j).divide(scale).normalize().applyEuler(rot);
      const f=lit?1:.55+.25*normal.y+.19*normal.z-.16*normal.x;
      rgb.push(tint.r*f,tint.g*f,tint.b*f);
      if(print)uv.push((print[0]+2+(print[2]-4)*v.getX(j))/2048,1-(print[1]+2+(print[3]-4)*(1-v.getY(j)))/2048);
      else uv.push(-1,0);
      motion.push(lit,move,y+p.y,z+p.z);
    }
    for(const j of geo.index.array)indices.push(base+j);
  }
  function finish(){
    const g=new THREE.BufferGeometry();
    for(const [key,arr,size] of [['position',xyz,3],['paint',rgb,3],['st',uv,2],['motion',motion,4]])
      g.setAttribute(key,new THREE.Float32BufferAttribute(arr,size));
    g.setIndex(indices);
    for(const m of [cube,plane,ball,drum,cone])m.dispose();
    return g;
  }
  return {place(p,angle){origin=p;yaw=angle;},finish,
    box:(...a)=>shape(cube,...a),oval:(...a)=>shape(ball,...a),tube:(...a)=>shape(drum,...a),
    cone:(...a)=>shape(cone,...a),
    sign:(x,y,z,w,h,print,angle=0)=>shape(plane,x,y,z,w,h,1,'#ffffff',1,0,angle,0,0,print)};
}

function monger({box,oval,cone},i,x,z){
  const fur=['#ffc975','#f7f0d5','#9393b5','#ffae57'][i%4];
  function part(x0,y,z0,w,h,d,c,rz=0,move=1){
    oval(x+x0,y,z+z0,w,h,d,c,0,0,0,rz,move);
  }
  part(0,1.53,0,1.03,1.2,.69,i%2?red:'#3668ad');
  part(0,2.04,0,1.38,1.03,.96,fur);
  for(const side of [-1,1]){
    cone(x+side*.46,2.49,z,.53,.62,.44,fur,0,0,0,-side*.31,1);
    cone(x+side*.46,2.48,z+.095,.33,.42,.32,'#ff7380',0,0,0,-side*.31,1);
    part(side*.248,2.09,.454,.148,.211,.069,ink);
    part(side*.236,2.14,.493,.05,.053,.02,'#ffffff');
    part(side*.402,1.96,.38,.2,.103,.073,'#f37168');
    part(side*.104,1.91,.458,.26,.19,.084,'#fff3cb');
    for(const d of [-1,1])box(x+.62*side,1.96+.06*d,z+.35,.37,.025,.025,ink,0,0,0,side*d*.15,1);
    part(.6*side,1.49,.06,.41,.84,.36,fur,side<0?.92:-1.04,side<0?1:2);
    part(.87*side,side<0?1.29:1.71,.15,.38,.41,.39,cream,0,side<0?1:2);
    if(side>0){
      part(.87,1.685,.338,.157,.13,.041,'#ef876f',0,2);
      for(let j=-1;j<=1;j++)part(.87+j*.078,1.783-.023*Math.abs(j),.321,.052,.058,.034,'#ef876f',0,2);
    }
  }
  part(0,1.98,.51,.14,.106,.076,wine);
  part(0,2.38,0,1.11,.137,.91,i%2?cream:red);
  for(const j of [-1,0,1])part(j*.091,2.39,.455,.035,.08,.018,i%2?red:cream);
  part(0,1.46,.38,.23,.23,.16,gold);
  part(0,1.42,.46,.065,.047,.03,wine);
}

export function streetMesh(site,uniforms,lights){
  const b=batch(),{box,oval,sign,tube}=b,rand=mulberry32(3308);
  for(const {i,name,h,color,at,yaw,side} of site){
    b.place(at(0,0,0),yaw);
    const wall=['#775065','#756590','#3c5874','#b15f59','#436876'][i%5];
    const trim=i%2?cream:gold;
    box(0,h/2-.75,-3,8.8,h+1.5,6,wall);
    box(0,h,-3,9,.21,6.2,ink);
    box(0,h+.15,0,8.9,.32,.18,wall);
    // Service alleys and the back of the seafront row face the beach.
    box(0,1.47,-6.02,3.75,3.6,.16,ink);
    for(let j=0;j<16;j++)box(0,.13+j*.19,-6.1,3.53,.16,.052,'#56617a');
    box(0,3.57,-6.14,3.29,.09,.25,cream,1);
    sign(0,4.49,-6.04,6.31,1.22,board(i),Math.PI);
    for(const j of [-1,1])box(j*3.92,2.76,-6.03,.12,5.68,.16,'#434056');
    for(const j of [-1,1]){
      box(4.29*j,h*.5,-3,.18,h,6.1,ink);
      box(4.38*j,2.45,-3,.08,.16,6.11,color,1);
      box(4.38*j,4.55,-3,.08,1.55,5.91,ink);
      sign(4.43*j,4.55,-3,5.8,1.41,board(i),j*Math.PI/2);
      if(side<0 || i===0 || i===8){
        // Side hatch, number plates, downpipes and handbills.
        box(4.42*j,1.62,-2.91,.14,1.67,2.82,ink);
        for(let k=0;k<4;k++)box(4.49*j,1.67,-3.9+k*.66,.048,1.29,.59,k%3?gold:'#fc6345',.53);
        box(4.54*j,1.74,-2.91,.09,.078,2.83,wine);
        box(4.48*j,2.61,-2.91,.39,.18,3.34,color);
        box(4.49*j,2.66,-5.5,.19,5.51,.19,'#463751');
        for(let k=0;k<2;k++)sign(4.44*j,1.62-k*.15,-.54-k*.5,.47,.83,ticket((i+2*k)%site.length),j*Math.PI/2);
      }
    }
    if(h>7){
      // Upper rooms, balcony rails, condenser fans and a rooftop water tank.
      const levels=h>9?2:1;
      for(let floor=0;floor<levels;floor++){
        const cy=6.51+floor*2.04;
        for(let j=-2;j<=2;j++){
          const x=j*1.54;
          box(x,cy,.037,1.45,1.68,.08,ink);
          for(const s of [-1,1]){
            const on=rand()>.38;
            box(x+s*.34,cy,.086,.62,1.42,.04,on?(i%3===0?mint:cream):'#39315c',on?.42:0);
          }
          box(x,cy+.38,.12,1.44,.08,.08,wine);
        }
        box(0,cy-.8,.39,8.4,.13,.86,ink);
        box(0,cy-.09,.78,8.4,.055,.055,'#28314a');
        for(let x=-4;x<=4;x+=.38)box(x,cy-.45,.78,.037,.7,.037,ink);
      }
      box(2,h+.48,-2,2.14,.94,2.12,ink);
      tube(2,h+1.63,-2,2.02,1.83,2.02,i%2?'#397ecd':'#ce6b64');
      for(const d of [1,1.45,2.25,2.61])tube(2,h+d,-2,2.11,.096,2.11,'#464165');
      tube(2,h+2.73,-2,.71,.16,.71,ink);
      box(-2,h+1.42,-3,.076,3,.076,ink);
      for(const d of [2.73,2.38,1.8])box(-2,h+d,-3,1.13,.05,.05,ink);
      box(3.25,6.04,.51,1.3,.86,.63,'#dfbbad');
      tube(3.42,6.04,.84,.67,.055,.67,ink,0,1.571);
      for(let j=-2;j<=2;j++)box(3.42,6.04+j*.115,.88,.63,.029,.04,'#c99992');
    }
    box(0,4.53,.19,8.74,1.59,.38,ink);
    sign(0,4.53,.39,8.64,1.52,board(i));
    box(-3.83,5.9,1.36,.37,3.76,1.4,ink);
    for(const j of [-1,1])sign(-3.83+j*.19,5.9,1.36,1.35,3.71,blade(i),j*Math.PI/2);
    for(const y of [4.22,5.36])box(-3.83,y,.35,.19,.16,.8,wine);
    box(0,2.05,.05,8.4,3.23,.12,ink);
    for(let j=0;j<9;j++)box(-3.6+j*.9,2.04,.13,.83,2.5,.06,j%3?'#b65734':'#f9ac49',.62);
    for(let j=0;j<5;j++)box(0,1.2+j*.46,.21,8.35,.074,.13,wine);
    // Warm glass, silhouettes of bottles, handwritten order slips.
    for(let j=0;j<29;j++)box(rand()*7.9-3.95,1.43+(j%4)*.46,.28,.13,.25+rand()*.21,.13,j%2?wine:'#206059');
    for(let j=0;j<4;j++)sign(-3.42+j*.7,2.47,.41,.59,.87,ticket((i+j)%site.length));
    box(0,-.06,1.16,8.46,2.42,2.32,'#341d36');
    for(let j=0;j<30;j++)box(-4+j*.277,.51,2.34,.259,1.01,.08,j%3?wall:wine);
    box(0,1.12,1.32,8.56,.16,2.2,cream);
    box(0,1.012,2.405,8.55,.044,.056,color,1);
    const handed=i%2?-1:1;
    monger(b,i,handed*.54,1.87);
    // Ice trays, blue live tanks and rail of steel pots.
    const tank=handed*2.87;
    box(tank,1.62,1.58,2.13,.82,1.27,ink);
    box(tank,1.62,1.6,2.16,.68,1.29,'#0876a0',.7);
    box(tank,1.88,1.6,2.19,.11,1.32,mint,1);
    for(let j=0;j<6;j++){
      const x=tank-.77+j*.29;
      oval(x,1.57+.12*Math.cos(j*3),2.26,.36,.13,.066,j%2?mint:cream,.8,0,0,.3,3);
    }
    for(let j=0;j<3;j++){
      const x=-handed*(1.67+j*.9);
      if(i%2){
        tube(x,1.41,1.7,.77,.51,.77,'#abbfdb');
        tube(x,1.69,1.7,.83,.07,.83,cream);
        tube(x,1.74,1.7,.71,.06,.71,'#e85529');
        for(let k=-1;k<2;k++)box(x+k*.16,1.93,1.66,.042,.66,.042,gold,0,0,0,k*.19);
      }else{
        box(x,1.33,1.66,.83,.32,1.21,red);
        box(x,1.48,1.66,.73,.12,1.11,cream);
        for(let k=-1;k<2;k++)oval(x+k*.23,1.56,1.66,.19,.21,.89,k?'#8ec0de':gold);
      }
    }
    for(let j=0;j<16;j++){
      const x=-4.2+j*.56,cloth=(i%3===0?j%2===0:i%3===1?j%4===0:j===1||j===14)?trim:color;
      box(x,3.54,1.44,.562,.17,3.14,cloth,0,.10);
      box(x,3.27,2.988,.561,.27,.1,cloth);
      if(i%2)oval(x,3.14,2.988,.56,.23,.106,cloth);
      if(j%2===0)oval(x,3.03,2.94,.128,.18,.128,cream,1);
    }
    box(2.82,3.39,3.51,.07,.08,1.58,ink);
    box(2.82,3.35,4.23,.13,.12,.13,gold);
    for(let j=0;j<3;j++){
      const x=(j-1)*2.69;
      box(x,3.39,2.71,2.53,.067,.15,cream,1);
    }
    for(const j of [-1,1]){
      box(4.03*j,2.26,2.22,.078,2.31,.078,ink);
      box(j*3.81,2.1,2.4,.49,.75,.068,ink);
      sign(j*3.81,2.1,2.45,.48,.74,ticket(i));
      lights.push({p:at(2.56*j,2.51,2.95),size:4,color:'#ff8b32'});
    }
    lights.push({p:at(-3.83,5.91,2.12),size:5.6,color});
    if(name==='은갈치 나이트'){
      box(0,h+1.05,-.16,11.2,1.36,.26,ink);
      sign(0,h+1.05,0,11,1.27,marquee);
      for(const s of [-1,1])box(3*s,h+.4,-.16,.14,.8,.15,ink);
    }
  }
  const material=new THREE.ShaderMaterial({
    uniforms:{...uniforms,sheet:{value:printMarket(site)}},
    vertexShader:`
      attribute vec3 paint;
      attribute vec2 st;
      attribute vec4 motion;
      varying vec3 tint;
      varying vec2 coord;
      uniform float clockTime,bass,wave,sourceX,amount;
      void main(){
        vec3 p=position;
        float w=amount*exp(-.032*pow(abs(abs(p.x-sourceX)-wave),2.));
        float flick=sin(clockTime*3.+p.x*.26);
        if(motion.y>2.5){
          p.y+=.056*flick;
          p.x+=.08*sin(p.x*1.6+clockTime);
        }else if(motion.y>0.){
          p.y+=.065*bass+.13*w;
          if(motion.y>1.5){
            float lift=smoothstep(1.3,1.74,motion.z);
            p.y+=lift*(.11*bass+.23*w+.065*flick);
            p.x+=lift*(.072*flick+.079*w);
          }
        }
        tint=paint*mix(1.,.76+.24*motion.x+.19*bass+.57*w,step(.01,motion.x));
        if(motion.x==0.){
          float height=motion.z;
          float counter=smoothstep(.5,1.6,height)*(1.-smoothstep(2.75,3.48,height))*step(.01,motion.w);
          tint*=.54+.46*smoothstep(.0,1.23,height);
          tint*=mix(vec3(.81,.82,1.),vec3(1.56,1.15,.91),counter);
          tint+=counter*vec3(.039,.009,.002);
          tint*=.78+.22*smoothstep(0.,.55,abs(height-3.71));
        }
        coord=st;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D sheet;
      varying vec3 tint;
      varying vec2 coord;
      void main(){
        vec3 col=tint;
        if(coord.x>=0.)col*=texture2D(sheet,coord).rgb;
        float dist=gl_FragCoord.z/gl_FragCoord.w;
        gl_FragColor=vec4(mix(col,vec3(.171,.085,.227),smoothstep(48.,208.,dist)),1.);
        #include <colorspace_fragment>
      }`,
  });
  const street=new THREE.Mesh(b.finish(),material);
  street.name='은갈치 야시장 · fishmongers';
  return street;
}
