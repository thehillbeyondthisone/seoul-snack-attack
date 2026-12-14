import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OverdubVisuals } from '../../src/world/overdub-visuals.js';

// Real scene resources and lifecycle; only the browser canvas/audio producer
// are replaced. Shader appearance is checked separately in the live browser.
globalThis.document = { createElement: () => ({ width: 0, height: 0 }) };
const scene = new THREE.Scene();
const visuals = new OverdubVisuals({ scene, city: { metadata: { stuntFixture: {} } }, soundtrack: {} });
const state = { active: true, remaining: 25, mode: 'full', position: new THREE.Vector3() };
const step = (extra = {}, dt = 1 / 60) => visuals.update(dt, { ...state, ...extra });
const geometry = visuals.roadFilm.geometry;
const uv = geometry.attributes.uv;
const lastU = uv.getX(uv.count - 1);
assert.equal(lastU % 2, 0, 'mirrored source image closes at the road seam');
const p = geometry.attributes.position;
assert.deepEqual([p.getX(0), p.getZ(0)], [p.getX(p.count - 2), p.getZ(p.count - 2)]);
assert.ok(visuals.skyRibbon.mesh.renderOrder < visuals.roadWash.renderOrder);
assert.ok(visuals.roadFilm.renderOrder < 0, 'road layers render before transparent route paint');

step();
assert.equal(visuals.roadFilm.visible, false, 'unavailable visualizer uses Gentle fallback');
assert.equal(visuals.roadWash.visible, false);
assert.equal(visuals.driftWake.group.visible, false);
assert.equal(visuals.skyRibbon.mesh.visible, false);

const renderTimes = [];
visuals.ready = true;
visuals.visualizer = { render: ({ elapsedTime }) => renderTimes.push(elapsedTime) };
visuals.frequency = new Uint8Array(256);
visuals.analyser = { getByteFrequencyData: array => array.fill(120) };
visuals.begin();
step();
assert.ok(visuals.roadFilm.visible);
assert.ok(visuals.roadFilm.material.uniforms.fade.value < .01, 'soft road entrance');
for (let i = 0; i < 120; i++) step();
assert.equal(visuals.roadFilm.material.uniforms.fade.value, 1);
assert.ok(renderTimes.length >= 59 && renderTimes.length <= 61, 'one 30 Hz image producer');
const time = visuals.motionTime, frames = visuals.frames, skyTime = visuals.skyRibbon.time;
step({ paused: true }, 60);
assert.equal(visuals.frames, frames);
assert.equal(visuals.motionTime, time);
assert.equal(visuals.skyRibbon.time, skyTime);
step(); step();
assert.ok(renderTimes.at(-1) <= .034, 'resume cannot consume the wall-clock pause');

step({ mode: 'gentle', paused: true });
assert.equal(visuals.roadFilm.visible, false, 'presentation changes apply while paused');
assert.equal(visuals.roadWash.visible, false);
assert.equal(visuals.skyRibbon.mesh.visible, false);
assert.equal(visuals.age, 0);
const gentleFrames = visuals.frames;
step({ mode: 'gentle' });
assert.equal(visuals.frames, gentleFrames, 'Gentle does no source rendering');
visuals.onLanding(state.position);
step({ mode: 'gentle' });
assert.ok(visuals.ring.visible && visuals.ring.material.opacity > 0, 'Gentle retains landing feedback');
step({ suspended: true, paused: true });
assert.equal(visuals.group.visible, false);
assert.equal(visuals.ring.visible, false, 'Dive discards pending landing feedback');
assert.equal(visuals.skyRibbon.mesh.visible, false);
step({ mode: 'off', paused: true });
assert.equal(visuals.group.visible, false);

visuals.begin();
step();
assert.ok(visuals.roadFilm.material.uniforms.fade.value < .01, 'repeat activation has a fresh entrance');
for (let i = 0; i < 60; i++) step();
step({ remaining: 1.5 });
assert.equal(visuals.roadFilm.material.uniforms.fade.value, .5);
step({ active: false, remaining: 0 });
assert.equal(visuals.group.visible, false);

visuals.visualizer.render = () => { throw new Error('fixture context loss'); };
const warn = console.warn;
console.warn = () => {};
try { step({}, .1); } finally { console.warn = warn; }
assert.equal(visuals.ready, false);
assert.equal(visuals.roadFilm.visible, false, 'render failure falls back in the same frame');
assert.equal(visuals.skyRibbon.mesh.visible, false);
assert.equal(visuals.driftWake.group.visible, false);
assert.equal(await visuals.prepare(), false, 'failed renderer stays in fallback without allocating another');
visuals.dispose();
assert.equal(scene.children.length, 0);
delete globalThis.document;
console.log('PASS Overdub composition: road seam/order, fades, pause, render cadence, mode changes, fallback, Dive, restart and disposal');
