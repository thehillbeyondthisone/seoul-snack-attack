import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {t} from './language.js';

export const FLATS=[[30,548],[-52,538],[-115,550],[-187,525],[-246,547]];
const full=(1<<FLATS.length)-1;
const {clamp,smoothstep,damp}=THREE.MathUtils;

// The map has real supporting terrain up to z=584.63. A breaking wave
// reflects outward travel over the last 20 m, keeping tangential speed.
// This doesn't change the surface, steering, road BVH or parking contacts.
export function tidePush({position:p,velocity:v},dt) {
  if(p.z<465)return;
  function crest(axis,sign,depth) {
    if(depth<=0)return;
    const speed=sign*v[axis];
    const target=depth<13 ? 1.7*(13-depth) : -Math.min(12,2*(depth-13));
    if(speed>target)v[axis]-=sign*Math.min(speed-target,dt*(depth*4+Math.max(0,speed)*2.8));
  }
  crest('z',1,p.z-564);
  crest('x',1,p.x-241);
  crest('x',-1,-397-p.x);
}

export function rescueTrack({night,player,physics,radio,rumble,say,notice,festival}) {
  const spots=FLATS.map(([x,z],i)=>({point:new THREE.Vector3(x,.04,z),mask:1<<i,i,age:Infinity}));
  let parade=0, time=0, inlet=false, entered=false, warning=0;
  const rescued=s=>complete() || !!(night.run.shoal&s.mask);
  function complete(){return night.run.shoal===full+1;}
  function count(){return spots.filter(rescued).length;}
  function collect(radius) {
    const pos=player.activePosition;
    if(complete() || pos.z<495 || pos.y>11)return;
    for(const s of spots){
      if(rescued(s) || pos.distanceToSquared(s.point)>radius*radius)continue;
      night.run.shoal|=s.mask;
      s.age=0;night.save();
      const n=count();
      radio.chime(n);radio.chime(n+2,.13);rumble.pulse('ring');
      festival.burst(s.point,.65);
      if(n===5)notice(t('All five aboard!','다섯 마리 탑승 완료!'));
      if(n===1)say('fish',t('You found my little sister! Four more got out when the paper bag tore.',
        '우리 막내를 찾았어요! 종이봉투가 찢어져서 네 마리가 더 빠져나갔어요.'));
      if(n===5)say('fish',t('All five! Bring them to Bungeoppang FM. Ring at singer 2 so I know it’s you.',
        '다섯 마리 다 찾았네요! 2번 가수 붕어빵 라디오에게 데려가 종을 울려 주세요.'));
    }
  }
  function ring(id) {
    collect(18);
    if(id!=='fish' || night.run.shoal!==full)return false;
    night.run.shoal=full+1;night.save();
    parade=7;
    [0,2,3,5,6,7].forEach((note,i)=>radio.chime(note,.125*i));
    say('fish',t('Every last crumb accounted for! Next time you pop into the sky, look who jumps with you.',
      '부스러기까지 온 가족이 다 모였어요! 다음에 뻥튀기 점프로 뛰어오르면 누가 따라오나 보세요.'));
    notice(t('Family reunion · Flying fish unlocked','가족 상봉 · 날아라 붕어빵!'));
    rumble.pulse('serve');
    return true;
  }
  function update(dt) {
    time+=dt;warning-=dt;parade=Math.max(0,parade-dt);
    const p=player.activePosition;
    inlet=p.z>493 && p.z<585;
    if(!entered && inlet && !night.run.shoal) {
      entered=true;
      say('fish',t('Bori? Five buns are stranded on the flats. Run through the ripples or ring close by!',
        '보리 씨! 갯벌에 붕어빵 다섯 마리가 남았어요. 물결 안으로 들어가거나 가까이서 종을 울려요!'));
    }
    if(inlet && warning<=0 && (p.z>565 || p.x< -397 || p.x>241)){
      warning=5;
      notice(t('The tide is coming in · head for shore','밀물이 들어와요 · 해안으로 돌아가세요'));
    }
    for(const s of spots)s.age+=dt;
    collect(10);
  }
  function nearest() {
    const p=player.activePosition;
    let nearest,d=Infinity;
    for(const s of spots)if(!rescued(s)) {
      const dist=p.distanceToSquared(s.point);
      if(dist<d){nearest=s;d=dist;}
    }
    return nearest;
  }
  return {spots,rescued,nearest,ring,update,
    fixed(dt){tidePush(physics,dt);if(!player.isDriving)tidePush(player,dt);},
    pop(){if(complete() && night.preferences.fish)parade=Math.max(parade,3.3);},
    get time(){return time;},get parade(){return parade;},get inlet(){return inlet;},
    get complete(){return complete();},get count(){return count();}};
}

function poolTexture() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  c.translate(256,256);
  function arc(radius,width,color,start=0,end=2*Math.PI) {
    c.beginPath();c.arc(0,0,radius,start,end);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  c.lineCap='round';
  arc(162,121,'#3af5ee23');arc(172,10,'#ffcc42');arc(184,5,'#fff8c1');
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    arc(220,5,'#c6fff3ad',a,a+.18);
    arc(126,4,'#c6fff3bd',a+.16,a+.39);
    if(i%2===0)arc(97,9,'#fff8c1',a+.1,a+.17);
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

export async function createShoal(runtime) {
  const {scene,night,manager,baseUrl,player,camera}=runtime;
  const track=rescueTrack(runtime);
  const {scene:model}=await new GLTFLoader(manager).loadAsync(baseUrl+'midnight/midnight-bream.glb');
  const root=new THREE.Group();
  root.name='붕어빵 대탈출 · The great bun escape';
  scene.add(root);
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(26,26).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({
    map:poolTexture(),side:THREE.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,
  }));
  const asset=model.getObjectByName('bream');
  asset.material.emissive.setHex(0x5a2105);
  asset.material.emissiveIntensity=.96;
  asset.position.set(0,0,0);
  const units=track.spots.map(s=>{
    const fish=asset.clone(),ring=pool.clone();
    root.add(fish,ring);
    fish.visible=ring.visible=false;
    fish.position.copy(s.point);
    ring.position.copy(s.point);ring.position.y=.066;
    const bone=id=>fish.getObjectByName('bream'+id);
    return {fish,ring,spot:s,tail:bone('Tail'),eyes:bone('Eyes'),l:bone('FinL'),r:bone('FinR'),scale:0};
  });
  const goal=new THREE.Vector3(),look=new THREE.Vector3(),side=new THREE.Vector3(),turn=new THREE.Vector3();
  function frame(dt,beat) {
    const p=player.activePosition, heading=player.playerPose.heading, driving=player.isDriving;
    const time=track.time, burst=track.parade;
    const reduced=night.preferences.reduced;
    look.set(Math.sin(heading),0,Math.cos(heading));
    side.set(look.z,0,-look.x);
    let slot=0;
    for(const u of units) {
      const {fish,ring,spot:s}=u;
      const free=track.rescued(s), i=s.i;
      const t=reduced?i:time*2.35+i*2.47;
      const bob=Math.sin(t);
      let size,yaw,pitch=0;
      ring.visible=!free && p.distanceToSquared(s.point)<175**2;
      if(!free) {
        fish.visible=ring.visible;
        if(!fish.visible)continue;
        goal.copy(s.point);goal.y+=1.23+(reduced?0:.65+.69*bob+.24*beat);
        const a=goal.x-p.x,b=goal.z-p.z;
        yaw=Math.atan2(a,b)+Math.PI+.14*bob;
        pitch=.1*Math.cos(t);
        size=1.63;
        ring.rotation.y=reduced?0:time*.22;
        ring.scale.setScalar(1+(reduced?0:.04*bob));
      }else{
        const k=slot++, hand=k%2?-1:1,row=Math.floor(k/2);
        if(track.complete && !burst){fish.visible=false;u.scale=0;continue;}
        const escape=reduced?0:Math.sin(clamp(s.age/1.18,0,1)*Math.PI);
        const dive=burst?smoothstep(burst,0,.86):1;
        const spread=(driving?3.3:2.1)+row*1.32;
        if(burst) {
          // Fan over the awning in an arch. The middle bun leads the
          // other four. Bank inwards so their faces read from the cab.
          const wing=k-2,scale=driving?1:.55;
          const fly=5.35-Math.abs(wing)*1.23;
          goal.copy(p).addScaledVector(look,fly*scale).addScaledVector(side,wing*2.78*scale);
          goal.y+=(4.22-.89*Math.abs(wing)+.63*bob+4*(1-dive))*scale;
        }else{
          goal.copy(p).addScaledVector(look,(driving?2.4:1)-row*1.24+.49*bob)
            .addScaledVector(side,hand*(spread+.49*Math.cos(t)));
          goal.y+=.8+row*.66+.53*bob+escape*5.1;
        }
        if(s.age<.95)goal.lerp(s.point,(1-smoothstep(s.age,0,.95))*.85);
        const skip=!fish.visible || fish.position.distanceToSquared(p)>55**2;
        if(skip)fish.position.copy(goal);
        turn.subVectors(goal,fish.position);
        if(burst)yaw=heading+Math.PI/2-(k===2?1.3:Math.sign(k-2)*1.13)+.24*bob;
        else yaw=heading+Math.PI/2-hand*(.67+.34*bob);
        pitch=-clamp(turn.y*.2,-.52,.52);
        size=(driving?.81:.49)*(burst?1.25:1)*dive;
        fish.visible=true;
      }
      if(free)fish.position.lerp(goal,1-Math.exp(-dt*(reduced?10:burst?8.4:5.2)));
      else fish.position.copy(goal);
      const dist=fish.position.distanceTo(camera.position);
      const angle=yaw-fish.rotation.y;
      fish.rotation.order='YXZ';
      fish.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*7));
      fish.rotation.z=pitch;
      fish.rotation.x=.135*bob;
      u.scale=free?damp(u.scale,size,8,dt):size;
      const factor=smoothstep(dist,driving?3:1.8,driving?5.3:3.75);
      fish.scale.setScalar(Math.max(.001,u.scale*factor));
      u.tail.rotation.y=reduced?0:Math.sin(t*3.1)*.48;
      u.eyes.scale.y=reduced?1:clamp(Math.abs((time+i*.37)%3.1-1.6)*13,.04,1);
      u.l.rotation.y=-.52-.42*bob;
      u.r.rotation.y=-u.l.rotation.y;
    }
  }
  return Object.assign(track,{root,units,frame});
}
