// These are authored uses of the existing forecourts, not mapped public paths.
// Every anchor follows a shop placement or district frame when the map changes.
import * as THREE from 'three';
import { districtPoint } from './rural-valley.js';

export function createMokpoActivityLayout({ placements, districts, metadata, courtY }) {
  const pickup = placements.find(p => p.key === 'mokpo-pickup/patchwork-pocha');
  const harbor = districts.find(d => d.id === pickup?.districtId);
  const upper = districts.find(d => d.id === 'mokpo-upper');
  if (!pickup || !harbor || !upper) throw new Error('Mokpo activities need both authored forecourts');
  const u = new THREE.Vector3(Math.cos(pickup.angle), 0, -Math.sin(pickup.angle));
  const n = new THREE.Vector3(Math.sin(pickup.angle), 0, Math.cos(pickup.angle));
  const at = (d, along, offset) => {
    const p = districtPoint(d, along, offset); p.y = courtY(d, p.x, p.z); return p;
  };
  // Match the two existing pots in mokpo-neighborhood-art.js exactly.
  const planters = [-1, 1].map((side, i) => {
    const x = side * (pickup.footprint[0] / 2 - .55);
    if (Math.abs(x - metadata[pickup.id].entry.center[0]) < 1.8) throw new Error('Activity pot overlaps delivery door');
    const point = new THREE.Vector3(pickup.x, pickup.y, pickup.z).addScaledVector(u, x).addScaledVector(n, 6.4);
    point.y = courtY(harbor, point.x, point.z) + .03;
    // Approach beside the existing display crate/sign rather than through it.
    return { id: `mokpo/water-${i + 1}`, point, approach: point.clone().addScaledVector(n, 1.4).addScaledVector(u, side * .9), front: n.clone() };
  });
  const route = [[-11, 9], [-5.5, 11.25], [0, 12], [5.5, 11.25], [11, 9]].map(([a, o]) => at(upper, a, o));
  const bounds = new THREE.Box3().setFromPoints(route).expandByScalar(2);
  return {
    authored: true, districtIds: [harbor.id, upper.id], planters,
    toss: { id: 'mokpo/alley-toss', districtId: harbor.id,
      home: at(harbor, 10.2, 21.5), launch: at(harbor, 10.2, 19.8),
      target: at(harbor, 10.2, 25.6), radius: 1.65,
      resetPoint: at(harbor, 12.1, 18.2),
      direction: new THREE.Vector3(-Math.cos(harbor.heading) * harbor.side, 0, Math.sin(harbor.heading) * harbor.side),
      // Native prop-only proxies for the existing stone court boundary.
      boundary: [
        { point: at(harbor, 10.4, harbor.depth - .6), size: [8.2, .64, .35], angle: harbor.heading - Math.PI / 2 },
        { point: at(harbor, harbor.halfLength - .5, (harbor.buildingDistance + 1 + harbor.depth - .6) / 2), size: [.35, .64, harbor.depth - harbor.buildingDistance - 1.6], angle: harbor.heading - Math.PI / 2 },
      ],
    },
    lookout: { id: 'mokpo/harbor-view', route, checkpoints: [route[0], route[2], route[4]].map(p => p.toArray()),
      discoveryBounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
      length: route.slice(1).reduce((sum, p, i) => sum + p.distanceTo(route[i]), 0),
      view: route[2].clone(), districtId: upper.id },
  };
}
