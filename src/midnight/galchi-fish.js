import * as THREE from 'three';
import {batch} from './galchi-street.js';

// One silver paper fish, swimming freely above the street or suspended
// from the canopies. The forward end is +X. Animate the spine, not the eyes.
function hairtail(){
  const b=batch(7,5),{oval,box,cone}=b;
  const ink='#271538',white='#fffccf',fin='#ff503c',aqua='#35e7ec';
  oval(.19,0,0,.65,.34,.255,'#8aefff');
  oval(.205,-.041,0,.611,.281,.262,white);
  oval(.173,.099,0,.54,.169,.219,'#279dcf');
  cone(-.15,0,0,.238,.61,.162,'#7df9ff',0,0,0,1.571);
  for(const sign of [-1,1]){
    oval(-.424,.047*sign,0,.251,.084,.049,fin,0,0,0,-sign*.49);
    oval(.356,.026,.108*sign,.125,.129,.044,ink);
    oval(.371,.05,.13*sign,.034,.034,.009,white,1);
    oval(.315,-.053,.119*sign,.081,.044,.021,fin);
    oval(.129,-.025,.147*sign,.181,.064,.058,'#ffa227',0,0,sign*.36,.36);
    for(let i=0;i<6;i++){
      const x=.203-i*.074;
      box(x,.026,.13*sign*(1-i*.041),.014,.084,.011,'#1595ac',0,0,0,-.38);
    }
    oval(.437,-.037,sign*.072,.067,.013,.03,ink,0,0,0,-.21);
  }
  for(let i=0;i<8;i++)oval(.252-i*.06,.17-i*.008,0,.098-i*.004,.127-i*.007,.026,i%2?fin:'#ffbc36',0,0,0,.65);
  return b.finish();
}

export function fishSchool(group,site,u){
  const material=new THREE.ShaderMaterial({
    uniforms:u,
    vertexShader:`
      attribute vec3 paint;
      attribute vec2 swim;
      uniform float clockTime,bass;
      varying vec3 tint;
      varying float nearFade;
      void main(){
        vec3 p=position;
        float tail=max(0.,.33-p.x);
        p.z+=swim.y*.23*tail*tail*sin(clockTime*7.+swim.x+7.*p.x);
        p.y+=swim.y*.055*tail*sin(clockTime*4.+swim.x+4.*p.x);
        float stripe=sin(p.x*13.+swim.x-clockTime*3.);
        tint=paint*(1.31+.32*bass+.32*stripe);
        if(paint.r>paint.b*1.8 && paint.r>.4)tint=instanceColor*(.95+.31*bass);
        // Lift the entire swimmer before it reaches the chase camera or
        // the roof of the bus. Keep the lanterns on their physical cords.
        vec4 center=modelViewMatrix*instanceMatrix[3];
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(p,1.);
        eye.y+=swim.y*3.6*(1.-smoothstep(3.6,6.4,length(center.xyz)));
        nearFade=smoothstep(.65,2.6,-eye.z);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float nearFade;
      void main(){
        if(nearFade<fract(gl_FragCoord.x*.5+floor(gl_FragCoord.y)*.25))discard;
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`,
  });
  const leaders=site.filter(s=>s.side===1 && s.i!==0 && s.i!==4 && s.i!==8)
    .map(({at,k})=>({center:at(0,0,8.85),k}));
  const geometry=hairtail(),count=site.length+leaders.length*4;
  const fish=new THREE.InstancedMesh(geometry,material,count);
  fish.name='은갈치 · lantern orchestra';
  fish.frustumCulled=false;
  const phases=[];
  for(let i=0;i<count;i++)phases.push(i*2.36,i<site.length?0:1);
  geometry.setAttribute('swim',new THREE.InstancedBufferAttribute(new Float32Array(phases),2));
  fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pose=new THREE.Object3D(),color=new THREE.Color();
  function place(i,p,yaw,tilt,scale,fin){
    pose.position.copy(p);
    pose.rotation.set(0,yaw,tilt,'YXZ');
    pose.scale.set(scale,scale*.84,scale*.94);
    pose.updateMatrix();
    fish.setMatrixAt(i,pose.matrix);
    fish.setColorAt(i,color.set(fin));
  }
  group.add(fish);
  const cords=new THREE.BufferGeometry();
  const ends=new THREE.BufferAttribute(new Float32Array(site.length*6),3);
  cords.setAttribute('position',ends);
  const lines=new THREE.LineSegments(cords,new THREE.LineBasicMaterial({color:'#ffbb72'}));
  lines.frustumCulled=false;group.add(lines);
  const p=new THREE.Vector3();
  function draw(chimes,style,reduced,low){
    const t=u.clockTime.value;
    let i=0;
    for(const {anchor,tip,side,k,flash} of chimes){
      ends.setXYZ(2*i,anchor.x,anchor.y,anchor.z);ends.setXYZ(2*i+1,tip.x,tip.y,tip.z);
      const angle=Math.atan2(tip.x-anchor.x,anchor.y-tip.y);
      place(i++,tip,side>0?-.37:Math.PI-.37,reduced?0:side*angle*.75,1.56,
        flash>0?'#fff89c':k%2?'#ff425e':'#ffab1d');
    }
    const fin={tide:'#bc86ff',spin:'#ff398d',rush:'#ff8925',house:'#ff4343'}[style];
    for(const {center,k} of leaders){
      const wave=reduced?0:u.amount.value*Math.exp(-(((Math.abs(center.x-u.sourceX.value)-u.wave.value)/13)**2));
      // Each group follows a banked ellipse between the buildings. The
      // leading fish tucks its nose down, then breaches on the bell wave.
      for(let j=0;j<(low?2:4);j++){
        const a=t*.83+k*1.4-j*.32;
        const h=6.14+.27*Math.cos(a*2)+j*.27+wave*1.74;
        p.set(center.x+2.65*Math.cos(a)+j*.44,center.y+h,center.z+4.13*Math.sin(a)-j*.31);
        place(i++,p,Math.atan2(-4.13*Math.cos(a),-2.65*Math.sin(a)),.16*Math.sin(a*2)+.29*wave,
          (j===0?4.36:1.84-.19*j)*(1+.075*u.bass.value),j===0?fin:j%2?'#ffd955':'#ff7baf');
      }
    }
    fish.count=i;
    fish.instanceMatrix.needsUpdate=fish.instanceColor.needsUpdate=ends.needsUpdate=true;
  }
  return {draw,fish};
}
