import * as THREE from 'three';

const CAPACITY = 144;
const LIFE = 1.65;
const UP = new THREE.Vector3(0, 1, 0);
const CORNERS = [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]];

// Two bounded, world-space brush strokes. Tire contacts are read-only; no
// geometry is registered with collision and no physics or scoring is changed.
export class OverdubDriftWake {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.name = 'Overdub drift calligraphy';
    parent.add(this.group);
    this.time = 0;
    this.intensity = 0;
    this.forward = new THREE.Vector3();
    this.up = new THREE.Vector3();
    this.lastPosition = new THREE.Vector3();
    this.hasPosition = false;
    this.material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, bass: { value: 0 }, fade: { value: 1 } },
      vertexShader: `attribute vec3 brush;
        varying vec3 stroke;
        void main() {
          stroke = brush;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `varying vec3 stroke;
        uniform float time;
        uniform float bass;
        uniform float fade;
        void main() {
          float across = stroke.x;
          float along = stroke.y;
          float age = stroke.z;
          float edge = abs(across);
          float tooth = 0.035 * sin(along * 34.0 + across * 18.0)
                      + 0.025 * sin(along * 79.0 - across * 27.0);
          float outline = 1.0 - smoothstep(0.82 + tooth, 1.0 + tooth, edge);
          float pigment = 1.0 - smoothstep(0.58 + tooth, 0.81 + tooth, edge);
          float filament = exp(-230.0 * pow(across - 0.20 * sin(along * 2.8 - time * 3.0), 2.0));
          float cut = smoothstep(0.86, 0.97, sin(along * 12.0 + across * 4.0));
          vec3 ink = vec3(0.045, 0.006, 0.10);
          vec3 pink = vec3(0.72, 0.035, 0.28);
          vec3 violet = vec3(0.23, 0.055, 0.68);
          vec3 colour = mix(ink, mix(violet, pink, 0.5 + 0.5 * sin(along * 1.6 + across * 2.0)), pigment);
          colour = mix(colour, vec3(1.0, .70, .88), filament * pigment * (0.55 + bass * 0.22));
          colour = mix(colour, ink, cut * .18 * age);
          float dissolve = pow(max(0.0, 1.0 - age), 0.75);
          gl_FragColor = vec4(colour, outline * dissolve * fade * 0.58);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.trails = Array.from({ length: 2 }, (_, index) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CAPACITY - 1) * 18), 3).setUsage(THREE.DynamicDrawUsage));
      geometry.setAttribute('brush', new THREE.BufferAttribute(new Float32Array((CAPACITY - 1) * 18), 3).setUsage(THREE.DynamicDrawUsage));
      geometry.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.name = `Overdub rear tire ink ${index}`;
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { mesh, samples: Array.from({ length: CAPACITY }, () => ({
        point: new THREE.Vector3(), normal: new THREE.Vector3(), side: new THREE.Vector3(),
        born: 0, width: 0, distance: 0, connected: false,
      })), head: 0, count: 0, emitting: false, distance: 0 };
    });
    // Torn foil flecks use the same ink palette, with one pooled draw call.
    this.flecks = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide }),
      96,
    );
    this.flecks.name = 'Overdub torn-foil sparks';
    this.flecks.frustumCulled = false;
    this.flecks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Establish the vertex-colour shader variant before startup compilation.
    for (let i = 0; i < 96; i++) this.flecks.setColorAt(i, new THREE.Color(0xffffff));
    this.flecks.count = 0;
    this.group.add(this.flecks);
    this.particles = Array.from({ length: 96 }, () => ({
      point: new THREE.Vector3(), velocity: new THREE.Vector3(), born: -10, seed: 0,
    }));
    this.particleHead = 0;
    this.particleClock = 0;
    this.dummy = new THREE.Object3D();
    this.colour = new THREE.Color();
    this.group.visible = false;
  }

  clear() {
    for (const trail of this.trails) {
      trail.count = 0;
      trail.emitting = false;
      trail.mesh.geometry.setDrawRange(0, 0);
    }
    for (const p of this.particles) p.born = -10;
    this.flecks.count = 0;
    this.intensity = 0;
    this.hasPosition = false;
    this.group.visible = false;
  }

  update(dt, { active, mode, paused = false, driving = false, vehicle, bass = 0, fade = 1 }) {
    if (!active || mode !== 'full') { this.clear(); return; }
    if (paused) return;
    dt = Math.min(Math.max(dt, 0), .1);
    this.time += dt;
    if (vehicle) {
      // A reset/teleport must never leave a stripe across the map.
      if (this.hasPosition && this.lastPosition.distanceToSquared(vehicle.position) > 36) this.clear();
      this.lastPosition.copy(vehicle.position);
      this.hasPosition = true;
    }
    let target = 0;
    if (driving && vehicle?.groundedWheels >= 2) {
      this.forward.set(0, 0, 1).applyQuaternion(vehicle.quaternion);
      this.up.copy(UP).applyQuaternion(vehicle.quaternion);
      const slip = Math.abs(this.forward.x * vehicle.velocity.z - this.forward.z * vehicle.velocity.x);
      const speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.z);
      if (this.up.y > .65 && vehicle.forwardSpeed > 4 && speed > 5.5) {
        target = THREE.MathUtils.smoothstep(slip, 1.3, 5.8)
          * THREE.MathUtils.smoothstep(slip / speed, .10, .30);
      }
    }
    this.intensity = THREE.MathUtils.damp(this.intensity, target, target > this.intensity ? 13 : 7, dt);
    const emitting = target > .035 && this.intensity > .025;
    const rear = vehicle?.wheels?.filter((w) => !w.steerable) || [];
    this.particleClock += dt;
    for (let side = 0; side < this.trails.length; side++) {
      const trail = this.trails[side], wheel = rear[side];
      if (emitting && wheel?.grounded && wheel.contact && wheel.normal) {
        const previous = trail.count ? trail.samples[(trail.head + CAPACITY - 1) % CAPACITY] : null;
        const distance = previous ? previous.point.distanceTo(wheel.contact) : 0;
        if (!trail.emitting || distance > .12) {
          const sample = trail.samples[trail.head];
          sample.connected = trail.emitting && distance < 3;
          sample.point.copy(wheel.contact);
          sample.normal.copy(wheel.normal);
          sample.side.crossVectors(sample.normal, vehicle.velocity).normalize();
          sample.born = this.time;
          sample.width = .18 + this.intensity * .60 + bass * .06;
          trail.distance += sample.connected ? distance : 0;
          sample.distance = trail.distance;
          trail.head = (trail.head + 1) % CAPACITY;
          trail.count = Math.min(CAPACITY, trail.count + 1);
          if (this.particleClock >= .045) {
            const p = this.particles[this.particleHead];
            p.point.copy(wheel.contact).addScaledVector(wheel.normal, .12);
            p.velocity.copy(sample.side).multiplyScalar((side ? 1 : -1) * (1.2 + this.intensity * 1.8));
            p.velocity.addScaledVector(vehicle.velocity, -.10);
            p.velocity.y = .8 + this.intensity * .7;
            p.born = this.time;
            p.seed = this.particleHead;
            this.particleHead = (this.particleHead + 1) % this.particles.length;
          }
        }
        trail.emitting = true;
      } else trail.emitting = false;
      this._writeTrail(trail, side);
    }
    if (this.particleClock >= .045) this.particleClock = 0;
    this.material.uniforms.time.value = this.time;
    this.material.uniforms.bass.value = bass;
    this.material.uniforms.fade.value = fade;
    let count = 0;
    for (const p of this.particles) {
      const age = this.time - p.born;
      if (age < 0 || age > .65) continue;
      const life = 1 - age / .65;
      this.dummy.position.copy(p.point).addScaledVector(p.velocity, age);
      this.dummy.position.y += -.8 * age * age;
      this.dummy.rotation.set(-1.05, p.seed * 2.4 + age * 2, .7);
      this.dummy.scale.set(.065 * life, (.15 + (p.seed % 3) * .06) * life, 1);
      this.dummy.updateMatrix();
      this.flecks.setMatrixAt(count, this.dummy.matrix);
      this.colour.setHex(p.seed % 3 === 0 ? 0xffd7ef : p.seed % 3 === 1 ? 0xff267f : 0x9162ff);
      this.flecks.setColorAt(count++, this.colour);
    }
    this.flecks.count = count;
    this.flecks.material.opacity = .68 * fade;
    this.flecks.instanceMatrix.needsUpdate = true;
    if (this.flecks.instanceColor) this.flecks.instanceColor.needsUpdate = true;
    this.group.visible = count > 0 || this.trails.some((t) => t.mesh.geometry.drawRange.count > 0);
  }

  _writeTrail(trail, side) {
    const geometry = trail.mesh.geometry;
    const positions = geometry.attributes.position.array;
    const brush = geometry.attributes.brush.array;
    const start = (trail.head - trail.count + CAPACITY) % CAPACITY;
    let cursor = 0;
    for (let i = 1; i < trail.count; i++) {
      const a = trail.samples[(start + i - 1) % CAPACITY];
      const b = trail.samples[(start + i) % CAPACITY];
      if (!b.connected || this.time - a.born >= LIFE) continue;
      // World-space curl: the ink rises and fans out as it dries. Kept below
      // the truck's windows, with depth testing against all real scene objects.
      for (const [endpoint, edge] of CORNERS) {
        const s = endpoint ? b : a;
        const age = (this.time - s.born) / LIFE;
        const taper = Math.sin(Math.PI * Math.min(1, age * 1.1 + .08)) ** .6;
        const width = s.width * (.65 + taper * .65) * (1 - age) ** .8;
        const curl = Math.sin(s.distance * .8 - age * 3 + side * 2) * age * .7;
        const offset = edge * width + curl;
        const lift = .075 + Math.sin(age * Math.PI) * (.22 + edge * .07);
        positions[cursor] = s.point.x + s.side.x * offset + s.normal.x * lift;
        positions[cursor + 1] = s.point.y + s.side.y * offset + s.normal.y * lift;
        positions[cursor + 2] = s.point.z + s.side.z * offset + s.normal.z * lift;
        brush[cursor] = edge;
        brush[cursor + 1] = s.distance + side * 1.5;
        brush[cursor + 2] = age;
        cursor += 3;
      }
    }
    geometry.setDrawRange(0, cursor / 3);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.brush.needsUpdate = true;
  }

  dispose() {
    for (const trail of this.trails) trail.mesh.geometry.dispose();
    this.material.dispose();
    this.flecks.geometry.dispose();
    this.flecks.material.dispose();
    this.flecks.dispose();
    this.group.removeFromParent();
  }
}
