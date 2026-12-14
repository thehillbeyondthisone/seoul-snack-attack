import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { districtPoint } from '../world/rural-valley.js';
import { SINGERS } from './night.js';
import { applyLabels, labelUV, marketLabels } from './market-labels.js';

// The same four project-made dishes as the regular food shelf, now at parade
// scale. Keep the original silhouette. Bake the evening pigments once so the
// four dishes take four draws, plus two for the onggi and their moving lids.
const MENU = [
  { kind: 'banana-milk', ko: '바나나우유', span: 2.9, mass: 7, color: '#ffdd4a',
    paint: { banana_body: '#ffdf72', banana_band: '#ff4496', banana_cap: '#2fce9f' } },
  { kind: 'tteokbokki-cup', ko: '떡볶이', span: 2.12, mass: 10, color: '#ff6457',
    paint: { cup_paper: '#fc3c3f', gochujang_sauce: '#df2812', scallion: '#69df54' } },
  { kind: 'hotteok', ko: '호떡', span: 2.28, mass: 6, color: '#ff9731',
    paint: { hotteok_dough: '#ffc45d', hotteok_sugar: '#eb8126', hotteok_filling: '#994413', tray_grease: '#52d6ed' } },
  { kind: 'soondae-platter', ko: '순대', span: 2.36, mass: 9, color: '#4dffcb',
    paint: { platter_steel: '#53dbda', soondae_casing: '#742b56', danmuji: '#ffed1b', perilla: '#58e580' } },
];
const Y = new THREE.Vector3(0, 1, 0);
export const dishPaint=kind=>MENU.find(d=>d.kind===kind)?.paint ?? {};
const KIMCHI = { kind: 'midnight-kimchi', ko: '김치', span: 2.16, mass: 11, color: '#ff5332', jar: true, paint: {} };

function bakeDish(model, dish) {
  const parts = [], lid = [];
  model.updateMatrixWorld(true);
  const cap = dish.jar && model.getObjectByName('lid');
  if (dish.jar && !cap) throw Error('Onggi needs its lid pivot');
  const lidParts = new Set();
  if (cap) cap.traverse(o => lidParts.add(o));
  const box = new THREE.Box3().setFromObject(model, true);
  model.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const c = new THREE.Color(dish.paint[o.material.name] ?? o.material.color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!dish.jar) labelUV(g, o.material.name);
    (lidParts.has(o) ? lid : parts).push(g);
    o.geometry.dispose();
    o.material.dispose();
  });
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3()), scale = dish.span / Math.max(size.x, size.y, size.z);
  function join(list) {
    const geometry = mergeGeometries(list);
    list.forEach(g => g.dispose());
    geometry.translate(-center.x, -box.min.y, -center.z).scale(scale, scale, scale);
    geometry.computeBoundingBox();
    return geometry;
  }
  const pivot = cap ? (cap.getWorldPosition(new THREE.Vector3()).y - box.min.y) * scale : 0;
  return { ...dish, geometry: join(parts), lid: cap ? join(lid) : null, pivot, size: size.multiplyScalar(scale) };
}

export async function loadMarketMenu(manager, baseUrl) {
  const loader = new GLTFLoader(manager);
  const all = [...MENU, KIMCHI];
  const assets = await Promise.all(all.map(dish => loader.loadAsync(baseUrl +
    (dish.jar ? 'midnight/' : 'assets/food/') + dish.kind + '.glb')));
  return assets.map(({ scene }, i) => bakeDish(scene, all[i]));
}

export function marketLayout(world, menu) {
  const homes = [], locations = [];
  function place(point, heading, index) {
    const hit = world.findGround(point.x, point.z);
    if (!hit || Math.abs(hit.point.y - point.y) > .5 || Math.abs(hit.face.normal.y) < .92) {
      throw new Error('Midnight snack parade needs clear road support at dish ' + homes.length);
    }
    const normal = hit.face.normal.clone();
    if (normal.y < 0) normal.negate();
    const orientation = new THREE.Quaternion().setFromUnitVectors(Y, normal)
      .multiply(new THREE.Quaternion().setFromAxisAngle(Y, heading));
    const home = hit.point.clone().addScaledVector(normal, .044);
    homes.push({ home, orientation, dish: menu[index] });
  }
  // A milk bottle in the truck's path primes a chain of smaller dishes across
  // the apron. Both wings are visible around the tall roof in the chase view.
  const harbor = world.districts.find(d => d.id === 'mokpo-pickup');
  const hill = world.districts.find(d => d.id === 'mokpo-upper');
  const banquet = (d, along, offset, pattern) => {
    locations.push(districtPoint(d, along, offset));
    for (const [a, b, dish] of pattern) {
      const p = districtPoint(d, along + a, offset + b);
      p.y = world.courtY(d, p.x, p.z);
      place(p, d.heading, dish);
    }
  };
  banquet(harbor, 8.2, harbor.buildingDistance - 9, [
    [-1, 0, 0], [1, 2.7, 1], [3, 5.2, 0], [4.6, 1.7, 2],
    [1.7, -2.2, 3], [-1, -2.35, 1], [4.2, -2, 0],
  ]);
  banquet(hill, -9, hill.buildingDistance - 10, [
    [0, 0, 2], [1, -3, 0], [1, 3, 1], [-2.2, 2.4, 3], [-2.7, -1, 0],
  ]);

  // Follow the actual road arc (including its seam), with a clear lane on
  // alternating sides. Anchor in the 8 m carriageway, clear of gates and pots.
  const points = world.index.points;
  function roadside(k, offset, dish) {
    const tangent = points[k + 1].clone().sub(points[k - 1]).setY(0).normalize();
    const pos = points[k].clone().addScaledVector(new THREE.Vector3(-tangent.z, 0, tangent.x), offset);
    place(pos, Math.atan2(tangent.x, tangent.z) + Math.PI, dish);
  }
  const station = Math.round((points.length - 1) * SINGERS.find(s => s.id === 'kimchi').station);
  locations.push(points[station].clone());
  for (let j = -4; j <= 4; j++) roadside(station + 2 * j, j % 2 ? 2.95 : 1.05, MENU.length);
  let distance = 0, next = 14, row = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    distance += points[i - 1].distanceTo(p);
    if (distance < next) continue;
    next += 54;
    if (Math.abs(i - station) < 14 ||
      world.districts.some(d => Math.hypot(d.center[0] - p.x, d.center[2] - p.z) < 25)) continue;
    const side = row % 2 ? 1 : -1;
    locations.push(p.clone());
    for (const [di, lane, food] of [[-2, 2.55, 0], [0, .88, 1], [1, 3.48, 2], [2, .88, 3]]) {
      roadside(i + di, lane * side, (food + row) % MENU.length);
    }
    row++;
  }
  return { homes, locations };
}

export function createMarketMeshes(group, menu, placements) {
  const batches = [];
  const labels = marketLabels();
  for (const dish of menu) {
    const batch = placements.filter(p => p.dish === dish);
    const map = dish.jar ? null : labels;
    if (map) applyLabels(dish.geometry);
    const material = new THREE.MeshStandardMaterial({
      map, emissiveMap: map, vertexColors: true, roughness: .52,
      emissive: map ? '#5b4654' : '#341e23', emissiveIntensity: .85,
      side: dish.jar ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (map && !batches.length) material.addEventListener('dispose', () => map.dispose());
    const mesh = new THREE.InstancedMesh(dish.geometry, material, batch.length);
    mesh.name = '야식 · ' + dish.ko;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    batch.forEach((p, index) => { p.matrix = new THREE.Matrix4(); p.mesh = mesh; p.instance = index; });
    batches.push({ mesh, batch, jar: dish.jar });
    group.add(mesh);
    if (dish.lid) {
      const lid = new THREE.InstancedMesh(dish.lid, material.clone(), batch.length);
      lid.name = '야식 · 김칫독 뚜껑';
      lid.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      lid.frustumCulled = false;
      batch.forEach(p => { p.lid = lid; });
      group.add(lid);
    }
  }
  // Avoid submitting the whole 1.36 km parade to the GPU. Keep the single
  // close-knit jar row together so the lid slots always match the body slots.
  return position => {
    for (const { mesh, batch, jar } of batches) {
      if (jar) {
        mesh.visible = batch[0].lid.visible = batch.some(p => p.center.distanceToSquared(position) < 130 ** 2);
      } else {
        mesh.count = 0;
        for (const p of batch) if (p.center.distanceToSquared(position) < 130 ** 2) {
          mesh.setMatrixAt(mesh.count++, p.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
