import * as THREE from 'three';

// The loaded pocha settles with ~.52 m of ray extension. The art asset is
// modelled in its parked stance, with just 7 cm of clearance in the arches.
// Move the shell and dash as one. The native wheel pivots stay at tire contact.
export function seatDriver({truck,interior,cameraRig,bori}) {
  const ride=.452;
  // Wheels are children of the imported scene alongside the body. The
  // body's own matrix includes the GLB quantization scale.
  for(const child of truck.group.children) {
    if(child!==truck.body.parent)child.position.y-=ride;
  }
  truck.body.position.y-=ride;
  cameraRig.setEye(interior.eye.clone().add(new THREE.Vector3(0,-ride,0)));

  // Reuse Bori's exact geometry and joints. The exterior mesh has a solid
  // bulkhead in front of the cockpit eye. Fit the visible upper body in the
  // actual glass recess and keep the driver out of first person.
  const driver=bori.rig.jacket.clone();
  driver.name='보리 · driver';
  driver.getObjectByName('case').removeFromParent();
  driver.position.set(.29,-.99-ride,1.39);
  driver.scale.setScalar(.87);
  // The parked-truck cutaway modifies the cab shader, never the walk rig.
  const material=driver.material.clone();
  driver.traverse(o=>{o.castShadow=false;if(o.isMesh)o.material=material;});
  const helmet=driver.getObjectByName('helmet'),eyes=driver.getObjectByName('eyes');
  const hands=['L','R'].map(id=>{
    const arm=driver.getObjectByName('arm'+id);
    arm.rotation.x=-1.12;
    arm.getObjectByName('mitt'+id).rotation.x=-.25;
    return arm;
  });
  truck.group.add(driver);
  let clock=0;
  return function update(dt,driving,steer,beat,reduced){
    driver.visible=driving && truck.body.visible;
    if(!driving)return;
    clock+=dt;
    const pulse=reduced?0:beat;
    helmet.rotation.set(.04+pulse*.12,steer*.84+(reduced?0:Math.sin(clock*1.75)*.13),steer*-.14);
    eyes.scale.y=reduced?1:THREE.MathUtils.clamp(Math.abs(clock%3.2-1.8)*14,.06,1);
    driver.rotation.z=-steer*.12;
    hands[0].rotation.x=-1.12+steer*.44;
    hands[1].rotation.x=-1.12-steer*.44;
  };
}
