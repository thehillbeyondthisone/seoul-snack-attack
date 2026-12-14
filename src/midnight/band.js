import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {stationPoints} from './neighborhood.js';
import {SINGERS} from './night.js';

const {smoothstep,damp,clamp}=THREE.MathUtils;
const names=['pa','tteok','gim'];
const flight=1.44, spacing=1.72, shoulder=5.5;
const normalAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Set out two small stages either side of every singer. Each musician keeps
// the same lane as they swap sides. Both landings sample the collision terrain.
export function bandStops(world) {
  const path=world.index.points;
  return stationPoints(world).map((point,index)=>{
    const i=Math.round(SINGERS[index].station*(path.length-1));
    const tangent=path[i+1].clone().sub(path[i-1]).setY(0).normalize();
    const side=new THREE.Vector3(-tangent.z,0,tangent.x);
    const stands=[-1,1].map(dir=>names.map((_,slot)=>{
      const spot=point.clone().addScaledVector(side,dir*shoulder).addScaledVector(tangent,(slot-1)*spacing);
      const floor=world.findGround(spot.x,spot.z);
      if(floor)spot.y=floor.point.y;
      return spot;
    }));
    return {point,stands,index,side,id:SINGERS[index].id,bank:index%2};
  });
}

export async function createBand({scene,world,player,night,physics,manager,baseUrl,camera}) {
  const {scene:rig}=await new GLTFLoader(manager).loadAsync(baseUrl+'midnight/midnight-band.glb');
  const spots=bandStops(world);
  // The stages are further apart than the visibility radius. One touring
  // ensemble serves all six locations and only draws within earshot.
  const root=new THREE.Group();
  root.name='풍물패 · the night shift';
  root.visible=false;scene.add(root);
  const poses=names.map((id,i)=>{
    const body=rig.getObjectByName(id);
    body.material.emissive.setRGB(.048,.028,.016);
    const pivot=new THREE.Group();
    pivot.add(body);body.position.set(0,0,0);root.add(pivot);
    return {id,i,pivot,body,left:body.getObjectByName(id+'L'),right:body.getObjectByName(id+'R'),
      eyes:body.getObjectByName(id+'Eyes'),ribbon:body.getObjectByName('ribbon'),pulse:0,yaw:0};
  });
  const shadow=new THREE.InstancedMesh(new THREE.CircleGeometry(.5,18).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0x170b29,transparent:true,opacity:.48,depthWrite:false}),3);
  shadow.frustumCulled=false;root.add(shadow);
  const matrix=new THREE.Matrix4(), relative=new THREE.Vector3(), approach=new THREE.Vector3();
  const right=new THREE.Vector3();
  let spot=null, clock=0, transit=0, cooldown=0, response=0, last=-1, prior=0,count=0,roll=0;
  function cross() {
    if(cooldown>0 || !spot)return;
    transit=flight+.26;
    cooldown=transit+.73;
  }
  function ring() {
    if(!spot || spot.point.distanceToSquared(player.activePosition)>24**2)return;
    response=3.2;roll=0;
    if(!night.preferences.reduced)cross();
  }
  function update(dt,{beat=0,reduced=false,percussion}) {
    if(dt<=0)return;
    clock+=dt;
    const p=player.activePosition;
    const next=spots.find(s=>s.point.distanceToSquared(p)<68**2);
    const changed=next!==spot;
    spot=next;
    if(changed) {
      cooldown=transit=response=roll=0;count=0;
      for(const m of poses)m.pulse=0;
    }
    root.visible=!!spot;
    if(!spot)return;
    right.setFromMatrixColumn(camera.matrixWorld,0);
    const gap=spot.point.distanceTo(p);
    const met=night.has(spot.id);
    cooldown=Math.max(0,cooldown-dt);
    response=Math.max(0,response-dt);
    if(transit>0 && (transit-=dt)<=0) {
      spot.bank=1-spot.bank;transit=0;
    }
    const start=spot.stands[spot.bank],end=spot.stands[1-spot.bank];
    const dir=spot.bank? -1:1;
    const facing=Math.atan2(spot.side.x*dir,spot.side.z*dir);
    // Step out of a truck's path early. Predict the closest point during
    // its next half-second, including a roll in reverse or a wide drift.
    if(gap<25 && cooldown<=0){
      const v=player.isDriving?physics.velocity:player.velocity;
      relative.subVectors(start[1],p).setY(0);
      const anticipate=clamp(relative.dot(v)/Math.max(.001,v.x*v.x+v.z*v.z),0,.55);
      approach.copy(relative).addScaledVector(v,-anticipate).setY(0);
      if(approach.lengthSq()<(player.isDriving?11.5:2.5))cross();
    }

    // On the first rising edge of each bass hit, alternate the janggu
    // heads. A bell starts a live response even with a paused cassette.
    const elapsed=clock-last;
    const onset=beat>.38 && prior<=.38 && elapsed>.27;
    prior=beat;
    roll-=dt;
    const answer=response>0 && roll<=0;
    const strike=answer || (met && onset && response<=0);
    if(strike) {
      last=clock;count++;
      if(answer)roll=count%3===2?.19:.37;
    }
    for(const m of poses) {
      const {pivot,body,left,right:arm,i}=m;
      const play=strike && (i===1 || (i===0 ? count%6===1 : count%2===0));
      if(play){
        m.pulse=1;
        const level=(1-smoothstep(gap,7,32))*(answer?.93:.63);
        const pan=relative.subVectors(transit?pivot.position:start[i],camera.position).normalize().dot(right);
        if(level>.015)percussion?.strike(m.id,pan,level,count%2===0);
      }
      const hit=m.pulse;
      m.pulse*=Math.exp(-9*dt);
      const s=transit?clamp((flight+.26-transit-i*.13)/flight,0,1):0;
      const h=4*4.92*s*(1-s);
      const cheer=1-smoothstep(gap,8,30);
      const motion=reduced?0:1;
      const phase=clock*4.45+.41*i;
      const dance=motion*(hit*.12+beat*.092+(.032+.052*cheer)*Math.abs(Math.sin(phase)));
      pivot.position.lerpVectors(start[i],end[i],s);
      const floorY=pivot.position.y;
      pivot.position.y+=h+dance+.028;
      const look=Math.atan2(p.x-pivot.position.x,p.z-pivot.position.z);
      const home=facing+(s>.5?Math.PI:0);
      const yaw=home+clamp(normalAngle(look-home),-1.15,1.15);
      m.yaw=changed?yaw:m.yaw+normalAngle(yaw-m.yaw)*(1-Math.exp(-dt*6));
      pivot.rotation.y=m.yaw;
      body.rotation.z=motion*(Math.sin(phase)*(.045+beat*.09)+.32*Math.sin(s*Math.PI*2));
      body.rotation.x=motion*(.05+hit*.11);
      if(m.ribbon)m.ribbon.rotation.y+=dt*motion*(3.7+hit*10+beat*5.7+(h>0?11:0));
      m.eyes.scale.y=reduced?1:clamp(Math.abs((clock+.63*i)%3.23-1.3)*18,.06,1);
      const tap=hit*motion;
      left.rotation.set(0,0,-.07-motion*(.07*Math.sin(phase)+h*.047));
      arm.rotation.set(0,0,.07+motion*(.07*Math.sin(phase)+h*.047));
      if(i===0) {
        left.rotation.x=-.34+.57*tap;left.rotation.y=-.37+.62*tap;
      } else if(i===1) {
        left.rotation.x=-.12+((count%2)?tap:.1)*.72;
        arm.rotation.x=-.12+((count%2)?.1:tap)*.72;
      } else {
        arm.rotation.x=.50-.27*tap;
        arm.rotation.y=.18-.54*tap;
      }
      const size=1.21-.093*h;
      matrix.makeScale(size,1,size*.8);
      matrix.setPosition(pivot.position.x,floorY+.036,pivot.position.z);
      shadow.setMatrixAt(i,matrix);
    }
    shadow.instanceMatrix.needsUpdate=true;
  }
  return {root,spots,poses,ring,update,get active(){return spot;},get transit(){return transit;}};
}
