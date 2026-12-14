import * as THREE from 'three';
import { t, isKorean } from './language.js';

const GOLD = '#ffdc4b', CREAM = '#fff1cb', CYAN = '#52ecda', DARK = '#241932', RED = '#fc6255';
const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
function canvasMap(w, h, paint) {
  const canvas = globalThis.document?.createElement?.('canvas');
  if (!canvas?.getContext) return null;
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d');
  paint(c);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// A painted alley with a rubber stamp border. Looking down the lane, positive
// local Z is right, positive local X is away from the delivery frontage.
function lanePaint(c) {
  c.fillStyle = DARK; c.fillRect(0, 0, 512, 1280);
  c.fillStyle = CREAM; c.fillRect(5, 5, 502, 1270);
  c.fillStyle = '#175258'; c.fillRect(11, 11, 490, 1258);
  for (let i = 0; i < 15; i++) {
    c.fillStyle = i % 2 ? '#217177' : '#1e666d';
    c.fillRect(31 + i * 30, 20, 29, 979);
  }
  c.fillStyle = GOLD; c.fillRect(10, 1011, 492, 258);
  c.fillStyle = RED; c.fillRect(0, 1003, 512, 9);
  c.strokeStyle = CYAN; c.lineWidth = 3;
  c.beginPath(); c.arc(256, 329, 160, 0, 2*Math.PI); c.stroke();
  for (let i = -3; i <= 3; i++) {
    const x = 256 + i * 50, y = 646 + Math.abs(i) * 21;
    c.fillStyle = i === 0 ? GOLD : CYAN;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x+11, y+28); c.lineTo(x-11, y+28); c.fill();
  }
  for (const x of [19, 493]) for (let y = 34; y < 1000; y += 24) {
    c.fillStyle = y % 48 === 34 ? CYAN : CREAM;
    c.beginPath(); c.arc(x, y, 4, 0, 2*Math.PI); c.fill();
  }
  c.font = '900 53px "Malgun Gothic",sans-serif';
  c.textAlign = 'center'; c.fillStyle = CREAM; c.fillText('만선 기원', 256, 100);
  c.fillStyle = DARK; c.fillText('상자 볼링', 256, 1134);
  c.font = '900 35px sans-serif';
  c.fillText('NARU  /  CRATE CLUB', 256, 1197);
  c.fillStyle = GOLD;
  c.font = '900 36px sans-serif';
  c.fillText('1', 157, 973); c.fillText('2', 355, 973);
}

function scorePaint(c, s) {
  c.clearRect(0, 0, 768, 216);
  function block(color, pad) {
    c.fillStyle = color; c.beginPath();
    c.roundRect(pad, pad, 768 - 2 * pad, 216 - 2 * pad, 32 - pad);
    c.fill();
  }
  block(DARK, 0); block(GOLD, 6); block(DARK, 13);
  c.fillStyle = CREAM; c.font = '900 47px "Malgun Gothic", sans-serif'; c.textAlign = 'center';
  const title = s.blocked ? t('LANE CLOSED','레인 이용 중지') : s.state === 'result' && s.score === 6
    ? (s.throws === 1 ? t('STRIKE!   만선이다!','스트라이크!   만선이다!') : t('SPARE!   만선이다!','스페어!   만선이다!'))
    : t('나루   /   CRATE CLUB','나루   /   상자 볼링장');
  c.fillText(title, 384, 81);
  for (let i = 0; i < 6; i++) {
    c.save(); c.translate(101 + i * 88, 144);
    c.fillStyle = i < s.score ? GOLD : '#665577';
    c.beginPath(); c.ellipse(0, 0, 27, 17, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(19, 0); c.lineTo(36, -16); c.lineTo(36, 16); c.fill();
    c.fillStyle = DARK; c.beginPath(); c.arc(-14, -3, 4, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  c.fillStyle = CYAN; c.font = '900 65px sans-serif'; c.fillText(s.score + '/6', 632, 167);
}

export function bowlingCourt(group, layout) {
  const art = new THREE.Group(); art.name = 'Naru · paint and score'; group.add(art);
  const material = opts => new THREE.MeshBasicMaterial({ toneMapped: false, ...opts });
  const plane = (width, height, options) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material(options));
    art.add(mesh);
    return mesh;
  };
  const paint = canvasMap(512, 1280, lanePaint);
  const lane = plane(5.3, 13.2, { map: paint, transparent: true, opacity: .89, depthWrite: false });
  lane.position.set(0, .021, 0);
  lane.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2).multiply(flat);
  lane.renderOrder = 1;
  const screen = canvasMap(768, 216, () => {});
  const sign = plane(5.16, 1.45, { map: screen, transparent: true, depthWrite: false });
  sign.rotation.y = -Math.PI / 2;
  sign.position.set(5.5, 2.15, 0);
  // Mirror the moving sight just below the score, visible over the courier's
  // head even when the player's body occludes the dotted line on the ground.
  const ruler = new THREE.Group(); sign.add(ruler); ruler.position.y = -.84;
  function mark(x, w, h, z, color) {
    const block = plane(w, h, { color, transparent: true, depthWrite: false });
    ruler.add(block);
    block.position.set(x, 0, z);
    block.renderOrder = 4 + Math.round(z * 100);
    return block;
  }
  mark(0, 4.42, .26, 0, DARK);
  mark(0, 4.28, .046, .01, CREAM);
  mark(0, .51, .19, .02, CYAN);
  for (const side of [-1, 1]) mark(side * 2.1, .06, .19, .02, RED);
  const pointer = mark(0, .21, .21, .03, GOLD); pointer.rotation.z = Math.PI / 4;
  const aim = new THREE.Group(); art.add(aim);
  const tick = new THREE.Mesh(new THREE.CircleGeometry(.068, 14).rotateX(-Math.PI / 2),
    material({ color: GOLD, transparent: true, depthWrite: false }));
  for (let i = 1; i < 15; i++) {
    const dot = tick.clone();
    dot.renderOrder = 3; dot.position.x = i / 15; aim.add(dot);
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(.18, .255, 24).rotateX(-Math.PI / 2), tick.material);
  marker.renderOrder = 4; art.add(marker);
  let previous = '', time = 0;
  function update(dt, state, reduced, beat) {
    time += dt;
    const key = [state.score, state.throws, state.state, state.blocked, isKorean()].join('/');
    if (key !== previous && screen) {
      previous = key;
      scorePaint(screen.image.getContext('2d'), state);
      screen.needsUpdate = true;
    }
    sign.position.y = 2.15 + (reduced ? 0 : Math.sin(time * 2.1) * .06 + beat * .07);
    sign.scale.setScalar(reduced ? 1 : 1 + beat * .03);
    lane.material.opacity = state.blocked ? .28 : .89;
    aim.visible = marker.visible = ruler.visible = state.ready;
    if (!state.ready) return;
    pointer.position.x = state.aim * 1.4;
    pointer.material.color.set(state.aim === 0 ? DARK : GOLD);
    const [x, z] = layout.crates[state.throws].point;
    const dx = 2 - x, dz = state.aim - z;
    aim.position.set(x, .049, z);
    aim.rotation.y = -Math.atan2(dz, dx);
    const range = Math.hypot(dx, dz);
    for (let i = 0; i < aim.children.length; i++) aim.children[i].position.x = range * (i + 1) / 15;
    marker.position.set(2, .05, state.aim);
    marker.scale.setScalar(reduced ? 1 : 1 + Math.sin(time * 8) * .1);
    marker.material.color.set(state.aim === 0 ? CYAN : state.aiming ? GOLD : CREAM);
  }
  function dispose() {
    const geometries = new Set(), materials = new Set();
    art.traverse(o => { if (o.isMesh) { geometries.add(o.geometry); materials.add(o.material); } });
    geometries.forEach(g => g.dispose());
    materials.forEach(m => { m.map?.dispose(); m.dispose(); });
    art.removeFromParent();
  }
  return { update, dispose };
}
