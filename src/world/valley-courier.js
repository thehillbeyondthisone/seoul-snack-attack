// Native PlayerCharacter/capsule-collision expects tiled collision. The valley
// is one world-space BVH, represented by one identity tile with its real bounds.
import * as THREE from 'three';

export function adaptValleyForCourier(world) {
  if (!world.bvh) world.bvh = world.collision?.boundsTree;
  if (!world.bvh || !world.collision) throw new Error('Valley courier requires the world collision BVH');
  world.collision.computeBoundingBox();
  const identity = new THREE.Matrix4();
  world.grid = { count: 1, matrices: [identity], inverses: [identity.clone()],
    cellBounds: [world.collision.boundingBox.clone()] };
  return world;
}

/** Refresh after a scenery collision rebuild; no captured/stale BVH reference. */
export const refreshCourierCollision = adaptValleyForCourier;
