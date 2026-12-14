// Compare the reused GLB's retained vertices with the authored collision deck
// under the exact shear form used by the terrace's graded/banked surface.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { filterTerraceRampGeometry, terraceRampDeckError } from '../../src/world/terrace-ramp-visual.js';
import { createRiverMarketTerraceLayout } from '../../src/world/river-market-terrace.js';

const metadata = JSON.parse(fs.readFileSync('public/assets/world/harbor-loading-ramp.json'));
const layout = createRiverMarketTerraceLayout(JSON.parse(fs.readFileSync('public/data/yangpyeong-valley.json')),{rampMetadata:metadata});
const matrix = layout.rampMatrix;
const document = await new NodeIO().read('public/assets/world/harbor-loading-ramp.glb');
const group = new THREE.Group();
let sourceTriangles = 0, retainedTriangles = 0;
for (const node of document.getRoot().listNodes()) {
  const sourceMatrix = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
    const position = primitive.getAttribute('POSITION'), geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position.getArray(), 3));
    if (primitive.getIndices()) geometry.setIndex(Array.from(primitive.getIndices().getArray()));
    sourceTriangles += (geometry.index?.count ?? position.getCount()) / 3;
    const retained = filterTerraceRampGeometry(geometry, sourceMatrix); geometry.dispose();
    if (!retained) continue;
    retainedTriangles += retained.getAttribute('position').count / 3;
    assert.ok(retained.boundingBox.min.x >= -8.4, 'Air Mail sign and support vertices are removed from the bounds');
    assert.ok(retained.boundingBox.max.x < 1, 'retained geometry remains within the actual ramp shell');
    group.add(new THREE.Mesh(retained, new THREE.MeshBasicMaterial()));
  }
}
assert.ok(retainedTriangles > 0 && retainedTriangles < sourceTriangles, 'source sign geometry was omitted');
const error = terraceRampDeckError(group, metadata, matrix);
assert.ok(error < .00001, `all sidecar working-deck vertices survive the visual transform: ${error}`);
const deck = metadata.collisionMeshes.find(mesh => /working deck/i.test(mesh.name));
for (const [x, y, cross] of deck.positions) {
  const world = new THREE.Vector3(x, y, cross).applyMatrix4(matrix);
  const station = 68 + x;
  const expectedY = layout.baseSample(station, cross).y + y;
  assert.ok(Math.abs(world.y - expectedY) < .00001, 'visual and native grade/bank preserve the source working deck');
}
group.traverse(mesh => { if (mesh.isMesh) { mesh.geometry.dispose(); mesh.material.dispose(); } });
console.log(JSON.stringify({ pass: true, reusedAsset: 'harbor-loading-ramp', sourceTriangles, retainedTriangles,
  removedTriangles: sourceTriangles - retainedTriangles, maxWorldDeckVertexErrorM: error }));
