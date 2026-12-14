// Driver's waypoints only. The pocha always sees the untouched Mokpo terrain.
import * as THREE from 'three';
import {routeIndex} from '../../src/world/geodata-study.js';
import {FLATS} from '../../src/midnight/shoal.js';

export const pastries=FLATS;

export function shoreLane(world) {
  const onRoad=i=>{
    const {x,z}=world.index.points[i];
    return [x,z];
  };
  const path=[
    onRoad(44),onRoad(34),onRoad(24),onRoad(15),
    [-68,473],[-48,483],[-16,492],[18,497],[42,506],[51,524],
    [44,540],[26,546],[-6,540],pastries[1],[-82,544],pastries[2],[-151,538],
    pastries[3],[-220,543],[-237,547],[-250,538],[-251,518],[-237,503],
    [-212,491],[-192,478],onRoad(60),onRoad(52),
  ];
  const spline=new THREE.CatmullRomCurve3(path.map(([x,z])=>new THREE.Vector3(x,0,z)),true);
  spline.arcLengthDivisions=1800;
  const lane=spline.getSpacedPoints(Math.ceil(spline.getLength()/1.9));
  for(const pt of lane)pt.y=world.findGround(pt.x,pt.z).point.y;
  return routeIndex({points:lane.map(pt=>pt.toArray())});
}
