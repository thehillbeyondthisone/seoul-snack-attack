import * as THREE from 'three';
import {isKorean,t} from './language.js';

// A decal on the radio's existing 210 × 50 mm cutout. The cabin was
// recentered on export, so take our offset from the steering column.
export function createDash({interior,radio,night}) {
  const panel=document.createElement('canvas');
  panel.width=512;panel.height=128;
  const c=panel.getContext('2d'),tex=new THREE.CanvasTexture(panel);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(.222,.059),
    new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
  screen.name='심야 방송 · live cassette';
  const seat=interior.group;
  const wheel=seat.getObjectByName('steering_wheel');
  seat.worldToLocal(wheel.getWorldPosition(screen.position));
  screen.position.add(new THREE.Vector3(-.64,-.031,.201));
  screen.rotation.y=Math.PI;
  seat.add(screen);
  let elapsed=1,prev=null,name='',lastPlay=0;
  function update(dt,frame) {
    if(!seat.visible){elapsed=1;return;}
    elapsed+=dt;
    const {music}=radio;
    const track=music.currentTrack;
    const seconds=music.audio.currentTime||0;
    const label=isKorean() && track.ko?track.ko:track.title;
    const paused=music.muted || music.paused || !music.wantPlaying;
    const reduced=night.preferences.reduced;
    const mode=music.muted?t('MUTE','음소거'):paused?t('PAUSE','일시 정지'):'';
    const changed=prev!==mode || name!==label;
    if(!changed && (elapsed<1/12 || ((paused || reduced) && elapsed<1)))return;
    if(name!==label)lastPlay=0;
    name=label;prev=mode;elapsed=0;
    c.fillStyle='#0f182a';c.fillRect(0,0,panel.width,panel.height);
    c.fillStyle=paused?'#ff8791':'#ffbc38';c.fillRect(10,11,90,106);
    c.font='900 66px Consolas,monospace';c.fillStyle='#21162a';
    c.fillText(String(music.index+1).padStart(2,'0'),18,87);
    c.save();
    c.beginPath();c.rect(116,0,384,92);c.clip();
    c.fillStyle=paused?'#ffccae':'#9affda';
    c.font='900 56px "Malgun Gothic",sans-serif';
    const title=mode || label.toUpperCase();
    const width=c.measureText(title).width;
    if(width<=380 || reduced || mode) c.fillText(title,116,72,380);
    else {
      const period=width+72;
      const offset=Math.max(0,(seconds*82)%(period+124)-124);
      c.fillText(title,116-offset,72);c.fillText(title,116+period-offset,72);
    }
    c.restore();
    const length=music.audio.duration;
    if(Number.isFinite(length) && length>0)lastPlay=Math.min(1,seconds/length);
    const meter=!paused && !reduced;
    const bar=meter?226:370;
    c.fillStyle='#23475a';c.fillRect(118,95,bar,15);
    c.fillStyle='#21f5c0';c.fillRect(118,95,Math.max(4,bar*lastPlay),15);
    if(meter){
      const live=Math.round(Math.min(10,1+frame.energy*10+frame.beat*4));
      for(let i=0;i<10;i++){
        c.fillStyle=i>=live?'#303047':i>7?'#ff6862':'#ffda53';
        c.fillRect(363+14*i,91,10,22);
      }
    }
    tex.needsUpdate=true;
  }
  return {screen,update};
}
