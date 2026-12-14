import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCheeseArt} from '../../src/midnight/cheese-art.js';

const root=new THREE.Group(),art=createCheeseArt(root);
assert.equal(root.children.length,1);
const [mesh]=root.children,g=mesh.geometry,{position:p,normal:n}=g.attributes;
assert(!mesh.visible && !g.drawRange.count);
const a=new THREE.Vector3(13,9,-40),b=a.clone().add(new THREE.Vector3(4,0,0));
const chain=[a,b],dt=1/60;
const pos=i=>new THREE.Vector3().fromBufferAttribute(p,i);
function validate() {
  assert(mesh.visible && g.drawRange.count>0 && g.drawRange.count<=g.index.count);
  for(let i=0;i<p.count*g.drawRange.count/g.index.count;i++) {
    assert(Number.isFinite(pos(i).length()));
    assert(Math.abs(new THREE.Vector3().fromBufferAttribute(n,i).length()-1)<1e-5);
  }
}
const mid=11*8;
function sample(length){
  b.x=a.x+length;
  art.update(dt,chain,true);
  validate();
  const center=pos(mid).lerp(pos(mid+4),.5);
  const sag=a.y-center.y,width=pos(mid).distanceTo(pos(mid+4));
  assert(pos(0).distanceTo(a)<1e-5 && pos(22*8).distanceTo(b)<1e-5);
  return {sag,width};
}
const slack=sample(3.3),taut=sample(8);
assert(slack.sag>taut.sag && slack.width>taut.width);
assert(slack.sag<.35 && taut.sag>.01);
const reduced=p.array.slice();
for(let i=0;i<60;i++)art.update(dt,chain,true);
assert.deepEqual(p.array,reduced,'no idle motion in reduced mode');
art.update(dt,chain,false);
const start=p.array.slice();
art.update(0,chain,false);
assert.deepEqual(p.array,start,'paused');
art.update(dt,chain,false);
assert.notDeepEqual(p.array,start);
const straight=pos(mid);
for(const point of chain)point.z+=.34;
art.update(dt,chain,false);
const lag=straight.z+.34-pos(mid).z;
assert(lag>.01 && lag<.17,'middle lags accelerating endpoints');
assert(pos(0).distanceTo(a)<.0001);
console.log('PASS anchored pull responds to tension, motion, pause and reduced settings',{slack,taut,lag});

const links=[a,...Array.from({length:5},(_,i)=>a.clone().add(new THREE.Vector3(4*i,4,2*i)))];
const count=g.drawRange.count;
const original=links.map(v=>v.clone());
art.update(dt,links);
assert.deepEqual(links,original);
assert.equal(g.drawRange.count,5*count);
validate();
const begin=performance.now();
for(let i=0;i<1500;i++) {
  for(let j=1;j<=5;j++) {
    links[j].set(13+Math.sin(.13*i+j)*2,11+Math.cos(.11*i+2*j)*2,-40-2.55*j);
  }
  art.update(dt,links);
}
const us=(performance.now()-begin)*1000/1500;
validate();
assert.equal(g.drawRange.count,g.index.count);
assert.deepEqual([g.groups.length,g.attributes.position===p,g.attributes.normal===n],[0,true,true]);
for(const d of [0,.081,.1,.51,1,13,26]){
  b.copy(a);b.y+=d;
  art.update(.08,[a,b,a,a,b]);
  if(d)validate();
  else assert(!mesh.visible);
}
art.update(0,[]);
let previous;
for(let i=0;i<900;i++){
  const t=i*.007;
  b.set(4*Math.sin(t),4*Math.cos(t),0).add(a);
  art.update(dt,chain);
  const fork=pos(8*34);
  if(previous)assert(fork.distanceTo(previous)<.06,'no jump at the top of a vertical orbit');
  previous=fork;
}
art.update(0,[]);
assert(!mesh.visible && g.drawRange.count===0);
let disposals=0;
for(const resource of [mesh.material,g])resource.addEventListener('dispose',()=>disposals++);
art.dispose();art.dispose();art.update(dt,links);
assert.equal(disposals,2);
assert.equal(root.children.length,0);
console.log('PASS five pulls in one draw, fixed buffers, folded/vertical links, release and disposal',
  {triangles:g.index.count/3,vertices:p.count,usFullChain:Math.round(us)});
