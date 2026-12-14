import * as THREE from 'three';
import { assemblyPath } from './building-assembly.js';
import { OverdubDriftWake } from './overdub-drift-wake.js';
import { OverdubSkyRibbon } from './overdub-sky-ribbon.js';

const VISUAL_SIZE = 384;
const FRAME_INTERVAL = 1 / 30;
const PRESETS = {
  flow: () => import('butterchurn-presets/presets/converted/flexi - flow.json'),
  liquid: () => import('butterchurn-presets/presets/converted/Geiss - Liquid Beats.json'),
  aurora: () => import('butterchurn-presets/presets/converted/Geiss - Aurora.json'),
};

// Match the level's road centreline, but give the visualizer its own UVs.
// Mirrored repeats meet without a visible cut as the image flows down the road.
function roadFilmGeometry(path, height) {
  const vertices = [], uvs = [], indices = [];
  const perimeter = path.reduce((sum, point, i) => {
    const next = path[(i + 1) % path.length];
    return sum + Math.hypot(point[0] - next[0], point[1] - next[1]);
  }, 0);
  // An even number of mirrored repeats closes the entire loop without a cut.
  const repeats = Math.max(2, Math.round(perimeter / 36) * 2);
  let distance = 0;
  for (let i = 0; i <= path.length; i++) {
    const index = i % path.length;
    const point = path[index];
    const previous = path[(index + path.length - 1) % path.length];
    const next = path[(index + 1) % path.length];
    const dx = next[0] - previous[0], dz = next[1] - previous[1];
    const length = Math.hypot(dx, dz);
    const nx = -dz / length, nz = dx / length;
    if (i) {
      const last = path[i - 1];
      distance += Math.hypot(point[0] - last[0], point[1] - last[1]);
    }
    for (const [offset, side] of [[-5.9, 0], [5.9, 1]]) {
      vertices.push(point[0] + nx * offset, height, point[1] + nz * offset);
      uvs.push(distance / perimeter * repeats, side);
    }
    if (i < path.length) {
      const j = i * 2;
      indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function roadWashMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      bass: { value: 0 },
      fade: { value: 0 },
    },
    vertexShader: `varying vec2 roadUv;
      void main() {
        roadUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec2 roadUv;
      uniform float time;
      uniform float bass;
      uniform float fade;
      void main() {
        float along = roadUv.x;
        float across = roadUv.y;
        float current = 0.5 + 0.5 * sin(along * 1.3 - time * 1.8 + sin(across * 7.0 + time * 0.6));
        float blueLine = exp(-30.0 * pow(across - 0.36 - 0.16 * sin(along * 0.72 - time * 0.48), 2.0));
        float pinkLine = exp(-45.0 * pow(across - 0.68 - 0.10 * sin(along * 0.92 + time * 0.35), 2.0));
        // Leave the asphalt visible between a pair of slowly travelling
        // colour currents. The painted route and ramp stay on top.
        float flow = across + .12 * sin(along * .72 - time * .48)
                           + .035 * sin(along * 2.1 + time * .25);
        float thread = exp(-1900.0 * pow(flow - .32, 2.0))
                     + .65 * exp(-2600.0 * pow(flow - .41, 2.0));
        float rose = exp(-1400.0 * pow(across - .70 - .09 * sin(along * .92 + time * .35), 2.0));
        vec3 colour = vec3(.012, .02, .045) * (.24 + .14 * current);
        colour += vec3(.025, .17, .35) * blueLine * (.38 + .1 * bass);
        colour += vec3(.22, .025, .25) * pinkLine * .35;
        colour += vec3(.19, .37, .53) * thread * (.45 + .1 * bass);
        colour += vec3(.48, .12, .26) * rose * .42;
        float edge = smoothstep(0.0, .07, across) * (1.0 - smoothstep(.93, 1.0, across));
        gl_FragColor = vec4(colour * .40, fade * edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function roadImageMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: { visualizer: { value: texture }, fade: { value: 0 }, bass: { value: 0 },
      time: { value: 0 }, drift: { value: 0 }, origin: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 roadUv;
      varying vec2 streetPosition;
      void main() {
        roadUv = uv;
        streetPosition = (modelMatrix * vec4(position, 1.0)).xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec2 roadUv;
      varying vec2 streetPosition;
      uniform sampler2D visualizer;
      uniform float fade;
      uniform float bass;
      uniform float time;
      uniform float drift;
      uniform vec2 origin;
      void main() {
        vec2 delta = streetPosition - origin;
        float disturbance = drift * exp(-dot(delta, delta) * .035);
        vec2 sampleUv = roadUv;
        sampleUv.y += disturbance * .075 * sin(length(delta) * .8 - time * 2.0);
        vec3 image = texture2D(visualizer, sampleUv).rgb;
        float luma = dot(image, vec3(.2126, .7152, .0722));
        float highlight = smoothstep(.025, .45, luma);
        float edge = smoothstep(0.0, .09, roadUv.y) * (1.0 - smoothstep(.91, 1.0, roadUv.y));
        vec3 colour = min(image, vec3(.85)) * vec3(.64, .70, .86);
        gl_FragColor = vec4(colour, fade * edge * highlight * (.42 + .10 * bass));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

export class OverdubVisuals {
  constructor({ scene, city, soundtrack, preset = 'liquid' }) {
    this.scene = scene;
    this.soundtrack = soundtrack;
    this.preset = Object.hasOwn(PRESETS, preset) ? preset : 'liquid';
    this.group = new THREE.Group();
    this.group.name = 'Overdub reactive street';
    this.group.visible = false;
    scene.add(this.group);
    this.driftWake = new OverdubDriftWake(this.group);

    this.canvas = document.createElement('canvas');
    this.canvas.width = VISUAL_SIZE;
    this.canvas.height = VISUAL_SIZE;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.MirroredRepeatWrapping;
    this.skyRibbon = city.metadata?.stuntFixture && !city.metadata.harborStudy ? new OverdubSkyRibbon(this.group, this.texture) : null;
    this.roadWash = null;
    this.roadFilm = null;
    this.windows = [];

    if (city.metadata?.stuntFixture && !city.metadata.harborStudy) {
      const path = assemblyPath();
      this.roadWash = new THREE.Mesh(
        roadFilmGeometry(path, .065),
        roadWashMaterial(),
      );
      this.roadWash.name = 'Overdub road wash';
      this.roadWash.renderOrder = -2;
      this.group.add(this.roadWash);
      this.roadFilm = new THREE.Mesh(
        roadFilmGeometry(path, .069),
        roadImageMaterial(this.texture),
      );
      this.roadFilm.name = 'Overdub full-road visualizer';
      this.roadFilm.renderOrder = -1;
      this.group.add(this.roadFilm);
    }

    for (const [index, lot] of (city.metadata?.harborStudy ? [] : city.metadata?.placements || [])
      .filter((p) => p.id !== 'service-workshop').slice(0, 10).entries()) {
      const geometry = new THREE.PlaneGeometry(lot.id === 'blue-office' ? 3.1 : 2.4, 1.35);
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, .12 + uv.getX(i) * .55 + index % 3 * .09, .1 + uv.getY(i) * .8);
      }
      const material = new THREE.MeshBasicMaterial({
        map: this.texture, transparent: true, opacity: 0,
        depthWrite: false, side: THREE.DoubleSide, color: 0xffffff,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'Overdub upper window';
      mesh.position.set(lot.x, 6.3, lot.z + (lot.z < 0 ? 5.055 : -5.055));
      mesh.rotation.y = lot.z < 0 ? 0 : Math.PI;
      this.group.add(mesh);
      this.windows.push(mesh);
    }

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(.92, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x91dcff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.ring.name = 'Overdub landing ripple';
    this.ring.visible = false;
    this.ring.renderOrder = 3;
    this.group.add(this.ring);
    this.ringAge = 1;
    this.elapsed = 0;
    this.motionTime = 0;
    this.age = 0;
    this.frames = 0;
    this.bass = 0;
    this.ready = false;
    this.error = null;
  }

  async prepare() {
    if (this.ready) return true;
    if (this.preparing) return this.preparing;
    // A failed renderer keeps Gentle for this session. Recreating it on the
    // same canvas would leak its WebGL resources and extra audio branches.
    if (this.visualizer) return false;
    this.preparing = this._prepare().finally(() => { this.preparing = null; });
    return this.preparing;
  }

  async _prepare() {
    try {
      const audio = this.soundtrack.getVisualizerAudio();
      if (!audio) throw new Error('Cassette audio is unavailable');
      // The published 2.6.7 release renders directly to this WebGL canvas.
      // Keep its drawing buffer for Three's canvas-texture upload in this frame.
      const gl = this.canvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false, stencil: false,
        premultipliedAlpha: false, preserveDrawingBuffer: true,
      });
      if (!gl) throw new Error('WebGL 2 is unavailable');
      const [{ default: butterchurn }, { default: preset }] = await Promise.all([
        import('butterchurn'),
        PRESETS[this.preset](),
      ]);
      this.visualizer = butterchurn.createVisualizer(audio.context, this.canvas, {
        width: VISUAL_SIZE, height: VISUAL_SIZE, pixelRatio: 1, textureRatio: 1,
      });
      this.visualizer.connectAudio(audio.node);
      this.visualizer.loadPreset(preset, 0);
      this.analyser = audio.context.createAnalyser();
      this.analyser.fftSize = 512;
      this.frequency = new Uint8Array(this.analyser.frequencyBinCount);
      audio.node.connect(this.analyser);
      this.audioNode = audio.node;
      this.ready = true;
      this.error = null;
      return true;
    } catch (error) {
      this.error = error;
      console.warn('Overdub: MilkDrop surface unavailable; using gentle visuals', error);
      return false;
    }
  }

  onLanding(position) {
    this.ring.position.set(position.x, .095, position.z);
    this.ringAge = 0;
    this.ring.visible = true;
  }

  begin() {
    this.age = 0;
    this.elapsed = 0;
    this.bass = 0;
    this.ring.visible = false;
    this.driftWake.clear();
    if (this.skyRibbon) this.skyRibbon.age = 0;
  }

  update(dt, { active, remaining, mode, position, paused = false, suspended = false, driving = false, vehicle }) {
    dt = THREE.MathUtils.clamp(dt, 0, .1);
    this.group.visible = active && mode !== 'off' && !suspended;
    let showImage = this.group.visible && mode === 'full' && this.ready;
    if (!showImage) {
      this.age = 0;
      this.elapsed = 0;
      this.bass = 0;
    } else if (!paused) {
      this.age += dt;
      this.motionTime += dt;
      this.elapsed += dt;
      if (this.elapsed >= FRAME_INTERVAL) {
        const visualDt = this.elapsed - this.elapsed % FRAME_INTERVAL;
        this.elapsed %= FRAME_INTERVAL;
        try {
          // Give MilkDrop gameplay time, so pause/resume cannot advance its
          // feedback by a wall-clock gap. Never render a catch-up burst.
          this.visualizer.render({ elapsedTime: visualDt });
          this.frames++;
          this.texture.needsUpdate = true;
          this.analyser.getByteFrequencyData(this.frequency);
          let sum = 0;
          for (let i = 1; i <= 12; i++) sum += this.frequency[i];
          const signal = sum / (12 * 255);
          this.bass += (signal - this.bass) * (signal > this.bass ? .38 : .12);
        } catch (error) {
          this.error = error;
          this.ready = false;
          showImage = false;
          console.warn('Overdub: visualizer stopped; using gentle visuals', error);
        }
      }
    }
    const exitFade = THREE.MathUtils.smoothstep(remaining, 0, 3);
    const fade = showImage ? THREE.MathUtils.smoothstep(this.age, 0, .85) * exitFade : 0;
    this.skyRibbon?.update(dt, { active, remaining, mode, ready: this.ready,
      paused, suspended, bass: this.bass });
    this.driftWake.update(dt, { active: showImage, mode, paused, driving, vehicle,
      bass: this.bass, fade });
    if (this.roadWash) {
      this.roadWash.visible = showImage;
      this.roadWash.material.uniforms.time.value = this.motionTime;
      this.roadWash.material.uniforms.bass.value = this.bass;
      this.roadWash.material.uniforms.fade.value = fade;
    }
    if (this.roadFilm) {
      this.roadFilm.visible = showImage;
      this.roadFilm.material.uniforms.fade.value = fade;
      this.roadFilm.material.uniforms.bass.value = this.bass;
      this.roadFilm.material.uniforms.time.value = this.motionTime;
      this.roadFilm.material.uniforms.drift.value = this.driftWake.intensity;
      this.roadFilm.material.uniforms.origin.value.set(position.x, position.z);
    }
    for (const mesh of this.windows) {
      const distance = Math.hypot(mesh.position.x - position.x, mesh.position.z - position.z);
      const proximity = 1 - THREE.MathUtils.smoothstep(distance, 35, 65);
      mesh.visible = showImage && proximity > 0;
      mesh.material.opacity = fade * proximity * (.27 + this.bass * .22);
    }
    if (!this.group.visible) {
      this.ring.visible = false;
      this.ringAge = 1;
    } else if (this.ring.visible && !paused) {
      this.ringAge = Math.min(1, this.ringAge + dt / .95);
      this.ring.scale.setScalar(1 + this.ringAge * 8);
      this.ring.material.opacity = (1 - this.ringAge) * .52 * exitFade;
      if (this.ringAge === 1) this.ring.visible = false;
    }
  }

  dispose() {
    this.skyRibbon?.dispose();
    this.driftWake.dispose();
    if (this.audioNode && this.analyser) this.audioNode.disconnect(this.analyser);
    this.visualizer?.disconnectAudio?.(this.audioNode);
    this.texture.dispose();
    for (const mesh of [this.roadWash, this.roadFilm, ...this.windows, this.ring].filter(Boolean)) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.scene.remove(this.group);
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
}
