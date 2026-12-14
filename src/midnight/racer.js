import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const {clamp, damp, smoothstep} = THREE.MathUtils;
const tau = Math.PI*2;

function contactShadow() {
  const geometry = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI/2);
  const rgba = new Float32Array(geometry.attributes.position.count*4);
  rgba[3] = .76;
  geometry.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  const shadow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
  }));
  shadow.scale.set(1.75, 1, 1.22);
  shadow.position.y = .042;
  return shadow;
}

function sesame(group) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({toneMapped:false}), 16);
  const colours = [0xffe48a, 0xffeed7, 0x5bfad8, 0xff7458].map(c => new THREE.Color(c));
  for (let i=0; i<mesh.count; i++) mesh.setColorAt(i, colours[i%4]);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.name = 'Toasted sesame';
  group.add(mesh);
  const seed = new THREE.Object3D();
  return (t, power) => {
    mesh.visible = power > .08;
    if (!mesh.visible) return;
    for (let i=0; i<mesh.count; i++) {
      const age = (t*2.45 + i*.618)%1;
      const height = (i%5)*.113+.19;
      seed.position.set((i%2 ? -1 : 1)*(1 + age*height*2), .12+height*4*age*(1-age), -.4-age*power*3.3);
      seed.rotation.set(i+age*7, age*6, i);
      seed.scale.set(.058,.035,.139).multiplyScalar(power*(1-age));
      seed.updateMatrix();
      mesh.setMatrixAt(i, seed.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export async function createRacer({scene, manager, baseUrl}) {
  const {scene:model} = await new GLTFLoader(manager).loadAsync(baseUrl + 'midnight/midnight-roll.glb');
  const group = new THREE.Group();
  group.name = 'Gimbap on tour';
  const shadow=contactShadow();
  group.add(model,shadow);
  scene.add(group);
  const part = id => model.getObjectByName('roll'+id);
  const drum = part('Drum'), eyes = part('Eyes'), tails = part('Tails'), sprout = part('Sprout');
  const radius = drum.position.y;
  const spray = sesame(group);
  let time = 0, pitch = 0;
  function hide() {
    group.visible = false;
    drum.rotation.x = pitch = time = 0;
  }
  hide();
  function update(dt, {position, heading, speed=0, reduced=false, beat=0, coast=0}) {
    // Derive grade from adjacent road contacts. Ignore spawn and warp deltas.
    const previous = group.position;
    if (group.visible && dt>0) {
      const run = (position.x-previous.x)*Math.sin(heading) + (position.z-previous.z)*Math.cos(heading);
      if (Math.abs(run)>.002 && Math.abs(run)<6)
        pitch = damp(pitch, clamp(-Math.atan((position.y-previous.y)/run), -.3, .3), 12, dt);
    }
    group.visible = true;
    group.position.copy(position);
    group.rotation.set(pitch, heading, 0, 'YXZ');
    // Positive rotation around the axle moves the contact patch toward -Z.
    drum.rotation.x = (drum.rotation.x + dt*speed/radius) % tau;
    time += dt;
    const power = reduced ? 0 : smoothstep(Math.abs(speed), 1.5, 15);
    const cheer = reduced ? 0 : Math.sin(Math.PI*Math.min(1,coast/1.25));
    const scale = reduced ? 1 : 1-smoothstep(coast,1.54,1.95);
    model.scale.setScalar(scale);
    shadow.scale.set(1.75*scale,1,1.22*scale);
    model.position.y=cheer*.35;
    model.rotation.z=cheer*.14*Math.sin(coast*13);
    const dance = reduced ? 0 : Math.sin(time*4)*.056 + beat*.09;
    eyes.scale.y = reduced ? 1 : clamp(Math.abs(time%2.93-1.2)*16, .07, 1);
    tails.rotation.z = dance + power*.27*Math.sin(time*17);
    tails.rotation.y = power*(-.58+.17*Math.cos(time*12));
    sprout.rotation.x = -power*(.39+.11*Math.cos(time*13));
    sprout.rotation.z = dance + power*.18*Math.sin(time*9)+cheer*.32;
    spray(time, Math.max(cheer,power)*scale);
  }
  return {group, update, hide};
}
