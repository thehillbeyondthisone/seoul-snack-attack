import * as THREE from 'three';

// An onggi starts the countdown for its neighbours in order down the road.
// Lids share their jar's native transform. The only animation added to it is
// the short pressure rattle and the jump of the lid when that pressure vents.
export function createFermentation(foods, sim, launch, onEvent) {
  const jars = foods.filter(p => p.dish.jar);
  const body = new THREE.Matrix4(), lid = new THREE.Matrix4(), local = new THREE.Matrix4();
  const scale = new THREE.Vector3(), tint = new THREE.Color(), direction = new THREE.Vector3();
  let next = 0, pops = 0, total = 0;
  function start(seed, source, time, combo) {
    if (time < next) return;
    const row = jars.filter(p => p !== seed && time - p.touched >= 3
      && p.center.distanceToSquared(p.rest) < 9);
    row.sort((a, b) => Math.abs(a.i - seed.i) - Math.abs(b.i - seed.i));
    next = time + 3;
    total = row.length + 1;
    seed.jump = time;
    row.forEach((p, index) => {
      p.due = time + .32 + index * .165;
      p.index = index + 1;
    });
    onEvent('ferment', { kind: seed.dish.kind, ko: seed.dish.ko, source, combo, count: total });
  }
  function fixed(time, origin) {
    for (const p of jars) {
      if (!p.due || time < p.due) continue;
      p.due = 0;
      if (p.center.distanceToSquared(origin) > 43 ** 2) continue;
      p.jump = time;
      direction.subVectors(p.center, origin).setY(0).normalize();
      const combo = launch(p, 'pop', direction);
      pops++;
      onEvent('pop', { kind: p.dish.kind, ko: p.dish.ko, combo, index: p.index, count: total });
    }
  }
  function update(time, reduced) {
    for (const p of jars) {
      const pressure = p.due ? Math.max(0, 1 - (p.due - time) / .58) : 0;
      const vent = p.jump ? Math.min(1, (time - p.jump) / .69) : 1;
      const f = reduced ? .35 : 1;
      const wobble = Math.sin(time * 39 + p.i) * pressure * f;
      const jump = 4 * vent * (1 - vent) * f;
      const bulge = (pressure * .16 + wobble * .055) * f;
      sim.getRenderMatrix(p.handle, body);
      body.scale(scale.set(1 + bulge, 1 - bulge * .3, 1 + bulge));
      p.mesh.setMatrixAt(p.instance, body);
      tint.setRGB(1 + pressure * 2.4, 1 + pressure * .45, 1);
      p.mesh.setColorAt(p.instance, tint);
      p.mesh.instanceMatrix.needsUpdate = true;
      p.mesh.instanceColor.needsUpdate = true;
      const pivot = p.dish.pivot;
      lid.copy(body).multiply(local.makeTranslation(0, pivot + Math.abs(wobble) * .21 + jump * 1.38, 0))
        .multiply(local.makeRotationZ(wobble * .18 + jump * .64))
        .multiply(local.makeTranslation(0, -pivot, 0));
      p.lid.setMatrixAt(p.instance, lid);
      p.lid.instanceMatrix.needsUpdate = true;
    }
  }
  function reset() {
    next = 0;
    for (const p of jars) p.due = p.jump = 0;
    update(0, false);
  }
  reset();
  return { start, fixed, update, reset, get pops() { return pops; } };
}
