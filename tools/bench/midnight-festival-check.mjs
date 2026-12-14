import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createMokpoWorld } from '../../src/world/mokpo-study.js';
import { createFestival } from '../../src/midnight/festival.js';
import { festivalCircuit } from '../../src/midnight/festival-lights.js';
import { districtFrame } from '../../src/world/rural-valley.js';

const read = p => JSON.parse(readFileSync(p));
const data = read('public/data/mokpo-study.json');
const metadata = Object.fromEntries(data.placements.map(p=>[p.id,read('public/assets/world/'+p.id+'.json')]));
const world = createMokpoWorld(data,{metadata});
const scene = new THREE.Scene();
const sun = new THREE.DirectionalLight('#fffedc',1.6), hemi = new THREE.HemisphereLight('#e0cccc','#242032',1.8);
const camera = new THREE.PerspectiveCamera(60,16/9,.1,2200);
const renderer = {toneMappingExposure:.92,domElement:{height:720}};
const truck = {heroFill:new THREE.PointLight('#ffe5dc',7), headlights:[new THREE.SpotLight(),new THREE.SpotLight()]};
const physics = {position:world.spawn.position, meshPosition:world.spawn.position, quaternion:new THREE.Quaternion()};
const player = {activePosition:world.spawn.position};
scene.fog = new THREE.Fog('#8ec5f1',40,500);
scene.background = new THREE.Color('#8ec5f1');
scene.add(world.group,sun,hemi);
const fog=scene.fog, background=scene.background, meshes=new Map();
world.group.traverse(m=>{if(m.isMesh) meshes.set(m,[m.geometry,m.material]);});
const bvh = world.bvh, collision=world.collision;
const circuit = festivalCircuit(world.index.points);
assert.ok(circuit.spans>60 && circuit.spans<80);
assert.equal(circuit.phase.at(-1),circuit.spans);
for (const offset of [-5.9,0,5.9]) assert.ok(circuit.sample(0,offset).equals(circuit.sample(circuit.spans,offset)));

const festival = createFestival({scene,world,sun,hemi,physics,player,camera,renderer,truck});
const root=scene.children.find(c=>c.name.includes('lantern festival'));
const sky=root.children.find(c=>c.name.includes('supper moon')), u=sky.material.uniforms;
const sparks=root.children.find(c=>c.isPoints && c.name.includes('fireworks'));
const wires=root.children.find(c=>c.isLineSegments), lamps=root.children.filter(c=>c.isLight);
const lanterns=root.children.find(c=>c.name.includes('lantern canopy'));
const hills=root.children.find(c=>c.name.includes('hillside brushwork'));
const water=world.group.children.find(c=>c.name==='Sea level · visual');
assert.ok(water.material.isShaderMaterial);
const {root:coords,brush}=hills.geometry.attributes;
assert.ok(hills.geometry.instanceCount>1500 && hills.geometry.instanceCount<6500);
assert.equal(brush.count,coords.count);
let trees=0;
for(let i=0;i<brush.count;i++) {
  const r=Math.abs(brush.getX(i))*.51;
  const x=coords.getX(i),z=coords.getZ(i),tree=brush.getZ(i)<3;
  if(tree) trees++;
  const y=coords.getY(i)+brush.getY(i)*(tree ? .068 : .137);
  assert.ok(Math.abs(y-world.findGround(x,z).point.y)<.121,'root on terrain');
  assert.ok(world.index.nearest(x,z).distance>=6.19+r,'clear of road and shoulder');
  for(const d of world.districts) {
    const {along,offset}=districtFrame(d,x,z);
    assert.ok(offset<=0 || offset>=d.depth+r+1.49 || Math.abs(along)>=d.halfLength+r+1.49,'no crowns over court');
  }
}
assert.ok(wires);
assert.equal(lamps.length,2);
assert.ok(lanterns.geometry.instanceCount>=9*circuit.spans);
const resources=new Set();
root.traverse(o=>{
  if (o.isMesh || o.isPoints || o.isLineSegments) {
    resources.add(o.geometry); resources.add(o.material);
    for(const attr of Object.values(o.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  }
});
for(const [mesh,[g,m]] of meshes) {
  if(mesh.geometry!==g) resources.add(mesh.geometry);
  if(mesh.material!==m) resources.add(mesh.material);
}
let disposed=0;
for (const resource of resources) resource.addEventListener('dispose',()=>disposed++);
for(const aspect of [390/844,1,1.2,16/9,21/9]) {
  camera.aspect=aspect;
  for (const title of [false,true]) {
    const {position,target,fov}=title ? festival.titleShot(aspect) : festival.finaleShot(aspect);
    camera.position.copy(position); camera.lookAt(target);
    camera.fov=fov; camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    festival.update(.017,{title,finale:!title});
    const projected=position.clone().addScaledVector(u.moon.value,125).project(camera);
    assert.ok(Math.abs(projected.x)<.7 && projected.y>.22 && projected.y<.81,'DJ Dal is framed');
    if(!title) assert.ok(Math.abs(projected.x)<.01 && projected.y>.15,'clear karaoke HUD');
    assert.equal(world.raycast(position,u.moon.value,110),null,'DJ Dal visible above the facades');
  }
}
const dims=sparks.geometry.attributes.position.count;
for(let i=0;i<1800;i++){
  if(i%72===0) festival.burst(world.spawn.position,.9);
  festival.update(1/60,{beat:i%30===0 ? 1 : .3,energy:.63,finale:true});
  if(i%120===0) {
    assert.equal(sparks.geometry.attributes.position.count,dims);
    assert.ok(sparks.visible);
    assert.ok(lamps.every(l=>l.visible));
  }
}
assert.ok(u.song.value>.5);
assert.ok(u.wishes.value>6.9);
const time=u.clockTime.value, bass=u.bass.value;
festival.update(0,{beat:0,energy:0,finale:true});
assert.equal(u.clockTime.value,time);
assert.equal(u.bass.value,bass);
festival.update(.017,{reduced:true,beat:1,energy:1,finale:true});
assert.equal(u.bass.value,0);
assert.equal(u.song.value,0);
assert.equal(sparks.visible,false);
const generation=sparks.geometry.attributes.position.version;
festival.burst(player.activePosition,1);
assert.equal(sparks.geometry.attributes.position.version,generation);
festival.update(3);
assert.equal(sparks.visible,false);
festival.burst(player.activePosition,.75);
assert.ok(sparks.visible);
festival.update(3);
assert.equal(sparks.visible,false);
for (const attr of Object.values(sparks.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
assert.equal(world.bvh,bvh);
assert.equal(world.collision,collision);
festival.dispose();
festival.dispose();
assert.equal(disposed,resources.size);
assert.equal(scene.fog,fog);
assert.equal(scene.background,background);
assert.equal(scene.children.includes(root),false);
assert.equal(renderer.toneMappingExposure,.92);
assert.equal(sun.intensity,1.6);
assert.equal(hemi.intensity,1.8);
assert.equal(truck.heroFill.intensity,7);
assert.equal(truck.heroFill.color.getHex(),0xffe5dc);
assert.ok(truck.heroFill.position.equals(new THREE.Vector3()));
for (const [mesh,[g,m]] of meshes) {
  assert.equal(mesh.geometry,g);
  assert.equal(mesh.material,m);
}
world.dispose();
console.log('PASS midnight lighting, moon sightlines, karaoke, pause, reduced motion and cleanup', {
  spans:circuit.spans, lanterns:lanterns.geometry.instanceCount, trees, groundCover:brush.count-trees, sparkBudget:dims, disposed,
});
