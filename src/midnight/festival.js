import * as THREE from 'three';
import { addSupperMoon } from './festival-sky.js';
import { addLanterns, festivalCircuit, lightStreet } from './festival-lights.js';
import { addFireworks } from './festival-sparks.js';
import { addHills } from './festival-hills.js';
import { addHarbor } from './festival-harbor.js';
import { addShower } from './shower.js';

const up = new THREE.Vector3(0,1,0);
function frontage(world, id) {
  const lot=world.placements.find(p=>p.districtId===id);
  const u=new THREE.Vector3(Math.cos(lot.angle),0,-Math.sin(lot.angle));
  const n=new THREE.Vector3(Math.sin(lot.angle),0,Math.cos(lot.angle));
  return {
    width:lot.footprint[0],
    at:(x,y,z)=>new THREE.Vector3(lot.x,lot.y+y,lot.z).addScaledVector(u,x).addScaledVector(n,z),
  };
}

// Match the existing Night Shift livery on the sushi truck's rear number plate.
// Mesh-space measurements use the same normalized GLB as pocha-makeover.js.
function plateDecal(truck) {
  if (!truck.makeover?.graphics || !globalThis.document) return ()=>{};
  const plate=document.createElement('canvas');
  if(!plate.getContext) return ()=>{};
  plate.width=512;
  plate.height=224;
  const c=plate.getContext('2d');
  c.fillStyle='#133c3d';
  c.fillRect(0,0,512,224);
  c.strokeStyle='#ffd162';
  c.lineWidth=8;
  c.strokeRect(10,10,492,204);
  c.fillStyle='#fff2cf';
  c.font='900 154px "Malgun Gothic",sans-serif';
  c.textAlign='center';
  c.textBaseline='middle';
  c.fillText('목포 02',256,115,460);
  const map=new THREE.CanvasTexture(plate);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const decal=new THREE.Mesh(new THREE.PlaneGeometry(.556,.249),new THREE.MeshBasicMaterial({map,toneMapped:false}));
  decal.name='목포 · rear plate decal';
  decal.rotation.y=Math.PI;
  decal.position.set(-.251,-1.766,-2.48);
  truck.makeover.graphics.add(decal);
  const signs=new Map();
  truck.makeover.graphics.traverse(o=>{
    const m=o.material;
    if(m?.isMeshStandardMaterial && m.map && !signs.has(m)) {
      signs.set(m,{emissiveMap:m.emissiveMap,emissive:m.emissive,emissiveIntensity:m.emissiveIntensity});
      m.emissiveMap=m.map;
      m.emissive=new THREE.Color('#fff3cf');
      m.emissiveIntensity=.53;
      m.needsUpdate=true;
    }
  });
  return ()=>{
    for(const [material,original] of signs) {
      Object.assign(material,original);
      material.needsUpdate=true;
    }
    decal.removeFromParent();
    decal.geometry.dispose();
    decal.material.dispose();
    map.dispose();
  };
}

// These are camera frames only. Moving the camera for the title and karaoke
// never moves the courier, food, truck or the interaction site.
function festivalShots(world,camera) {
  const pocha=frontage(world,'mokpo-pickup'), hotteok=frontage(world,'mokpo-upper');
  function titleShot(aspect=camera.aspect) {
    if(aspect<1.1) return {
      position:pocha.at(6,.92,21), target:pocha.at(-.78,.51,10.19), fov:69, aspect,
    };
    const fov=THREE.MathUtils.radToDeg(2*Math.atan(.532*Math.max(1,1.42/aspect)));
    return {
      position:pocha.at(4.8,1.7,19.25), target:pocha.at(-3,3.78,12.02), fov, aspect,
    };
  }
  function finaleShot(aspect=camera.aspect) {
    return {
      position:hotteok.at(8,8.8,21), target:hotteok.at(4,13.37,3.5), fov:52, aspect,
    };
  }
  function moonInFrame(shot,x,y,size) {
    const forward=shot.target.clone().sub(shot.position).normalize();
    const right=forward.clone().cross(up).normalize(), north=right.clone().cross(forward);
    const k=Math.tan(shot.fov*Math.PI/360);
    const dir=forward.addScaledVector(right,k*shot.aspect*x).addScaledVector(north,k*y);
    return {radius:size*k/dir.length(),direction:dir.normalize()};
  }
  let currentAspect, menu, karaoke;
  function moonInShot(title) {
    if(camera.aspect!==currentAspect) {
      currentAspect=camera.aspect;
      menu=currentAspect<1.1 ? moonInFrame(titleShot(),Math.max(-.607,-.274/currentAspect),.691,.136)
        : moonInFrame(titleShot(),.032/currentAspect,.622,.19);
      karaoke=moonInFrame(finaleShot(),0,.33,.32);
    }
    return title ? menu : karaoke;
  }
  return {titleShot,finaleShot,moonInShot,shops:[pocha,hotteok]};
}

export function createFestival({world,scene,physics,player,camera,renderer,truck,sun,hemi}) {
  const group=new THREE.Group();
  group.name='목포 야시장 · lantern festival';
  scene.add(group);
  const before={
    fog:scene.fog, background:scene.background, exposure:renderer.toneMappingExposure,
    sun:sun.color.clone(), sky:hemi.color.clone(), ground:hemi.groundColor.clone(),
    fill:truck.heroFill.clone(),
    lights:[sun,hemi,...truck.headlights,truck.heroFill].map(l=>[l,l.intensity]),
  };
  scene.background=new THREE.Color('#725283');
  scene.fog=new THREE.FogExp2('#725283',.0061);
  renderer.toneMappingExposure=1.15;
  hemi.color.set('#bac5ff');
  hemi.groundColor.set('#dd8193');
  hemi.intensity=1.39;
  sun.color.set('#ffceb5');
  sun.intensity=1.10;
  truck.heroFill.position.set(-3.8,.9,-3.7);
  truck.heroFill.color.set('#9cedff');
  truck.heroFill.distance=8;
  truck.heroFill.intensity=20;
  // The camera cutaway dithers the truck in the colour pass only. The
  // sun's depth pass still sees a solid van unless we suspend its casters.
  // Keep the light rig intact and leave non-casting cab parts alone.
  const suspended=[];
  let hidden=false;
  function cutTruck(cut) {
    for(const lamp of truck.headlights)lamp.intensity=79*(1-cut);
    const hide=cut>.5;
    if(hidden===hide || !truck.group)return;
    hidden=hide;
    if(hide)truck.group.traverse(o=>{
      if(o.isMesh && o.castShadow){suspended.push(o);o.castShadow=false;}
    });
    else {
      for(const mesh of suspended)mesh.castShadow=true;
      suspended.length=0;
    }
    // Photo mode holds the sun map still until the camera crosses the cab.
    if(renderer.shadowMap?.enabled)renderer.shadowMap.needsUpdate=true;
  }

  const {titleShot,finaleShot,moonInShot,shops}=festivalShots(world,camera);
  const harborZ=world.spawn.position.z;
  const coastZ=world.index.points.reduce((z,p)=>Math.max(z,p.z),harborZ);
  const u={
    downpour:{value:0},tiger:{value:0},cut:{value:0},
    clockTime:{value:0}, song:{value:0}, bass:{value:0}, motion:{value:1},
    moon:{value:new THREE.Vector3()}, moonSize:{value:.106}, feast:{value:0}, pixels:{value:1},
    pocha:{value:new THREE.Vector3()},heading:{value:new THREE.Vector2()},glow:{value:1},wishes:{value:1},
  };
  const removePlate=plateDecal(truck), axis=new THREE.Vector3();
  const circuit=festivalCircuit(world.index.points);
  const shower=addShower(group,u);
  const restore=lightStreet(world,circuit,u);
  const restoreHarbor=addHarbor(world,u);
  addSupperMoon(group,u);
  const restoreHills=addHills(group,world,circuit,u);
  const lamps=addLanterns(group,circuit,shops,u);
  const fireworks=addFireworks(group,u,finaleShot);
  let disposed=false, reply=0;
  function burst(position,power=1) {
    if(disposed || !u.motion.value) return;
    if(u.feast.value) reply=1;
    fireworks.burst(position,power);
  }
  function update(dt,{title=false,beat=0,energy=0,finale=false,reduced=false,stamps=0,low=false,tiger=0,cut=0}={}) {
    if(disposed) return;
    u.tiger.value=tiger;
    u.cut.value=cut;
    cutTruck(cut);
    const wet=physics.wetness>.5;
    shower(wet,reduced,low);
    scene.fog.density=wet?.0085:.0061;
    sun.intensity=wet?.84:1.10;
    hemi.intensity=wet?1.19:1.39;
    u.clockTime.value+=dt;
    u.motion.value=reduced ? 0 : 1;
    u.feast.value=finale ? 1 : 0;
    // Gentle peak follower keeps the mouth singing without flashing the sky.
    if(!finale || reduced) reply=0;
    beat=Math.max(beat,reply);
    reply*=Math.exp(-dt*3);
    u.bass.value=reduced ? 0 : THREE.MathUtils.damp(u.bass.value,beat,beat>u.bass.value?19:6,dt);
    u.song.value=reduced ? 0 : THREE.MathUtils.damp(u.song.value,energy,6,dt);
    const wishes=finale ? 7 : title ? 3 : Math.min(7,1+stamps);
    u.wishes.value=reduced ? wishes : THREE.MathUtils.damp(u.wishes.value,wishes,1.8,dt);
    if(title || finale) {
      const {direction,radius}=moonInShot(title);
      u.moon.value.copy(direction);
      u.moonSize.value=radius;
    } else {
      // DJ Dal peeks over the town and rises clear of the illuminated bridge
      // as you descend to the coast. The road approach sets the cue, not jumps.
      const tide=THREE.MathUtils.smoothstep((player.activePosition ?? physics.position).z,harborZ,coastZ);
      u.moon.value.set(-.715+.132*tide,.109+.122*tide,.884).normalize();
      u.moonSize.value=.075+.002*Math.min(8,stamps)+.028*tide;
    }
    u.pixels.value=renderer.domElement.height*.5/Math.tan(camera.fov*Math.PI/360);
    axis.set(0,0,1).applyQuaternion(physics.quaternion);
    u.heading.value.set(axis.x,axis.z).normalize();
    u.pocha.value.set(-.25,-2.36,-.19).applyQuaternion(physics.quaternion).add(physics.meshPosition);
    u.glow.value=.27+.4*u.bass.value;
    lamps(player.activePosition ?? physics.position);
    fireworks.update(finale);
  }
  function dispose() {
    if(disposed) return;
    disposed=true;
    group.removeFromParent();
    group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    restoreHarbor();
    restore();
    restoreHills();
    removePlate();
    scene.background=before.background;
    scene.fog=before.fog;
    renderer.toneMappingExposure=before.exposure;
    sun.color.copy(before.sun);
    hemi.color.copy(before.sky);
    hemi.groundColor.copy(before.ground);
    truck.heroFill.copy(before.fill);
    cutTruck(0);
    for(const [light,intensity] of before.lights) light.intensity=intensity;
  }
  update(0);
  return {update,burst,titleShot,finaleShot,cut:u.cut,dispose};
}
