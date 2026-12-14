import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Three original Blender templates, batched by material for nearby gameplay.
export async function loadCourierGearKit(manager, baseUrl = '/') {
  const path = name => `${baseUrl}${baseUrl.endsWith('/') ? '' : '/'}assets/world/${name}`;
  const [gltf, response] = await Promise.all([
    new GLTFLoader(manager).loadAsync(path('courier-gear-kit.glb')),
    fetch(path('courier-gear-kit.json')),
  ]);
  if (!response.ok) throw new Error(`Courier gear metadata: ${response.status}`);
  const metadata = await response.json(), models = {}, geometries = [], materials = [];
  gltf.scene.updateMatrixWorld(true);
  for (const id of ['tray', 'umbrella', 'tow']) {
    const source = gltf.scene.getObjectByName(metadata.templates[id].node);
    if (!source) throw new Error(`Courier gear missing ${id}`);
    const buckets = new Map(), model = new THREE.Group(); model.name = `Courier gear / ${id}`;
    source.traverse(object => {
      if (!object.isMesh) return;
      if (Array.isArray(object.material)) throw new Error(`Unexpected grouped gear primitive: ${object.name}`);
      const indexed = object.geometry.clone().applyMatrix4(object.matrixWorld);
      const geometry = indexed.index ? indexed.toNonIndexed() : indexed;
      if (geometry !== indexed) indexed.dispose();
      for (const key of Object.keys(geometry.attributes)) if (!['position', 'normal'].includes(key)) geometry.deleteAttribute(key);
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      geometry.clearGroups();
      if (!buckets.has(object.material)) buckets.set(object.material, []);
      buckets.get(object.material).push(geometry);
    });
    for (const [sourceMaterial, parts] of buckets) {
      const geometry = mergeGeometries(parts), material = sourceMaterial.clone();
      parts.forEach(part => part.dispose());
      if (!geometry) throw new Error(`Courier gear merge failed: ${id}`);
      material.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true;
      model.add(mesh); geometries.push(geometry); materials.push(material);
    }
    models[id] = model;
  }
  const originalGeometries = new Set(), originalMaterials = new Set();
  gltf.scene.traverse(object => { if (object.isMesh) { originalGeometries.add(object.geometry); [].concat(object.material).forEach(m => originalMaterials.add(m)); } });
  originalGeometries.forEach(g => g.dispose()); originalMaterials.forEach(m => m.dispose());
  return { models, metadata, dispose() { geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); } };
}
