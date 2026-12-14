// Project onto the actual Mokpo slope and hit the cold bath with a charged egg.
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {DT,marketFixture} from './midnight-market-fixture.mjs';
import {createSaunaPlaza} from '../../src/midnight/sauna-plaza.js';
import {eggRoll} from '../../src/midnight/sauna.js';
import {BATH,FIELD,PLUNGE} from '../../src/midnight/sauna-site.js';

const fixture=await marketFixture({spa:true});
const {world,player,scene}=fixture;
const night={run:{spa:0},preferences:{reduced:false},save(){}};
const bvh=world.bvh;
const plaza=createSaunaPlaza({...fixture,night});
const [floor,spray]=plaza.group.children,u=floor.material.uniforms;
assert.equal(plaza.group.visible,false);
assert.equal(world.bvh,bvh);
assert.equal(scene.getObjectByName(plaza.group.name),plaza.group);
assert.deepEqual(u.target.value.toArray(),[PLUNGE.x,PLUNGE.z,PLUNGE.radius]);
assert.deepEqual(u.center.value.toArray(),[FIELD.x,FIELD.z]);
assert.ok(!floor.material.depthWrite && floor.renderOrder < -1);
assert.equal(u.splashes,spray.material.uniforms.splashes);

player._setMode('onFoot');
player.position.copy(world.findGround(-284,FIELD.z).point);
plaza.update(DT);
assert.ok(plaza.group.visible && spray.visible);
const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
let maxGap=0,samples=0;
for(let x=BATH.x+BATH.depth/2+1;x<FIELD.x+FIELD.halfX+1.9;x+=1.173){
  for(let z=FIELD.z-FIELD.halfZ;z<=FIELD.z+FIELD.halfZ;z+=1.086){
    ray.ray.origin.set(x,40,z);
    const point=ray.intersectObject(floor)[0]?.point;
    assert.ok(point,'hole in projected court');
    maxGap=Math.max(maxGap,Math.abs(world.findGround(x,z).point.y-point.y));
    samples++;
  }
}
assert.ok(maxGap<.001,'decorative floor must track the physical slope');

const findGround=world.findGround;
let projections=0;
world.findGround=function(...args){projections++;return findGround.apply(this,args);};
for(let i=0;i<300;i++)plaza.update(DT);
assert.equal(projections,0,'no idle ground queries');
const game=eggRoll({...fixture,night,onSplash:plaza.splash});
const idle=spray.geometry.instanceCount;
assert.ok(game.ring(true));
for(let i=0;i<600 && !game.count;i++){game.fixed(DT);plaza.update(DT);}
assert.equal(game.count,1);
assert.equal(projections,1,'one projection per splash');
const hit=u.splashes.value[0],egg=game.eggs[0];
assert.ok(hit.w>=0 && hit.w<.1);
assert.ok(Math.hypot(hit.x-PLUNGE.x,hit.z-PLUNGE.z)<=PLUNGE.radius);
assert.equal(hit.x,egg.center.x);
assert.equal(hit.z,egg.center.z);
assert.ok(Math.abs(hit.y-egg.floor-.04)<.001);
assert.ok(spray.geometry.instanceCount>idle);
for(let i=0;i<8;i++){plaza.splash(egg.center);plaza.update(.02);}
const peak=spray.geometry.instanceCount;
assert.ok(peak<=spray.geometry.attributes.base.count && peak<=180);
assert.ok(u.splashes.value.every(h=>h.w>0 && h.w<.1));
const frozen=u.tide.value;
night.preferences.reduced=true;
plaza.update(.17);
assert.ok(!spray.visible && plaza.group.visible);
assert.equal(u.motion.value,0);
assert.equal(u.tide.value,frozen);
plaza.update(1.25,false);
assert.ok(spray.visible && u.tide.value>frozen);
assert.equal(spray.geometry.instanceCount,idle);
assert.ok(u.splashes.value.every(h=>h.w<0));
plaza.splash(egg.center);
player._setMode('driving');
plaza.update(DT);
assert.ok(!plaza.group.visible && u.splashes.value.every(h=>h.w<0));
world.findGround=findGround;
plaza.dispose();
assert.equal(plaza.group.parent,null);
fixture.market.dispose();
console.log('Sauna court',{samples,maxGap,idle,peak});
