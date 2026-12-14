import * as THREE from 'three';

// Bori's existing glove includes a thumb, cuff and the lower sleeve. Its
// unposed palm centre is measured from the elbow pivot, in metres.
const PALM = new THREE.Vector3(0,-.227,.032);
const UP = new THREE.Vector3(0,1,0);
const RIM = .185;

export function createMitts({interior,bori}) {
  const wheel = interior.group.getObjectByName('steering_wheel');
  const neutral = wheel.quaternion.clone().normalize();
  const inverseRest = neutral.clone().invert();
  const mount = new THREE.Group();
  mount.name = 'Bori · steering';
  mount.visible = false;
  wheel.add(mount);

  // Truck cutaway patches every cab material. Keep that effect off the
  // on-foot jacket, which otherwise shares its shader with the gloves.
  const material=bori.rig.mittL.material.clone();
  function copy(id) {
    const part = bori.rig[id].clone(false);
    part.material=material;
    part.name = 'driver-'+id;
    part.castShadow = part.receiveShadow = part.frustumCulled = false;
    part.scale.setScalar(.56);
    mount.add(part);
    return part;
  }
  const hands = [[1,'L'],[-1,'R']].map(([sign,side])=>({
    sign, mitt:copy('mitt'+side), arm:copy('arm'+side),
    shoulder:new THREE.Vector3(sign*.31,-.295,-.435),
  }));

  const inverse = new THREE.Quaternion(), turn = new THREE.Quaternion();
  const sleeveRoll = new THREE.Quaternion().setFromAxisAngle(UP,Math.PI/2);
  const basis = new THREE.Matrix4();
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const contact = new THREE.Vector3(), offset = new THREE.Vector3();

  function update(dt,{cockpit,reduced}) {
    mount.visible = cockpit && interior.group.visible;
    if (!mount.visible) return;
    // The animated hub rotates about its local Y axis. Follow the rim closely
    // around centre and let it slide through the grip near full lock, keeping
    // each wrist on its own side of the dash.
    inverse.copy(wheel.quaternion).normalize().invert();
    turn.copy(inverseRest).multiply(wheel.quaternion);
    const angle = 2*Math.atan2(turn.y,turn.w);
    const range = reduced ? .27 : .40;
    const travel = range*Math.tanh(angle/range);
    for (const {sign,mitt,arm,shoulder} of hands) {
      const arc = sign*1.04-travel;
      contact.set(RIM*Math.sin(arc),-.005,-RIM*Math.cos(arc)).applyQuaternion(neutral);
      // Use the real sleeve axis from the driver to the contact point. Local
      // minus Y points along the arm and plus Z keeps the thumb uppermost.
      y.subVectors(shoulder,contact);
      const length = y.length();
      y.normalize();
      x.crossVectors(y,UP).normalize();
      z.crossVectors(x,y);
      basis.makeBasis(x,y,z);
      mitt.quaternion.setFromRotationMatrix(basis).premultiply(inverse);
      offset.copy(PALM).multiply(mitt.scale).applyQuaternion(mitt.quaternion);
      mitt.position.copy(contact).applyQuaternion(inverse).sub(offset);
      arm.quaternion.copy(mitt.quaternion).multiply(sleeveRoll);
      arm.scale.y = (length-.227*mitt.scale.y)/.18;
      arm.position.copy(shoulder).addScaledVector(z,-.014).applyQuaternion(inverse);
    }
  }
  return {update};
}
