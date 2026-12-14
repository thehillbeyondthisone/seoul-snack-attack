// Reuse the existing MCP-authored ramp. Its merged Air Mail sign stays in the
// harbor; only triangles belonging to the loading ramp travel to the terrace.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function filterTerraceRampGeometry(source, sourceMatrix = new THREE.Matrix4()) {
  const baked = source.clone().applyMatrix4(sourceMatrix), positions = baked.getAttribute('position');
  const original = baked.index?.array ?? Array.from({ length: positions.count }, (_, i) => i);
  const kept = [], groups = baked.groups.length ? baked.groups : [{ start: 0, count: original.length, materialIndex: 0 }];
  const retainedGroups = [];
  for (const group of groups) {
    const start = kept.length;
    for (let i = group.start; i < group.start + group.count; i += 3) {
      const tri = [original[i], original[i + 1], original[i + 2]];
      if (tri.every(index => positions.getX(index) >= -8.4)) kept.push(...tri);
    }
    if (kept.length > start) retainedGroups.push({ start, count: kept.length - start, materialIndex: group.materialIndex });
  }
  if (!kept.length) { baked.dispose(); return null; }
  baked.setIndex(kept); baked.clearGroups(); retainedGroups.forEach(g => baked.addGroup(g.start, g.count, g.materialIndex));
  // Compact the attributes as well: discarded sign vertices must not enlarge
  // the bounds or survive as apparently retained source geometry.
  const result = baked.toNonIndexed(); baked.dispose();
  result.computeBoundingBox(); result.computeBoundingSphere(); return result;
}

function texturesOf(materials) {
  const textures = new Set();
  for (const material of materials) for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
  return textures;
}

export function terraceRampDeckError(group, metadata, rampMatrix) {
  const vertices = [], point = new THREE.Vector3();
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) vertices.push(new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(rampMatrix));
  });
  const deck = metadata.collisionMeshes?.find(mesh => /working deck/i.test(mesh.name));
  if (!deck || !vertices.length) throw new Error('Terrace ramp has no working deck to compare');
  let error = 0;
  for (const source of deck.positions) {
    point.fromArray(source).applyMatrix4(rampMatrix);
    let nearest = Infinity;
    for (const vertex of vertices) nearest = Math.min(nearest, point.distanceTo(vertex));
    error = Math.max(error, nearest);
  }
  return error;
}

export async function loadTerraceRampVisual(manager, terrace, baseUrl = '') {
  if (!terrace?.group || !terrace.layout?.rampMatrix?.isMatrix4) throw new Error('Terrace ramp visual needs the native ramp transform');
  const base = baseUrl && !baseUrl.endsWith('/') ? `${baseUrl}/` : baseUrl;
  const metadataPromise = terrace.rampMetadata ? Promise.resolve(terrace.rampMetadata)
    : fetch(`${base}assets/world/harbor-loading-ramp.json`).then(response => {
      if (!response.ok) throw new Error(`Terrace reused-ramp metadata: HTTP ${response.status}`);
      return response.json();
    });
  const [gltf, metadata] = await Promise.all([
    new GLTFLoader(manager).loadAsync(`${base}assets/world/harbor-loading-ramp.glb`), metadataPromise,
  ]);
  const group = new THREE.Group(); group.name = 'Terrace Jump · reused loading ramp';
  group.matrixAutoUpdate = false; group.matrix.copy(terrace.layout.rampMatrix); group.matrixWorldNeedsUpdate = true;
  const sourceGeometries = new Set(), allMaterials = new Set(), usedMaterials = new Set();
  gltf.scene.updateMatrixWorld(true);
  let sourceTriangles = 0, keptTriangles = 0, disposed = false;
  gltf.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    sourceGeometries.add(mesh.geometry); for (const material of [].concat(mesh.material)) allMaterials.add(material);
  });
  const allTextures = texturesOf(allMaterials);
  try {
    gltf.scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      sourceTriangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
      const geometry = filterTerraceRampGeometry(mesh.geometry, mesh.matrixWorld); if (!geometry) return;
      const visual = new THREE.Mesh(geometry, mesh.material);
      visual.name = 'Reused terrace ramp deck and shell'; visual.receiveShadow = true;
      group.add(visual); keptTriangles += geometry.getAttribute('position').count / 3;
      for (const material of [].concat(mesh.material)) usedMaterials.add(material);
    });
    const deckErrorM = terraceRampDeckError(group, metadata, terrace.layout.rampMatrix);
    if (deckErrorM > .0001) throw new Error(`Terrace visual/native working deck mismatch: ${deckErrorM} m`);
    const usedTextures = texturesOf(usedMaterials);
    for (const material of allMaterials) if (!usedMaterials.has(material)) material.dispose();
    for (const texture of allTextures) if (!usedTextures.has(texture)) texture.dispose();
    group.userData.reusedAsset = 'harbor-loading-ramp';
    group.userData.deckErrorM = deckErrorM;
    terrace.group.add(group); if (terrace.rampFallbackGroup) terrace.rampFallbackGroup.visible = false;
    const stats = { sourceTriangles, keptTriangles, removedTriangles: sourceTriangles - keptTriangles, deckErrorM };
    return { group, stats, dispose() {
      if (disposed) return; disposed = true;
      group.removeFromParent(); group.traverse(mesh => { if (mesh.isMesh) mesh.geometry.dispose(); });
      usedMaterials.forEach(material => material.dispose()); usedTextures.forEach(texture => texture.dispose());
    } };
  } catch (error) {
    group.traverse(mesh => { if (mesh.isMesh) mesh.geometry.dispose(); });
    allMaterials.forEach(material => material.dispose()); allTextures.forEach(texture => texture.dispose());
    throw error;
  } finally { sourceGeometries.forEach(geometry => geometry.dispose()); }
}
