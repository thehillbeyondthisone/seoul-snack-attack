import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { terrainSampler, routeIndex, ribbonGeometry } from './geodata-study.js';
import { REVIEW_COMPONENTS } from './building-assembly.js';
import { studySurface } from '../vehicle/rural-profile.js';
import { createRiverMarketTerraceLayout, createRiverMarketTerraceGeometry, createRiverMarketTerraceTerrain, riverMarketTerraceFacade } from './river-market-terrace.js';

const clamp = THREE.MathUtils.clamp;
const smooth = (v) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
export function districtFrame(d, x, z) {
  const dx = x - d.center[0], dz = z - d.center[2];
  return { along: dx * Math.sin(d.heading) + dz * Math.cos(d.heading), offset: (-dx * Math.cos(d.heading) + dz * Math.sin(d.heading)) * d.side };
}
export function districtPoint(d, along, offset, y = d.center[1]) {
  return new THREE.Vector3(d.center[0] + Math.sin(d.heading) * along - Math.cos(d.heading) * offset * d.side, y, d.center[2] + Math.cos(d.heading) * along + Math.sin(d.heading) * offset * d.side);
}
function bayWidth(along, d) { return Math.max(0, 1 - (along / d.halfLength) ** 2) ** 2; }

// Metadata boxes are rotated as geometry, never as unchanged AABB extents.
export function valleyBuildingGeometry(valley, metadata) {
  const parts = [], entrances = [];
  for (const lot of valley.placements) {
    const meta = metadata[lot.id]; if (!meta) throw new Error(`Missing valley building metadata: ${lot.id}`);
    const matrix = new THREE.Matrix4().makeRotationY(lot.angle).setPosition(lot.x, lot.y, lot.z);
    for (const box of meta.collision) {
      if (REVIEW_COMPONENTS[lot.id].collision.includes(box.name)) continue;
      parts.push(new THREE.BoxGeometry(...box.size).translate(...box.center).applyMatrix4(matrix));
    }
    for (const m of meta.collisionMeshes ?? []) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions.flat(), 3)); g.setIndex(m.indices); g.applyMatrix4(matrix); parts.push(g);
    }
    entrances.push({ id: lot.key, asset: lot.id, districtId: lot.districtId, position: new THREE.Vector3(...meta.entry.center).applyMatrix4(matrix).toArray(), front: [Math.sin(lot.angle), 0, Math.cos(lot.angle)] });
  }
  return { parts, entrances };
}

export async function loadValleyBuildings(manager, valley, baseUrl = '') {
  const ids = [...new Set(valley.placements.map(p => p.id))], metadata = {}, group = new THREE.Group();
  group.name = 'Three small roadside districts';
  const districtGroups = Object.fromEntries(valley.districts.map(d => { const g = new THREE.Group(); g.name = d.name; group.add(g); return [d.id,g]; }));
  const assets = await Promise.all(ids.map(async id => {
    const [gltf, response] = await Promise.all([new GLTFLoader(manager).loadAsync(`${baseUrl}assets/world/${id}.glb`), fetch(`${baseUrl}assets/world/${id}.json`)]);
    if (!response.ok) throw new Error(`Valley metadata ${id}: HTTP ${response.status}`);
    metadata[id] = await response.json(); gltf.scene.updateMatrixWorld(true); return {id, gltf};
  }));
  const textures = new Map();
  for (const {id, gltf} of assets) {
    const lots = valley.placements.filter(p => p.id === id), transforms = lots.map(p => new THREE.Matrix4().makeRotationY(p.angle).setPosition(p.x, p.y, p.z));
    let removed = 0;
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      if (REVIEW_COMPONENTS[id].nodes.includes(o.name.replaceAll('_', ' '))) { removed++; return; }
      for (const m of [].concat(o.material)) for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
        const t = m[slot]; if (!t) continue;
        const key = [m.name, slot, t.image?.width, t.image?.height, t.name, t.colorSpace, t.channel].join(':');
        if (textures.has(key)) m[slot] = textures.get(key); else textures.set(key, t);
      }
      // Nine hero buildings share geometry/materials, with district-sized
      // culling bounds. A single instance batch spanning 3 km kept every
      // facade alive even when only one small court was in view.
      for (let i=0;i<lots.length;i++) { const mesh = new THREE.Mesh(o.geometry,o.material); mesh.name = `${lots[i].key}/${o.name}`; mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(transforms[i],o.matrixWorld);districtGroups[lots[i].districtId].add(mesh); }
    });
    if (removed !== REVIEW_COMPONENTS[id].nodes.length) throw new Error(`Valley review-street manifest mismatch: ${id}`);
  }
  group.userData.districtGroups = districtGroups;
  return {group, metadata};
}

export function createRuralValleyWorld(data, { buildings, metadata, terrainCell = 24, scenery = true, surfaceTextures = null, terrace = false, terraceRampMetadata } = {}) {
  const {route, districts, placements} = data.valley, index = routeIndex(route), sample = terrainSampler(data), group = new THREE.Group(), parts = [];
  const terraceLayout = terrace ? createRiverMarketTerraceLayout(data, { rampMetadata: terraceRampMetadata }) : null;
  group.name = 'Yangpyeong · river and hill circuit';
  const surfaceMaterials = [], surfaceMaps = new Set();
  for(const id of ['asphalt','gravel','grass'])for(const map of ['map','normal','rough'])if(surfaceTextures?.[id]?.[map])surfaceMaps.add(surfaceTextures[id][map]);
  function mesh(name, g, color, solid = true) {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .95, side: THREE.DoubleSide })); m.name = name; group.add(m); if (solid) parts.push(g); return m;
  }
  function detail(m, family) {
    if(!surfaceTextures) return m;
    const uv=new Float32Array(m.geometry.attributes.position.count*2), p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/surfaceTextures[family].tileM;uv[i*2+1]=p.getZ(i)/surfaceTextures[family].tileM;}
    m.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    surfaceMaterials.push({material:m.material,family,baseColor:m.material.color.clone()});
    return m;
  }
  function setSurfaceDetail(on) {
    for(const {material,family,baseColor} of surfaceMaterials){
      const maps=surfaceTextures[family];material.color.copy(baseColor);
      if(on)material.color.multiplyScalar(1/maps.meanLinear);
      material.map=on?maps.map:null;material.normalMap=on?maps.normal:null;material.roughnessMap=on?maps.rough:null;
      material.normalScale.setScalar(family==='asphalt'?.6:family==='gravel'?.8:.45);
      material.needsUpdate=true;
    }
  }
  function roadHeight(x, z) {
    const q = index.nearest(x, z); return q;
  }
  function benchHeight(x, z) {
    const raw = sample(x, z), q = roadHeight(x, z), blend = 1 - smooth((q.distance - 28) / 70);
    let h = blend > 0 ? raw + (q.y - .4 - raw) * blend : raw;
    for (const d of districts) {
      const f = districtFrame(d, x, z), width = bayWidth(f.along, d), outer = 7 + 58 * width;
      if (width < .01 || f.offset < 7 || f.offset > outer + 35) continue;
      const padY = q.distance < 60 ? THREE.MathUtils.lerp(q.y, d.center[1], smooth((f.offset - 7) / 23)) : d.center[1];
      const influence = (1 - smooth((f.offset - outer) / 35)) * smooth((f.offset - 7) / 5);
      h += (padY - .12 - h) * influence;
    }
    // A flat terrace must never lift the coarse terrain mesh through the
    // curved road. Keep interpolation guards under the explicit road/court.
    if (q.distance < 32) h = Math.min(h, q.y - .45);
    for (const d of districts) if (Math.abs(q.index - d.index) < 28 && q.distance < 76) h = Math.min(h, q.y - .5, d.center[1] - .5);
    return h;
  }
  const e = data.extent, cols = Math.ceil(e.width / terrainCell) + 1, rows = Math.ceil(e.depth / terrainCell) + 1;
  const terraceTerrain = terraceLayout ? createRiverMarketTerraceTerrain(terraceLayout, { extent: e, cols, rows, baseHeight: benchHeight }) : null;
  const pos = new Float32Array(cols * rows * 3), colors = new Float32Array(cols * rows * 3), waterVertices = new Uint8Array(cols*rows), triangles = [];
  const low = new THREE.Color('#8caa72'), high = new THREE.Color('#446c4e'), water = new THREE.Color('#427f8d'), color = new THREE.Color();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = e.minX + i / (cols - 1) * e.width, z = e.minZ + j / (rows - 1) * e.depth, raw = sample(x, z), at = (j * cols + i) * 3;
    pos.set([x, benchHeight(x, z), z], at);
    waterVertices[j*cols+i]=Math.abs(raw-24.5)<.02?1:0;
    color.copy(Math.abs(raw - 24.5) < .02 ? water : low).lerp(high, clamp((raw - 35) / 440, 0, .9)); colors.set([color.r, color.g, color.b], at);
    if (i && j && !terraceTerrain?.replacesQuad(i, j)) { const k = j * cols + i; triangles.push(k - cols - 1, k - 1, k - cols, k - cols, k - 1, k); }
  }
  const ground = new THREE.BufferGeometry(); ground.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ground.setAttribute('color', new THREE.BufferAttribute(colors, 3)); ground.setIndex(triangles); ground.computeVertexNormals();
  const terrainMesh=mesh('Real DSM with explicit road and district benches', ground, '#ffffff');terrainMesh.material.vertexColors=true;
  detail(terrainMesh,'grass');
  if (terraceTerrain) {
    const positions = terraceTerrain.geometry.attributes.position, colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const raw = sample(positions.getX(i), positions.getZ(i));
      color.copy(Math.abs(raw - 24.5) < .02 ? water : low).lerp(high, clamp((raw - 35) / 440, 0, .9));
      colors.set([color.r, color.g, color.b], i * 3);
    }
    terraceTerrain.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const fine = mesh('Terrace source terrain · replaced coarse patch', terraceTerrain.geometry, '#ffffff');
    fine.material.vertexColors = true; detail(fine, 'grass');
  }
  if(surfaceTextures){
    // One extra draw keeps the source's flat water proxy free of grass grain
    // and grass normals. Positions and collision triangles stay identical.
    const land=[],water=[];
    for(let i=0;i<triangles.length;i+=3){const tri=triangles.slice(i,i+3);(tri.every(v=>waterVertices[v])?water:land).push(...tri);}
    ground.setIndex([...land,...water]);ground.clearGroups();ground.addGroup(0,land.length,0);ground.addGroup(land.length,water.length,1);
    const waterMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.95,side:THREE.DoubleSide});
    terrainMesh.material=[terrainMesh.material,waterMaterial];
  }
  const road = ribbonGeometry(index.points, -7, 7);
  detail(mesh('Uninterrupted 14 m through road', road, '#374347'),'asphalt');
  for (const side of [-1, 1]) {
    detail(mesh('Loose shoulder', ribbonGeometry(index.points, ...[side * 7, side * 10].sort((a,b) => a-b), -.035), '#a89d7c'),'gravel');
    detail(mesh('Sloping verge', ribbonGeometry(index.points, ...[side * 10, side * 28].sort((a,b) => a-b), o => -.035 - .365 * (Math.abs(o) - 10) / 18), '#8da271'),'grass');
    mesh('Road edge', ribbonGeometry(index.points, side * 6.6 - .06, side * 6.6 + .06, .017), '#eee6c7', false);
  }
  mesh('Centre line', ribbonGeometry(index.points, -.09, .09, .016), '#e3c373', false);
  // Closed ribbons use identical last/first vertices; no end cone or seam.
  const courts = [];
  for (const d of districts) {
    const vertices = [], indices = [], paint = [], offsets = [7, 15, 23, 31, 39, 44, 52, 61];
    for (let j = 0; j <= 44; j++) {
      const along = (j - 22) * 5, width = bayWidth(along, d), at = d.index + j - 22;
      const center = index.points[at], prev = index.points[at-1], next = index.points[at+1], heading = Math.atan2(next.x-prev.x,next.z-prev.z);
      for (const offset of offsets) {
        const distance = 7 + (offset - 7) * width;
        const p = center.clone().add(new THREE.Vector3(-Math.cos(heading)*distance*d.side,0,Math.sin(heading)*distance*d.side));
        p.y = THREE.MathUtils.lerp(center.y, d.center[1], smooth((distance - 7) / 23)) + .025;
        vertices.push(...p.toArray()); const c = new THREE.Color(offset <= 39 ? '#555e5c' : '#aeaa91'); paint.push(c.r,c.g,c.b);
      }
      if (j) for (let k = 0; k < offsets.length - 1; k++) { const b = j * offsets.length + k, a = b - offsets.length; if (d.side < 0) indices.push(a,b,a+1,a+1,b,b+1); else indices.push(a,a+1,b,a+1,b+1,b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3)); g.setIndex(indices); g.computeVertexNormals();
    const court=mesh(d.name + ' · tapered pull-off and forecourt', g, '#ffffff');court.material.vertexColors=true;detail(court,'asphalt');courts.push({id:d.id, geometry:g});
    // Parking cues sit inside the bay, beyond the through carriageway.
    for (const along of [-24, -12, 0, 12, 24]) {
      const p = districtPoint(d, along, 32, d.center[1] + .045);
      const stripe = new THREE.PlaneGeometry(.12, 7).rotateX(-Math.PI / 2).rotateY(d.heading).translate(p.x,p.y,p.z); mesh('Court parking cue', stripe, '#ddd8b3', false);
    }
  }
  const buildingData = valleyBuildingGeometry(data.valley, metadata);
  const terraceGeometry = terraceLayout ? createRiverMarketTerraceGeometry(terraceLayout) : null;
  if (terraceGeometry) { group.add(terraceGeometry.group); parts.push(...terraceGeometry.collisionParts); }
  parts.push(...buildingData.parts); if (buildings) group.add(buildings);
  const flattened = parts.map(g => { const p = g.index ? g.toNonIndexed() : g.clone(); for (const key of Object.keys(p.attributes)) if (key !== 'position') p.deleteAttribute(key); return p; });
  let collision = mergeGeometries(flattened), bvh = new MeshBVH(collision);
  const ray = new THREE.Ray(); flattened.forEach(g => g.dispose()); buildingData.parts.forEach(g => g.dispose());
  if (scenery) {
    const treeSites = [];
    for (let i = 0; i < index.points.length - 1; i += 9) for (const side of [-1, 1]) for (const offset of [67, 105, 160]) {
      const p = index.points[i], b = index.points[(i + 1) % (index.points.length - 1)], heading = Math.atan2(b.x - p.x, b.z - p.z), wiggle = Math.sin(i * 9.731 + offset) * 9;
      const x = p.x - Math.cos(heading) * (offset + wiggle) * side, z = p.z + Math.sin(heading) * (offset + wiggle) * side;
      if (sample(x,z) < 36 || roadHeight(x,z).distance < 60 || districts.some(d => Math.hypot(x-d.center[0],z-d.center[2]) < 160)) continue;
      treeSites.push(new THREE.Vector3(x,benchHeight(x,z),z));
    }
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.35,4,5), new THREE.MeshStandardMaterial({color:'#665742',roughness:1}), treeSites.length);
    const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(3.8,10,7), new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1}), treeSites.length), matrix = new THREE.Matrix4();
    treeSites.forEach((p,i) => { const s = .8 + .4 * (Math.sin(i*7.37)*.5+.5); trunks.setMatrixAt(i,matrix.compose(p.clone().add(new THREE.Vector3(0,2*s,0)),new THREE.Quaternion(),new THREE.Vector3(s,s,s))); crowns.setMatrixAt(i,matrix.compose(p.clone().add(new THREE.Vector3(0,7*s,0)),new THREE.Quaternion(),new THREE.Vector3(s,s,s))); crowns.setColorAt(i,new THREE.Color('#52794c').lerp(new THREE.Color('#7b9357'),Math.sin(i*3.3)*.5+.5)); });
    trunks.computeBoundingSphere(); crowns.computeBoundingSphere(); group.add(trunks,crowns);
  }
  setSurfaceDetail(true);
  const world = {
    group, route, index, road, districts, placements, courts, entrances: buildingData.entrances, collision, bvh, killY: -100, benchHeight,
    setSurfaceDetail,
    addCollisionParts(extra) {
      if (!extra.length) return;
      const parts = [collision, ...extra].map(g => {const flat=g.index?g.toNonIndexed():g.clone();for(const name of Object.keys(flat.attributes))if(name!=='position')flat.deleteAttribute(name);return flat;});
      const merged=mergeGeometries(parts);parts.forEach(g=>g.dispose());collision.dispose();collision=merged;bvh=new MeshBVH(collision);world.collision=collision;world.bvh=bvh;
    },
    updateScenery(p,overview=false) { for(const d of districts) { const g=buildings?.userData.districtGroups[d.id]; if(g) g.visible=overview || Math.hypot(p.x-d.center[0],p.z-d.center[2])<700; } },
    spawn: {position:index.points[55].clone().add(new THREE.Vector3(0,2.5,0)), heading:index.nearest(index.points[55].x,index.points[55].z).heading},
    surfaceAt(p) {
      if (terraceLayout?.contains(p.x, p.z)) return studySurface(0);
      for (const d of districts) { const f = districtFrame(d,p.x,p.z); if (Math.abs(f.along) < d.halfLength && f.offset >= 7 && f.offset <= 7 + 32 * bayWidth(f.along,d)) return studySurface(0); }
      return studySurface(index.nearest(p.x,p.z).distance);
    },
    raycast(origin,dir,far=100) { ray.origin.copy(origin); ray.direction.copy(dir); return bvh.raycastFirst(ray,THREE.DoubleSide,0,far); },
    findGround(x,z) { return this.raycast(new THREE.Vector3(x,data.terrain.max+100,z),new THREE.Vector3(0,-1,0),data.terrain.max+300); },
    getSafeReset(p) { const q = index.nearest(p.x,p.z,true); return {position:new THREE.Vector3(q.x,q.y+2.5,q.z),heading:q.heading}; },
    districtSpawn(id) { const d = districts.find(d => d.id === id); if (!d) throw new Error(`Unknown district ${id}`); const p = districtPoint(d,0,23); p.y = this.findGround(p.x,p.z).point.y + 2.5; return {position:p,heading:Math.atan2(-Math.cos(d.heading)*d.side,Math.sin(d.heading)*d.side)}; },
    dispose() { collision.dispose(); const geometries = new Set(), materials = new Set(), textures = new Set(); group.traverse(o => { if (!o.isMesh) return; geometries.add(o.geometry); for (const m of [].concat(o.material)) { materials.add(m); for (const v of Object.values(m)) if (v?.isTexture) textures.add(v); } }); geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose()); textures.forEach(t=>{if(!surfaceMaps.has(t))t.dispose();});surfaceTextures?.dispose(); },
  };
  if (terraceLayout) { world.terraceLayout = terraceLayout; world.terrace = riverMarketTerraceFacade(terraceLayout, terraceGeometry); }
  return world;
}
