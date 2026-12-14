import * as THREE from 'three';
import {streetMesh} from './galchi-street.js';
import {fishSchool} from './galchi-fish.js';
import {makeChimes,chimePhysics} from './galchi-chimes.js';
import {galchiLight} from './galchi-light.js';

export function createGalchi({scene,world,player,physics,night,radio,percussion,camera},site){
  const group=new THREE.Group();
  group.name='은갈치 나이트 · Silver Hairtail';
  const lights=[];
  const u={clockTime:{value:0},bass:{value:0},wave:{value:0},sourceX:{value:0},amount:{value:0},
    wet:{value:0},truck:{value:new THREE.Vector3()}};
  const street=streetMesh(site,u,lights);
  const chimes=makeChimes(site);
  const music=chimePhysics(chimes,{player,physics,radio,percussion,camera});
  const school=fishSchool(group,site,u);
  galchiLight(group,world,site,lights,u);
  group.add(street);
  scene.add(group);
  function update(dt,{beat}){
    const {x,z}=player.activePosition;
    group.visible=Math.hypot(x+124,z-472)<245;
    if(!group.visible)return;
    const {reduced,low,wet}=night.preferences;
    if(!reduced)u.clockTime.value+=dt;
    u.wet.value=+wet;
    u.truck.value.copy(physics.meshPosition);
    u.bass.value=reduced?0:THREE.MathUtils.damp(u.bass.value,beat,16,dt);
    u.wave.value=Math.min(100,music.wave);
    u.sourceX.value=music.source;
    u.amount.value=reduced?0:1-THREE.MathUtils.smoothstep(u.wave.value,34,51);
    school.draw(chimes,radio.style,reduced,low);
  }
  update(0,{beat:0});
  function dispose(){
    group.removeFromParent();
    for(const m of group.children){
      const maps=m.material.uniforms;
      maps?.sheet?.value.dispose();
      maps?.printMap?.value.dispose();
      m.geometry.dispose();m.material.dispose();
      if(m.isInstancedMesh)m.dispose();
    }
  }
  return {group,update,chimes,school,music,fixed:music.fixed,ring:music.ring,dispose};
}
