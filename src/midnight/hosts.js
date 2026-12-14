import { MathUtils, Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Shop-local XYZ anchors on the existing wooden counters. The cup fits
// between the plated snacks. The pancake stands outside the serving glass.
const counters = [
  ['patchwork-pocha', 'tteok', -.88, 1.57, 2.17, 1],
  ['moon-hotteok', 'honey', .49, 1.23, 5.295, -1],
];

export async function createHosts({world, scene, manager, baseUrl, player}) {
  const {scene: source} = await new GLTFLoader(manager).loadAsync(baseUrl + 'midnight/midnight-hosts.glb');
  const hosts = counters.map(([id, name, x, y, z, side]) => {
    const lot = world.placements.find(p => p.id === id);
    const stand = new Group();
    stand.name = 'Host-' + id;
    stand.rotation.y = lot.angle;
    stand.position.set(lot.x, lot.y, lot.z);
    stand.translateX(x).translateY(y).translateZ(z);
    const body = source.getObjectByName(name);
    body.position.set(0, 0, 0);
    stand.add(body);
    scene.add(stand);
    const part = suffix => body.getObjectByName(name + suffix);
    const eyes = part('Eyes'), smile = part('Smile'), wave = part('Wave'), tool = part('Tool');
    const frontX = Math.sin(lot.angle), frontZ = Math.cos(lot.angle);
    let clock = side > 0 ? 0 : 1.8;
    let near = 0, thanks = 0;
    function update(dt, {beat=0, reduced=false}) {
      const dx = player.activePosition.x - stand.position.x;
      const dz = player.activePosition.z - stand.position.z;
      const d = Math.hypot(dx, dz);
      stand.visible = d < 90;
      if (dt <= 0 || !stand.visible) return;
      clock += dt;
      const forward = dx*frontX + dz*frontZ;
      const look = Math.atan2(dx*frontZ - dz*frontX, Math.max(1, forward));
      const greet = forward > -1 ? 1 - MathUtils.smoothstep(d, 6, 14) : 0;
      near = MathUtils.damp(near, greet, 6, dt);
      thanks = Math.max(0, thanks-dt);
      const motion = reduced ? 0 : 1;
      const cheer = motion * Math.sin(thanks * Math.PI / 1.6);
      const hop = cheer * Math.abs(Math.sin(thanks * Math.PI * 2.5));
      const sway = Math.sin(clock*(side===1 ? 4.6 : 3.1));
      const pulse = motion * (.012*sway + .026*beat);
      // The cup calls out in short bursts. The pancake gives a slow bow.
      const bow = side < 0 ? .10*cheer : 0;
      body.position.y = .125*hop;
      body.rotation.y = motion * near * MathUtils.clamp(look, -.18, .18);
      body.rotation.x = bow + pulse;
      body.rotation.z = side * (.036*hop + pulse*.6);
      body.scale.y = 1 + pulse - hop*.025;
      eyes.scale.y = reduced ? 1 : MathUtils.clamp(Math.abs(clock%3.47 - 1.06)*15, .08, 1);
      smile.scale.set(1+.2*cheer, 1+.32*cheer+(side>0 ? pulse*8 : 0), 1);
      const hello = Math.max(near, cheer);
      wave.rotation.z = side * motion * (-.48 + hello*(.74 + .39*Math.sin(clock*(side>0 ? 11 : 7))));
      tool.rotation.z = -side * (.25*cheer + motion*(.065*sway + .08*beat));
      tool.rotation.x = .25*cheer;
    }
    return {district:lot.districtId, update, cheer() { thanks = 1.6; }};
  });
  return {
    update(dt, frame) { for (const host of hosts) host.update(dt, frame); },
    celebrate(districtId) { hosts.find(h => h.district === districtId)?.cheer(); },
  };
}
