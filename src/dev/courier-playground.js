import * as THREE from 'three';
import { COURIER_PLAYGROUND as LAYOUT_DEFAULT } from '../game/courier-playground-layout.js';
import { CourierMischief, MISCHIEF_TASKS } from '../game/courier-mischief.js';
import { capsuleSpawnIsClear } from '../world/capsule-collision.js';

// A playable experiment, explicitly opted in by ?foot=playground. Everything
// here is session-only and uses the real controller and existing prop facade.
export class CourierPlayground {
  constructor({ scene, city, player, phys, props, orders, onFootCam, audio }) {
    Object.assign(this, { scene, city, player, phys, props, orders, onFootCam, audio });
    const LAYOUT = this.layout = city.metadata?.playground || { ...LAYOUT_DEFAULT };
    this.tracker = new CourierMischief({
      target: { x: LAYOUT.target[0], z: LAYOUT.target[1] }, radius: LAYOUT.targetRadius,
      onEarn: (task, complete) => this.celebrate(task, complete),
    });
    const style = document.createElement('style');
    style.textContent = `
      body.courier-playground-active #hud3 .rail, body.courier-playground-active #h3minimap, body.courier-playground-active #h3translatehint {display:none}
      #courier-playground {position:fixed;top:18px;left:18px;z-index:46;width:286px;box-sizing:border-box;padding:18px;background:#08131ef5;color:#eaf8ff;border:1px solid #4dc8ff66;border-top:3px solid #4dc8ff;font:12px/1.45 'Segoe UI',sans-serif;box-shadow:0 10px 40px #0005}
      #courier-playground .cp-eyebrow {font:9px Consolas,monospace;letter-spacing:.18em;color:#82b9ce}
      #courier-playground h2 {margin:5px 0;font-size:22px;line-height:1.15;letter-spacing:-.03em}
      #courier-playground .cp-intro {margin:8px 0 14px;color:#c5d4df;font-size:11px}
      #courier-playground .cp-task {padding:10px 0;border-top:1px solid #d1e9ff22}
      #courier-playground .cp-task b {display:block;font-size:12px}
      #courier-playground .cp-task span {display:block;margin-top:3px;font-size:10px;color:#b7cad9}
      #courier-playground .cp-task.done b {color:#4dc8ff}
      #courier-playground output {display:block;margin:10px 0;font:700 12px Consolas,monospace;color:#4dc8ff}
      #courier-playground button {background:#163445;color:#ecfaff;border:1px solid #4dc8ff88;padding:8px 12px;font:700 11px 'Segoe UI';cursor:pointer;touch-action:manipulation}
      #courier-playground a {display:inline-block;margin-left:12px;color:#a6dfff;font-size:11px}
      #courier-playground .cp-help {margin:13px 0 0;color:#b7cad9;font-size:10px}
      #courier-playground summary {cursor:pointer;color:#a6dfff;font-size:11px;margin-bottom:9px}
      #courier-playground .cp-review {white-space:pre-wrap;overflow-wrap:anywhere;font:10px/1.4 Consolas,monospace;color:#c6d7e2;margin-top:10px}
      #courier-playground-callout {position:fixed;top:20%;left:50%;transform:translateX(-50%);z-index:47;text-align:center;color:#effbff;font:900 27px 'Segoe UI';text-shadow:0 2px 12px #000;background:#071522dc;padding:13px 24px;border-left:3px solid #4dc8ff;pointer-events:none;display:none}
      #courier-playground-callout small {display:block;margin-top:5px;color:#4dc8ff;font:12px Consolas,monospace}
      @media(max-width:700px) { #courier-playground {top:10px;left:10px;width:230px;padding:12px} #courier-playground .cp-task {padding:7px 0} #courier-playground h2 {font-size:18px} #courier-playground .cp-help {margin-top:8px} #courier-playground-callout {top:60%;font-size:21px;max-width:80vw} }
    `;
    document.head.append(style);
    this.panel = document.createElement('aside');
    this.panel.id = 'courier-playground';
    this.panel.setAttribute('aria-label', 'On-foot courier playground');
    this.panel.innerHTML = `<div class="cp-eyebrow">SNACK STREET · ON FOOT</div><h2>Clocked out.<br>Go cause a little trouble.</h2><p class="cp-intro">No timer. No fines. Three things to try.</p><details data-guide><summary>Moves &amp; mischief</summary>${MISCHIEF_TASKS.map(task => `<div class="cp-task" data-task="${task.id}"><b>○ ${task.title}</b><span>${task.hint}</span></div>`).join('')}<p class="cp-help">WASD / left stick · move<br>Shift / RB · sprint &nbsp; Space / A · jump<br>Click street / right stick · look<br>R / Y · unstuck &nbsp; F / B · truck</p></details><output data-score aria-live="polite"></output><button type="button" data-reset>Reset playground</button><a href="?world=pilot&building=stunt-block&gameplay=stunt&intro=off&time=dusk">Deliveries ↗</a>`;
    this.panel.querySelector('[data-guide]').open = !matchMedia('(max-width: 700px)').matches;
    if(city.metadata?.harborStudy){this.panel.querySelector('.cp-eyebrow').textContent=city.metadata.harborRoutes?'NARU HARBOR · CLOCKED OUT':'HARBOR TERRACES · ON FOOT';this.panel.querySelector('a').href='?world=harbor'+(city.metadata.harborRoutes?'&harbor=routes':'')+'&gameplay=stunt&intro=off&time=day&rain=off';}
    if (new URLSearchParams(location.search).get('footReview') === '1') {
      this.reviewOutput = document.createElement('div');
      this.reviewOutput.className = 'cp-review';
      this.panel.append(this.reviewOutput);
    }
    this.panel.querySelector('[data-reset]').addEventListener('click', () => this.reset());
    document.body.append(this.panel);
    this.callout = document.createElement('div');
    this.callout.id = 'courier-playground-callout';
    this.callout.setAttribute('role', 'status');
    document.body.append(this.callout);
    this.calloutTime = 0;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(LAYOUT.targetRadius - .09, LAYOUT.targetRadius, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x4dc8ff, transparent: true, opacity: .8, depthWrite: false }),
    );
    this.ring.position.set(LAYOUT.target[0], (city.findGround(...LAYOUT.target)?.point.y ?? 0) + .025, LAYOUT.target[1]);
    this.ring.renderOrder = 4;
    scene.add(this.ring);
    player.onPlayAction = (type, data = {}) => {
      if (player.mode !== 'onFoot') return;
      this.lastAction = type === 'shove' ? `shove(${data.hits})` : type === 'impact' ? `impact(${data.propContacts})` : type;
      if (type === 'shove') data.poses = props.placements
        .map(p => [p.handle, props.world.getPose(p.handle)?.position])
        .filter(([, position]) => position && position.distanceTo(player.position) < 4);
      if (type === 'throw') data.pose = props.world.getPose(data.handle);
      this.tracker.action(type, data);
    };
    this.reset();
  }

  reset() {
    const { player, phys, city, orders } = this;
    const LAYOUT = this.layout;
    const point = new THREE.Vector3(LAYOUT.spawn[0], city.findGround(...LAYOUT.spawn)?.point.y ?? 0, LAYOUT.spawn[1]);
    if (!capsuleSpawnIsClear(city, point, { height: 1.72, radius: .32 })) {
      orders.hud.toast('공간이 막혀 있습니다', 'Playground spawn is obstructed', 'bad');
      return;
    }
    player._dropHeld();
    this.props.reset();
    phys.place(new THREE.Vector3(LAYOUT.truck[0], (city.findGround(...LAYOUT.truck)?.point.y ?? 0) + .85, LAYOUT.truck[1]), LAYOUT.heading);
    player.position.copy(point);
    player._lastSafe.copy(point);
    player.velocity.set(0, 0, 0);
    player.heading = LAYOUT.heading;
    player.grounded = true;
    player.state = 'idle';
    player.stuntTime = 0;
    player.tumbleImpact = 0;
    player.jumpBuffer = 0;
    player._setMode('onFoot');
    player.group.position.copy(point);
    player.group.rotation.y = LAYOUT.heading;
    this.onFootCam.setHeading(LAYOUT.heading);
    orders.hud.hideOffer();
    orders.hud.hideTicket();
    orders.hud.setObjective(null);
    orders.hud.setDwell(null);
    orders.foodDisplay.clear();
    orders.marker.visible = false;
    orders.prompt.style.display = 'none';
    orders.callout.style.display = 'none';
    orders.order = null;
    orders.freePlay();
    document.body.classList.add('courier-playground-active');
    document.querySelector('#stunt-prototype-controls').style.display = 'none';
    this.tracker.reset();
    this.callout.style.display = 'none';
    this.calloutTime = 0;
    this.lastAction = null;
    this.render();
  }

  render() {
    for (const task of MISCHIEF_TASKS) {
      const row = this.panel.querySelector(`[data-task="${task.id}"]`);
      const earned = this.tracker.earned.has(task.id);
      row.classList.toggle('done', earned);
      row.querySelector('b').textContent = `${earned ? '✓' : '○'} ${task.title}`;
    }
    this.panel.querySelector('[data-score]').textContent = `${this.tracker.score} MISCHIEF · ${this.tracker.earned.size} / 3 DISCOVERED`;
  }

  celebrate(task, complete) {
    this.callout.replaceChildren();
    this.callout.append(document.createTextNode(complete ? 'EMPLOYEE OF THE MESS' : task.title.toUpperCase()));
    const sub = document.createElement('small');
    sub.textContent = complete ? 'All three discovered. Reset and try a different way.' : `+${task.points} MISCHIEF`;
    this.callout.append(sub);
    this.callout.style.display = 'block';
    this.calloutTime = 3;
    this.audio.event('accept');
    this.render();
  }

  update(dt, paused) {
    if (this.player.isDriving) this.tracker.clearAttempts();
    this.tracker.update(dt, {
      getPose: handle => this.props.world.getPose(handle), heldHandle: this.player.heldProp,
      groundAt: (x, z) => this.city.findGround(x, z)?.point.y, paused,
    });
    if (!paused) this.calloutTime = Math.max(0, this.calloutTime - dt);
    if (!this.calloutTime) this.callout.style.display = 'none';
    this.panel.hidden = paused;
    this.callout.hidden = paused;
    if (this.reviewOutput) this.reviewOutput.textContent = `REVIEW · ${this.player.mode} / ${this.player.state} · ${paused ? 'paused' : 'live'}\n`
      + `position ${this.player.position.toArray().map(n => n.toFixed(2)).join(', ')}\n`
      + `last ${this.lastAction || 'none'} · held ${this.player.heldProp ?? 'none'}\n`
      + `shove ${this.tracker.shoveAttempt?.age.toFixed(2) ?? '-'} · throw ${this.tracker.throwAttempt?.age.toFixed(2) ?? '-'}\n`
      + `cone ${this.props.world.getPose(this.props.placements[0].handle)?.position.toArray().map(n => n.toFixed(2)).join(', ')} · heading ${this.player.heading.toFixed(2)}`;
  }
}
