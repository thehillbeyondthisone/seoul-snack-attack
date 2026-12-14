import * as THREE from 'three';

// One broad world-space band around the street, visible in either direction.
// It shares the road's canvas;
// it never changes the sky, exposure, environment map, camera or collision.
export class OverdubSkyRibbon {
  constructor(parent, texture) {
    this.time = 0;
    this.age = 0;
    const positions = [], uvs = [], indices = [];
    const segments = 192;
    for (let i = 0; i <= segments; i++) {
      const progress = i / segments;
      const angle = progress * Math.PI * 2;
      const height = 64 + 8 * Math.sin(angle * 2) + 4 * Math.cos(angle * 3);
      for (const side of [0, 1]) {
        positions.push(Math.cos(angle) * 240, height + (side - .5) * 46, 110 + Math.sin(angle) * 265);
        uvs.push(progress, side);
      }
      if (i < segments) {
        const j = i * 2;
        indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      }
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
    this.geometry.computeBoundingSphere();
    // Account for the bounded vertex-shader sway when frustum culling.
    this.geometry.boundingSphere.radius += 3;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        visualizer: { value: texture }, time: { value: 0 },
        bass: { value: 0 }, fade: { value: 0 },
      },
      vertexShader: `
        uniform float time;
        varying vec2 ribbonUv;
        void main() {
          ribbonUv = uv;
          vec3 p = position;
          p.y += 1.3 * sin(uv.x * 25.132741 - time * .24);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D visualizer;
        uniform float time;
        uniform float bass;
        uniform float fade;
        varying vec2 ribbonUv;
        void main() {
          float along = ribbonUv.x * 6.283185;
          float across = ribbonUv.y;
          // The same moving image threads through the street and sky.
          vec2 sampleUv = vec2(ribbonUv.x * 8.0 + time * .018, .12 + across * .76);
          vec3 ink = texture2D(visualizer, sampleUv).rgb;
          float energy = clamp(dot(ink, vec3(.2126, .7152, .0722)), 0.0, 1.0);
          float wave = .065 * sin(along * 3.0 - time * .18)
                     + .03 * sin(along * 7.0 + time * .12);
          float v = across + wave;
          float edge = smoothstep(0.0, .18, across) * (1.0 - smoothstep(.76, 1.0, across));
          float silk = exp(-22.0 * pow(v - .48, 2.0));
          float fold = exp(-220.0 * pow(v - .31 - .018 * sin(along * 9.0), 2.0));
          float pearlLine = exp(-1250.0 * pow(v - .33, 2.0));
          float secondFold = exp(-300.0 * pow(v - .65, 2.0));
          vec3 colour = vec3(.14, .055, .32) * silk;
          colour += vec3(.31, .12, .37) * fold + vec3(.13, .13, .38) * secondFold;
          colour += vec3(.60, .36, .43) * pearlLine * (.6 + .25 * energy);
          colour += min(ink, vec3(.7)) * silk * .32;
          // Bounded contrast: bass lifts a soft highlight, never global exposure.
          float alpha = edge * fade * (.56 + energy * .16 + bass * .06);
          gl_FragColor = vec4(colour, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'Overdub skyline ribbon';
    this.mesh.renderOrder = -10;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  update(dt, { active, remaining, mode, ready, paused = false, suspended = false, bass = 0 }) {
    const enabled = active && mode === 'full' && ready && !suspended;
    this.mesh.visible = enabled;
    if (!enabled) {
      this.age = 0;
      this.material.uniforms.fade.value = 0;
      return;
    }
    if (paused) return;
    this.time += Math.max(0, dt);
    this.age += Math.max(0, dt);
    this.material.uniforms.time.value = this.time;
    this.material.uniforms.bass.value = THREE.MathUtils.clamp(bass, 0, 1);
    this.material.uniforms.fade.value = THREE.MathUtils.smoothstep(this.age, 0, 2)
      * THREE.MathUtils.smoothstep(remaining, 0, 3);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    // The shared texture belongs to OverdubVisuals.
  }
}
