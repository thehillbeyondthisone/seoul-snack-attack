import * as THREE from 'three';

// Daltokki is a little paper lantern, drawn in the same ink as the choir.
// Keep her off the sightline and out of the truck's contact geometry.
export function moonRabbit(jumping=false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="384" height="384" aria-hidden="true">
  <defs>
    <radialGradient id="light"><stop offset=".6" stop-color="#ffce39" stop-opacity=".9"/><stop offset="1" stop-color="#ffb94b" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="80" cy="90" r="70" fill="url(#light)"/>
  <g stroke="#2b1834" stroke-linecap="round" stroke-linejoin="round" stroke-width="4">
    <circle cx="80" cy="90" r="55" fill="#ffb834"/>
    <path d="M29 89a52 52 0 0 0 101 15q-55 49-101-15" fill="#fe7545" stroke="none"/>
    <path d="M61 64C21 23 58-20 76 49q14-58 45-38c12 13-16 10-27 51" fill="#fff7df"/>
    <path d="M64 48Q46 10 63 31l8 18m11-1q25-55 33-32Q105 11 91 49" fill="#ff8792" stroke="none"/>
    <path d="M51 115q-1-27 30-27t29 27l-4 13q-24 14-51-1Z" fill="#1fcab3"/>
    <path d="M64 110h31v20H64Z" fill="#ed4a45"/>
    <path d="M75 120h9m-5-4v8" fill="none" stroke="#ffde70"/>
    <path fill="#fff7df" d="${jumping?'M53 115q-45-33-27-41l35 24M102 112q46-23 31-36l-36 20':'M61 103q-24 2-14 16q13 8 21-8M98 103q23-1 17 15q-12 11-22-8'}"/>
    <path d="M40 78q0-36 40-36t40 36c8 37-88 37-80 0Z" fill="#fff7df"/>
    <path d="M45 58q27-10 71 1l2 9q-44-10-77-1Z" fill="#ff4b53"/>
    <path d="M114 57q20-17 23-1l-16 8 15 6q-8 11-22-6Z" fill="#ff4b53"/>
    <path d="M51 89h6m47 0h6" stroke-width="7" stroke="#ff8f91"/>
    <path d="${jumping?'M58 80l6-6 6 6m20 0 6-6 6 6':'M64 77v3m32-3v3'}" stroke-width="5" fill="none"/>
    <path d="M74 87q3 5 6 0 3 5 6 0" fill="none" stroke-width="3"/>
    <path d="M26 40q2 16 13 19-12 4-13 19-3-16-14-19 11-3 14-19ZM130 95q1 13 11 16-10 3-11 16-3-13-12-16 10-3 12-16Z" fill="#fff3af" stroke-width="3"/>
  </g></svg>`;
}

export async function createRabbit({scene,player,night}) {
  const loader=new THREE.TextureLoader();
  const maps=await Promise.all([false,true].map(async state=>{
    const tex=await loader.loadAsync('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(moonRabbit(state)));
    tex.colorSpace=THREE.SRGBColorSpace;
    return tex;
  }));
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:maps[0],depthWrite:false,toneMapped:false}));
  const target=new THREE.Vector3();
  sprite.visible=false;
  sprite.name='달토끼 · Daltokki';
  scene.add(sprite);
  let phase=0, cheer=0;
  function update(dt,beat,cockpit,ready) {
    if (!night.rabbit || cockpit) {sprite.visible=false;return;}
    phase+=dt;
    const {position,heading,driving}=player.playerPose;
    const reduced=night.preferences.reduced;
    cheer=Math.max(0,cheer-dt);
    const pulse=reduced?0:Math.sin(phase*4)*.07+beat*.13+Math.sin(cheer*Math.PI)*.5;
    const side=driving?-1.62:-.86;
    const ahead=driving?-.9:.12;
    target.set(Math.cos(heading)*side+Math.sin(heading)*ahead,
      (driving?.49:1.49)+pulse, -Math.sin(heading)*side+Math.cos(heading)*ahead).add(position);
    const warp=sprite.position.distanceToSquared(target)>16 || !sprite.visible;
    sprite.position.lerp(target,reduced||warp?1:1-Math.exp(-dt*13));
    sprite.visible=true;
    sprite.scale.setScalar((driving?1.24:.78)*(1+pulse*.28+(ready?.15:0)));
    sprite.material.map=maps[+(ready || cheer>0)];
    sprite.material.rotation=reduced?0:Math.sin(phase*3.4)*.1+Math.sin(cheer*Math.PI*2)*.38;
  }
  return {sprite,update,kick(){cheer=1;}};
}
