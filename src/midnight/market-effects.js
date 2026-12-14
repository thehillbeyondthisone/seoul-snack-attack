import * as THREE from 'three';

const TURQUOISE = '#76ffeb', GOLD = '#ffce45', PINK = '#ff4084';
const CAPACITY = 240;

// Short impact captions. Keep the Korean sound effects in the
// scene, where a hit can be heard even with the entire mix turned down.
function soundWord(word, color) {
  const canvas = globalThis.document?.createElement?.('canvas');
  if (!canvas?.getContext) return null;
  canvas.width = 384; canvas.height = 192;
  const c = canvas.getContext('2d');
  c.translate(190, 95);
  c.transform(1, -.1, -.14, 1, 0, 0);
  c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '1000 113px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  c.strokeStyle = '#2e1332'; c.lineWidth = 22; c.strokeText(word, 0, 7);
  c.strokeStyle = '#fff5c9'; c.lineWidth = 14; c.strokeText(word, 0, 0);
  c.strokeStyle = '#2e1332'; c.lineWidth = 7; c.strokeText(word, 0, 0);
  c.fillStyle = color; c.fillText(word, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, toneMapped: false, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.visible = false;
  return sprite;
}

export function marketEffects(group) {
  const root = new THREE.Group(); root.name = 'Supper bell · sparkles'; group.add(root);
  const FX = { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false };
  const captions = {
    truck: soundWord('쾅!', GOLD), foot: soundWord('뻥!', TURQUOISE),
    chain: soundWord('펑!', '#ff7dab'), bell: soundWord('딩동!', GOLD),
    pop: soundWord('톡!', '#ff7450'),
  };
  for (const s of Object.values(captions)) if (s) root.add(s);
  const waveRings = [0, 1].map(i => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(i ? .989 : .955, 1, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial(FX));
    ring.visible = false;
    root.add(ring); return ring;
  });
  const orbit = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ ...FX, opacity: .74 }));
  const rays = new THREE.BufferAttribute(new Float32Array(12 * 6), 3);
  orbit.geometry.setAttribute('position', rays);
  orbit.frustumCulled = false; orbit.visible = false; root.add(orbit);
  const flecks = new THREE.InstancedMesh(new THREE.PlaneGeometry(.11, .31),
    new THREE.MeshBasicMaterial({ ...FX, opacity: .96 }), CAPACITY);
  flecks.frustumCulled = false;
  flecks.count = 0;
  root.add(flecks);
  const bits = Array.from({ length: CAPACITY }, () => ({
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color(), life: 0,
  }));
  const transform = new THREE.Object3D(), waveAt = new THREE.Vector3();
  let next = 0, waveAge = 1, waveRadius = 0, waveTint = GOLD, time = 0;
  function text(id, point) {
    const sprite = captions[id];
    if (!sprite || (sprite.visible && sprite.userData.age < .38)) return;
    sprite.userData.age = 0;
    sprite.visible = true;
    sprite.position.copy(point);
    sprite.position.y += id === 'bell' ? 3.55 : 2.3;
    sprite.material.rotation = id === 'chain' ? -.18 : .09;
  }
  function burst(point, color, source) {
    const count = source === 'chain' ? 13 : source === 'pop' ? 36 : 20;
    const palette = source === 'pop' ? [color, '#de3a2b', '#80ef62', color, '#fff49a']
      : [color, '#fff9ca', TURQUOISE, color, GOLD, PINK];
    for (let j = 0; j < count; j++) {
      const bit = bits[next];
      next = (next + 1) % CAPACITY;
      const a = 2.39996 * j + time, speed = 2.5 + j % 5;
      bit.pos.copy(point);
      bit.vel.set(Math.cos(a) * speed, 4 + (j * 17) % 7, Math.sin(a) * speed);
      bit.life = .55 + .065 * (j % 8);
      bit.color.set(palette[j % palette.length]);
    }
    if (source !== 'bell') text(source, point);
  }
  function wave(point, radius, charged, feast) {
    waveAt.copy(point);
    waveAge = 0;
    waveRadius = radius;
    waveTint = feast ? PINK : charged ? GOLD : TURQUOISE;
    text('bell', point);
  }
  function cancel() { orbit.visible = false; }
  function reset() {
    cancel();
    for (const bit of bits) bit.life = 0;
    flecks.count = 0;
    for (const ring of waveRings) ring.visible = false;
    for (const s of Object.values(captions)) if (s) s.visible = false;
    waveAge = 1;
  }
  function update(dt, origin, charge, captured, feast, reduced) {
    time += dt;
    waveAge += dt;
    orbit.visible = captured.length > 0 && !reduced;
    if (orbit.visible) {
      orbit.material.color.set(feast ? PINK : charge < .5 ? TURQUOISE : GOLD);
      captured.forEach((p, i) => {
        rays.setXYZ(2 * i, origin.x, origin.y + 1.1, origin.z);
        rays.setXYZ(2 * i + 1, p.center.x, p.center.y, p.center.z);
      });
      rays.needsUpdate = true;
      orbit.geometry.setDrawRange(0, captured.length * 2);
    }
    for (let i = 0; i < 2; i++) {
      const ring = waveRings[i], t = (waveAge - i * .085) / .49;
      ring.visible = charge > 0 || (t >= 0 && t <= 1);
      if (!ring.visible) continue;
      if (charge > 0) {
        ring.position.copy(origin);
        ring.scale.setScalar(3.8 + 1.2 * charge + (reduced ? 0 : Math.sin(time * 9 + i * Math.PI) * .55));
        ring.material.opacity = .84;
        ring.material.color.set(feast ? PINK : charge < .5 ? TURQUOISE : GOLD);
      } else {
        ring.position.copy(waveAt);
        ring.scale.setScalar(reduced ? 4.5 : waveRadius * (1 - (1 - t) ** 2));
        ring.material.opacity = .94 * (1 - t);
        ring.material.color.set(i ? '#fffeda' : waveTint);
      }
      ring.position.y += i * .24;
    }
    for (const s of Object.values(captions)) {
      if (!s?.visible) continue;
      const age = s.userData.age += dt;
      if (age >= .76) { s.visible = false; continue; }
      const scale = reduced ? 1.48 : (1 + .16 * Math.sin(Math.min(1, age * 6) * Math.PI)) * 1.48;
      if (!reduced) s.position.y += dt * 2.6;
      s.material.opacity = Math.min(1, (.76 - age) * 4);
      s.scale.set(2 * scale, scale, 1);
    }
    let count = 0;
    for (let i = 0; i < bits.length; i++) {
      const bit = bits[i];
      if (bit.life <= 0) continue;
      if (reduced) { bit.life = 0; continue; }
      bit.life = Math.max(0, bit.life - dt);
      bit.vel.y -= dt * 15;
      bit.pos.addScaledVector(bit.vel, dt);
      transform.position.copy(bit.pos);
      transform.rotation.set(time * 9 + i, i * .34 - time * 8, time * 5);
      transform.scale.setScalar(Math.min(1, bit.life * 5));
      transform.updateMatrix();
      flecks.setMatrixAt(count, transform.matrix);
      flecks.setColorAt(count++, bit.color);
    }
    flecks.count = count;
    if (count) {
      flecks.instanceMatrix.needsUpdate = true;
      flecks.instanceColor.needsUpdate = true;
    }
  }
  function dispose() {
    root.removeFromParent();
    root.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (!o.isSprite) o.geometry?.dispose();
      o.material?.map?.dispose(); o.material?.dispose();
    });
  }
  return { burst, wave, update, cancel, reset, dispose };
}
