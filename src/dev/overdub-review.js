// Opt-in visual fixture for ?overdub=review. Uses the real vehicle controls,
// contacts and camera; it never injects a trail or awards a delivery.
import * as THREE from 'three';

export class OverdubReview {
  constructor({ panel, canvas, phys, visuals, overdub, soundtrack, orders, activate, snap, onPause }) {
    Object.assign(this, { canvas, phys, visuals, overdub, soundtrack, orders, activate, snap, onPause });
    this.frozen = false;
    this.running = false;
    this.clock = 0;
    this.peak = 0;
    const box = document.createElement('details');
    box.innerHTML = '<summary>Visual review controls</summary><div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px"><button data-review="drift">Run drift pass</button><button data-review="record">Record drift + music</button><button data-review="east">Look east</button><button data-review="west">Look west</button><button data-review="freeze">Freeze / resume</button></div><output style="display:block;max-width:250px;color:#b9bfd4;font:10px/1.4 monospace;margin-top:6px"></output><a data-recording hidden style="color:#c8b3ff">Download review clip</a>';
    box.style.marginTop = '6px';
    this.output = box.querySelector('output');
    this.output.dataset.overdubReview = '';
    this.download = box.querySelector('[data-recording]');
    for (const button of box.querySelectorAll('[data-review]')) button.addEventListener('click', () => {
      if (button.dataset.review === 'freeze') this.setFrozen(!this.frozen);
      else if (button.dataset.review === 'record') this.start('drift', true);
      else this.start(button.dataset.review);
    });
    panel.append(box);
  }

  setFrozen(value) {
    this.frozen = value;
    this.onPause();
  }

  reset() {
    this.running = false;
    this.stopRecording();
    this.setFrozen(false);
    this.clock = 0;
    this.peak = 0;
    this.error = null;
  }

  async start(view, record = false) {
    if (this.preparing || !['offered', 'idle'].includes(this.orders.state)) {
      this.output.textContent = 'Restart the street before a visual fixture.';
      return;
    }
    this.preparing = true;
    this.error = null;
    this.stopRecording();
    this.running = false;
    this.setFrozen(false);
    this.overdub.reset();
    this.visuals.driftWake.clear();
    const west = view === 'west';
    this.phys.place(new THREE.Vector3(west ? 65 : view === 'drift' ? -70 : -36, .85, west ? 3 : -3), west ? -Math.PI / 2 : Math.PI / 2);
    this.snap();
    try {
      await this.activate();
      this.view = view;
      this.clock = 0;
      this.peak = 0;
      this.running = this.overdub.active;
      if (record && this.running) this.record();
    } catch (error) {
      this.running = false;
      this.error = `Review unavailable: ${error.message}`;
      console.warn('[Overdub review]', error);
    } finally {
      this.preparing = false;
    }
  }

  record() {
    if (!globalThis.MediaRecorder || !this.canvas.captureStream) {
      throw new Error('This browser cannot record canvas video. Use Run drift pass.');
    }
    const audio = this.soundtrack.getVisualizerAudio();
    if (!audio?.context || !audio.node) throw new Error('Enable the tape deck before recording.');
    const stream = this.canvas.captureStream(30);
    const sink = audio.context.createMediaStreamDestination();
    const release = () => {
      try { audio.node.disconnect(sink); } catch { /* already disconnected */ }
      for (const track of [...stream.getTracks(), ...sink.stream.getTracks()]) track.stop();
    };
    let recorder;
    try {
      audio.node.connect(sink);
      for (const track of sink.stream.getAudioTracks()) stream.addTrack(track);
      recorder = new MediaRecorder(stream, { videoBitsPerSecond: 5000000 });
    } catch (error) {
      release();
      throw error;
    }
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      release();
      if (this.download.href.startsWith('blob:')) URL.revokeObjectURL(this.download.href);
      this.download.href = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      this.download.download = 'overdub-road-wake-sky.webm';
      this.download.hidden = false;
    };
    try {
      recorder.start();
      this.recorder = recorder;
    } catch (error) {
      release();
      throw error;
    }
  }

  stopRecording() {
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.recorder = null;
  }

  update(dt, { controls, paused }) {
    if (this.running && !paused) {
      this.clock += dt;
      controls.throttle = this.view === 'drift' && this.clock >= 3 ? 1 : 0;
      controls.brake = 0;
      controls.steer = this.view === 'drift' && this.clock >= 5.6 ? 1 : 0;
      controls.handbrake = this.view === 'drift' && this.clock >= 5.6;
      const trailVertices = this.visuals.driftWake.trails.reduce((n, t) => n + t.mesh.geometry.drawRange.count, 0);
      // Vertex count varies with render rate. Capture early in the real slide,
      // before the truck reaches the storefront, even on slower machines.
      const slideCaptured = this.view === 'drift' && this.clock >= 6.6
        && this.visuals.driftWake.intensity > .8 && trailVertices >= 120;
      const end = this.view === 'drift' ? 7.1 : 5;
      if (slideCaptured || this.clock >= end) {
        this.running = false;
        controls.throttle = 0;
        controls.steer = 0;
        controls.handbrake = false;
        this.setFrozen(true);
        this.stopRecording();
      }
    }
    this.peak = Math.max(this.peak, this.visuals.driftWake.intensity);
    const vertices = this.visuals.driftWake.trails.reduce((n, t) => n + t.mesh.geometry.drawRange.count, 0);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.phys.quaternion);
    const slip = Math.abs(forward.x * this.phys.velocity.z - forward.z * this.phys.velocity.x);
    this.output.textContent = `${this.frozen ? 'FROZEN' : this.running ? 'SCRIPTED DRIVE' : 'LIVE'} · ${this.clock.toFixed(2)}s · ${this.phys.speedKmh.toFixed(0)} km/h\n`
      + `wake ${vertices} vertices · peak ${this.peak.toFixed(2)} · slip ${slip.toFixed(2)} · contact ${this.phys.groundedWheels}\n`
      + `music ${this.soundtrack.paused ? 'paused' : 'playing'} · bass ${this.visuals.bass.toFixed(2)} · image ${this.visuals.frames}`;
    if (this.error) this.output.textContent = this.error;
    Object.assign(this.output.dataset, {
      frozen: String(this.frozen), running: String(this.running), vertices: String(vertices),
      peak: String(this.peak), frames: String(this.visuals.frames), bass: String(this.visuals.bass),
      road: String(this.visuals.roadFilm?.visible), sky: String(this.visuals.skyRibbon?.mesh.visible),
      wake: String(this.visuals.driftWake.group.visible),
    });
  }
}
