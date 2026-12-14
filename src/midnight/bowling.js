import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PropWorld } from '../physics/prop-world.js';
import { CrateBowling } from '../game/crate-bowling.js';
import { harborBowlingLayout } from '../game/harbor-bowling-layout.js';
import { loadHarborBowlingDefs } from '../world/harbor-bowling-kit.js';
import { districtPoint } from '../world/rural-valley.js';
import { bowlingCourt } from './bowling-court.js';
import { t } from './language.js';

const Y = new THREE.Vector3(0, 1, 0);
const FACE = new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI / 2);

// The original Crate Club rules use local +X down the lane. Rotate the
// complete court (including ground queries) into the flat east side apron.
export function upperBowlingLayout(world) {
  const district = world.districts.find(d => d.id === 'mokpo-upper');
  const center = districtPoint(district, 9.2, district.buildingDistance - 4.7);
  center.y = world.courtY(district, center.x, center.z);
  const q = new THREE.Quaternion().setFromAxisAngle(Y, district.heading);
  const inverse = q.clone().invert();
  const local = p => p.clone().sub(center).applyQuaternion(inverse);
  const global = (x, z, y = 0) => new THREE.Vector3(x, y, z).applyQuaternion(q).add(center);
  const layout = harborBowlingLayout({ id: district.id, x: 0, z: 2, y: -.275 });
  layout.resetPoint = [-4.9, 3.25];
  layout.launchMaxX = -3.88;
  layout.launchMinX = -6.45;
  layout.halfWidth = 2.48;
  const start = global(-5.14, 0), heading = district.heading + Math.PI / 2;
  const origin = new THREE.Vector3(), direction = new THREE.Vector3();
  const ground = {
    raycast(p, d, limit) {
      origin.copy(p).applyQuaternion(q).add(center);
      direction.copy(d).applyQuaternion(q);
      const hit = world.raycast(origin, direction, limit);
      if (!hit) return null;
      hit.point.sub(center).applyQuaternion(inverse);
      hit.face.normal.applyQuaternion(inverse);
      return hit;
    },
  };
  return { layout, center, q, local, global, ground, start, heading };
}

export async function createBowling({ world, scene, physics, player, manager, baseUrl = '', best = 0, onResult = () => {} }) {
  const definitions = new Map();
  const prefix = baseUrl && !baseUrl.endsWith('/') ? baseUrl + '/' : baseUrl;
  await loadHarborBowlingDefs(new GLTFLoader(manager), definitions, p => prefix + p);
  const lane = upperBowlingLayout(world);
  const { layout, center, q, local, ground, start, heading } = lane;
  const group = new THREE.Group(); group.name = '나루 상자 볼링 · Moon Hotteok';
  group.position.copy(center); group.quaternion.copy(q); scene.add(group);
  const sim = new PropWorld({ world: ground, autoReturn: false, fullGroundContacts: true });
  // No truck proxy and no shared handles. An occupied lane closes until the
  // driver moves. Sleeping the court costs nothing while the courier explores.
  sim.setActivityCentres([new THREE.Vector3(0, 0, 18)]);
  const handles = [], meshes = new Map();
  function spawn(item) {
    const { size, mass } = definitions.get(item.key);
    const position = new THREE.Vector3(item.point[0], .04, item.point[1]);
    const handle = sim.add({ position, size, quaternion: FACE, mass, userData: item.id });
    handles.push(handle);
    return handle;
  }
  for (const key of ['pin', 'crate', 'sign']) {
    const def = definitions.get('harbor-bowling:' + key);
    const count = key === 'pin' ? 6 : key === 'crate' ? 2 : 1;
    const mesh = new THREE.InstancedMesh(def.geometry, def.material, count);
    mesh.name = 'Naru · ' + key; mesh.frustumCulled = false;
    for (const m of [].concat(def.material)) {
      m.emissive.copy(m.color).multiplyScalar(.24);
      m.side = THREE.DoubleSide;
    }
    meshes.set(key, mesh); group.add(mesh);
  }
  const sign = meshes.get('sign');
  sign.setMatrixAt(0, new THREE.Matrix4().makeRotationFromQuaternion(FACE)
    .setPosition(layout.resetPoint[0], .01, layout.resetPoint[1]));
  const pins = layout.pins.map(item => ({ handle: spawn(item), home: item.point }));
  const crates = layout.crates.map(spawn), getPose = handle => sim.getPose(handle);
  function resultLabel(label, score, throws) {
    if (!label) return label;
    return t(label, score === pins.length ? (throws === 1 ? '만선 스트라이크!' : '깔끔한 스페어!')
      : '생선들이 말없이 쳐다봐요…');
  }
  const game = new CrateBowling({ layout, pins, crates, onResult(result) {
    onResult({...result,label:resultLabel(result.label,result.score,result.throws)});
  } });
  game.best = Number.isInteger(best) && best >= 0 && best <= 6 ? best : 0;
  const art = bowlingCourt(group, layout);
  const matrix = new THREE.Matrix4(), pos = new THREE.Vector3(), truck = new THREE.Vector3();
  let aim = 0, age = 0, owns = false, holding = false, disposed = false, blocked = false, settle = 0;
  function sight(seconds) {
    const target = Math.sin(Math.max(0, seconds - .14) * 2.18 - .42) * (game.throws ? -1.48 : 1.48);
    // Brief center detent for both holds. Even at 30 fps there's time to
    // release on the turquoise sight, and still only the physical pins score.
    return Math.abs(target) < .18 ? 0 : target;
  }
  function sync() {
    handles.forEach((h, i) => {
      const m = meshes.get(i < 6 ? 'pin' : 'crate');
      sim.getRenderMatrix(h, matrix);
      m.setMatrixAt(i < 6 ? i : i - 6, matrix);
      m.instanceMatrix.needsUpdate = true;
    });
  }
  function locate() {
    pos.copy(local(player.position));
    truck.copy(local(physics.position));
    blocked = Math.abs(truck.y) < 5 && Math.abs(truck.z) < 5.45 && truck.x > -9 && truck.x < 10;
  }
  function inBox() {
    return player.mode === 'onFoot' && !player.isStunting && player.heldProp == null &&
      Math.abs(pos.y) < .65 && pos.x >= layout.launchMinX && pos.x <= layout.launchMaxX &&
      Math.abs(pos.z) <= layout.halfWidth;
  }
  function cancel() { owns = holding = false; age = aim = 0; }
  function reset() {
    if (disposed) return;
    cancel();
    settle = 0;
    sim.resetHandles(handles);
    game.reset(); sync();
  }
  function rerack() {
    if (disposed) return false;
    locate();
    if (!inBox()) return false;
    if (!blocked && game.state !== 'rolling') reset();
    return true;
  }
  function shoot() {
    const handle = crates[game.throws];
    if (!game.tryThrow(handle, pos, { getPose })) return;
    const pose = getPose(handle);
    // A meter-based release, aimed at a point on the head pin's plane.
    // Pin count comes solely from their poses after the resulting collisions.
    const velocity = new THREE.Vector3(2 - pose.position.x, 0, aim - pose.position.z);
    velocity.setLength(13).setY(2.6);
    sim.applyImpulse(handle, velocity.multiplyScalar(pose.mass));
  }
  function fixed(dt, pressed) {
    if (disposed || !Number.isFinite(dt) || dt <= 0) return false;
    const wasBlocked = blocked;
    locate();
    if (blocked && !wasBlocked) reset();
    const ready = inBox() && !blocked && game.state === 'ready';
    if (pressed && !holding) owns = ready;
    const consume = owns;
    if (owns) {
      if (!ready) age = -1;
      else if (age >= 0 && pressed) {
        age += dt;
        aim = sight(age);
      } else if (age >= 0) shoot();
      if (!pressed) cancel();
    }
    holding = !!pressed;
    if (game.state === 'rolling') {
      for (const pin of pins) sim.wake(pin.handle);
      sim.step(dt);
      game.step(dt, { getPose });
      if (game.state === 'result') settle = 3;
    } else if (settle > 0) {
      settle -= dt;
      sim.step(dt);
    }
    return consume;
  }
  function snapshot() {
    const near = !player.isDriving && player.position.distanceToSquared(start) < 14 ** 2;
    const atStart = inBox(), ready = atStart && !blocked && game.state === 'ready';
    const result = resultLabel(game.result, game.score, game.throws);
    const rerack = t('E / X to rerack', 'E / X 핀 다시 세우기');
    const hint = blocked ? t('Move the truck clear of the lane.', '레인에서 트럭을 빼 주세요.')
      : game.state === 'rolling' ? t('Fish in flight…', '생선 날아갑니다…')
      : !atStart ? t('Step into the yellow box beside the wood crates.', '나무 상자 옆 노란 칸에 서세요.')
      : game.state === 'result' ? result + '  ·  ' + rerack
      : game.state === 'dirty' ? rerack
      : owns ? t('Release the bell to bowl!', '종 버튼에서 손을 떼면 날아가요!')
      : t('Hold Q to aim · release to bowl · E / X rerack', 'Q 길게 눌러 조준 · 놓으면 투구 · E / X 핀 다시 세우기');
    return { near, inBox: atStart, ready, aiming: owns && age >= 0, blocked, aim: owns ? aim : sight(0),
      score: game.score, throws: game.throws, best: game.best, state: game.state,
      result, rounds: game.rounds, hint };
  }
  function update(dt, reduced = false, beat = 0) {
    if (disposed) return;
    const focus = player.isDriving ? physics.position : player.position;
    group.visible = focus.distanceToSquared(center) < 100 ** 2;
    if (!group.visible) return;
    for (const m of meshes.values()) m.visible = !blocked;
    sync(); art.update(dt, snapshot(), reduced, beat);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    for (const handle of handles) sim.remove(handle);
    art.dispose();
    for (const m of meshes.values()) {
      m.dispose(); m.geometry.dispose(); [].concat(m.material).forEach(mat => mat.dispose());
    }
  }
  locate(); update(0);
  return { fixed, update, snapshot, cancel, reset, rerack, dispose, heading, start, group };
}
