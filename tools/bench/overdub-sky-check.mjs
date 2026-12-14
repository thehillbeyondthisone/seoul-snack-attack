import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OverdubSkyRibbon } from '../../src/world/overdub-sky-ribbon.js';

const scene = new THREE.Group();
const sharedTexture = new THREE.Texture();
const sky = new OverdubSkyRibbon(scene, sharedTexture);
const state = { active: true, remaining: 25, mode: 'full', ready: true, bass: .5 };
const step = (extra = {}, dt = 1 / 60) => sky.update(dt, { ...state, ...extra });
assert.equal(sky.mesh.visible, false);
assert.equal(sky.material.uniforms.visualizer.value, sharedTexture, 'one shared visualizer texture');
const points = sky.geometry.attributes.position;
for (let i = 0; i < points.count; i++) {
  assert.ok(points.getY(i) > 25, 'the entire band stays above the authored roofs');
  assert.ok(Number.isFinite(points.getX(i)) && Number.isFinite(points.getZ(i)));
}
assert.ok(sky.geometry.index.count / 3 <= 400, 'bounded geometry');
assert.equal(sky.material.depthWrite, false);
assert.equal(sky.material.depthTest, true, 'buildings can occlude the band');
step();
assert.ok(sky.mesh.visible && sky.material.uniforms.fade.value < .01, 'soft entrance');
step({}, 2);
assert.equal(sky.material.uniforms.fade.value, 1);
const frozen = sky.time;
step({ paused: true }, 10);
assert.equal(sky.time, frozen, 'pause freezes motion');
step({ remaining: 1.5 });
assert.equal(sky.material.uniforms.fade.value, .5, 'last three seconds fade away');
for (const extra of [{mode:'gentle'}, {mode:'off'}, {ready:false}, {suspended:true}, {active:false}]) {
  step();
  step({ ...extra, paused: true });
  assert.equal(sky.mesh.visible, false, 'mode, fallback, Dive and expiry hide even when paused');
  assert.equal(sky.material.uniforms.fade.value, 0);
}
step();
assert.ok(sky.material.uniforms.fade.value < .01, 'reactivation fades back in');
let disposed = 0, textureDisposed = false;
sky.geometry.addEventListener('dispose', () => disposed++);
sky.material.addEventListener('dispose', () => disposed++);
sharedTexture.addEventListener('dispose', () => { textureDisposed = true; });
sky.dispose();
assert.equal(scene.children.length, 0);
assert.equal(disposed, 2);
assert.equal(textureDisposed, false, 'disposing the sky preserves the road texture');
console.log('PASS skyline ribbon: shared texture, roof clearance, bounded geometry, fades, pause, modes, fallback, Dive, expiry and resource ownership');
