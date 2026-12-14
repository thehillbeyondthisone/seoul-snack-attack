import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {t} from './language.js';
import {FIELD} from './sauna-site.js';
import {eggRoll} from './sauna.js';
import {marketShadows} from './market-shadows.js';

const {clamp,smoothstep}=THREE.MathUtils;
const yAxis=new THREE.Vector3(0,1,0);

// The three songs and towel colours let you recognise who's still rolling.
// Only recolour the dyed cotton. Preserve the stitched badge, hem and shell.
function dye(towel,offset){
  const geometry=towel.geometry=towel.geometry.clone();
  const colors=geometry.getAttribute('color'),ink=new THREE.Color(),hsl={};
  for(let i=0;i<colors.count;i++){
    ink.fromBufferAttribute(colors,i).getHSL(hsl);
    if(hsl.l<.31 || hsl.l>.79 || hsl.h<.87)continue;
    ink.offsetHSL(offset,0,0);
    colors.setXYZ(i,ink.r,ink.g,ink.b);
  }
}

export async function createSaunaEggs({scene,manager,baseUrl,world,night,player,physics,radio,rumble,notice,say,festival,plaza}){
  const asset=await new GLTFLoader(manager).loadAsync(baseUrl+'midnight/midnight-egg.glb');
  const model=asset.scene.getObjectByName('egg');
  const group=new THREE.Group();
  group.name='소금찜질방 · Cold plunge';
  group.visible=false;
  scene.add(group);
  model.material.emissive.setHex(0x251119);
  const clothes=[];
  let entered=false;
  const game=eggRoll({world,physics,player,night,
    onKnock(id,speed){
      radio.sound('egg',id);
      if(speed>4)rumble.pulse('dish');
    },
    onSplash(point,count,first){
      plaza.splash(point);
      rumble.pulse('ring');
      radio.sound('dip',count);
      const line=count===1?t('“Aah. My yolk stopped cooking.”','“휴, 노른자가 더 안 익겠어.”'):
        count===2?t('“Who put ice in the sikhye?”','“식혜에 얼음 넣은 사람 누구야?”'):
        t('“We’re all soft-boiled again!”','“우리 다 반숙으로 돌아왔어!”');
      if(count<3 || !first)notice(count+'/3 · '+line);
      else {
        notice(t('Lamb towel unlocked!','양머리 수건 획득!'));
        say('moon',t('Bori! Those eggs left you their best towel. You can take it off in Options.',
          '보리야! 달걀들이 제일 좋은 수건을 두고 갔어. 양머리는 설정에서 벗을 수 있어.'));
        festival.burst(point,1.06);
      }
    },
    onReplay(){notice(t('Fresh batch! Your towel is yours to keep.','새 달걀이 나왔어요! 양머리 수건은 그대로예요.'));}
  });
  const shadows=[],actors=game.eggs.map(e=>{
    const actor=new THREE.Group(),body=model.clone(),eyes=body.getObjectByName('eggEyes');
    const towel=body.getObjectByName('eggTowel');
    if(e.i)dye(towel,e.i===1?-.43:-.22);
    body.position.y=-1.14;
    body.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
    actor.add(body);group.add(actor);
    shadows.push({center:e.center,dish:{size:new THREE.Vector3(1.93,2.26,1.93)},matrix:new THREE.Matrix4()});
    return {actor,eyes,towel,capY:towel.position.y,heading:Math.PI/2};
  });
  const contacts=marketShadows(group,world,shadows);
  const spin=new THREE.Quaternion(),face=new THREE.Quaternion(),up=new THREE.Vector3();
  function fit(helmet,cab) {
    // Reuse each helmet's own enamel material so the cockpit cutaway
    // cannot make a towel on foot (or a whole egg) transparent.
    const cap=model.getObjectByName('eggTowel').clone();
    cap.name='양머리 · rolled towel';
    cap.material=helmet.material;
    cap.scale.setScalar(cab?.414:.475);
    cap.position.set(0,cab?.331:.35,.034);
    cap.castShadow=!cab;
    helmet.add(cap);
    clothes.push(cap);
  }
  function wear(){
    for(const cap of clothes)cap.visible=game.complete && night.preferences.towel;
  }
  function dress(bori,truck){
    fit(bori.rig.helmet,false);
    fit(truck.group.getObjectByName('보리 · driver').getObjectByName('helmet'),true);
    wear();
  }
  function update(dt,reduced,beat) {
    wear();
    const p=player.activePosition;
    if(!entered && game.inField && !game.complete){
      entered=true;
      say('moon',t('The sauna eggs are cooking in their own shells! Roll all three into the cold bath. Watch those pink edges.',
        '찜질방 달걀들이 완숙이 되겠어! 세 알 다 냉탕으로 굴려 줘. 분홍색 선에 닿으면 튕겨 나와!'));
    }
    group.visible=Math.abs(p.x-FIELD.x)<151 && Math.abs(p.z-FIELD.z)<134;
    if(!group.visible)return;
    const near=game.closestEgg();
    for(const e of game.eggs){
      const {actor,eyes,towel,capY}=actors[e.i];
      const aim=Math.atan2(p.x-e.center.x,p.z-e.center.z);
      const gap=aim-actors[e.i].heading;
      const t=game.time,hit=t-e.hit,dip=t-e.dipped;
      actors[e.i].heading+=Math.atan2(Math.sin(gap),Math.cos(gap))*(1-Math.exp(-4*dt));
      face.setFromAxisAngle(yAxis,actors[e.i].heading);
      spin.copy(e.rotation);
      if(reduced)spin.identity();
      actor.quaternion.copy(spin).multiply(face);
      // As the ovoid rolls, raise it just enough to keep the tip in
      // contact with the tiles. The soft wool compresses under the shell.
      const tip=up.copy(yAxis).applyQuaternion(actor.quaternion).y;
      const roll=.15*(Math.abs(tip)-1)+.18*Math.max(0,-tip);
      const blink=clamp(Math.abs((t+e.i*.82)%3.7-2)*13,.06,1);
      eyes.scale.y=hit<.27 || dip<.62?.07:e.cool?.26:blink;
      actor.position.copy(e.center);
      actor.position.y+=roll;
      const press=reduced || hit>1.5?0:.19*Math.sin(17*hit)*Math.exp(-5*hit);
      actor.scale.set(1+press*.36,1-press,1+press*.36);
      actor.position.y-=press;
      if(e.cool){
        actor.position.y-=.44*smoothstep(dip,0,.29);
        if(!reduced)actor.position.y+=.1*Math.sin(t*2.6+e.i)+.08*beat;
      }
      towel.position.y=capY+(reduced?0:e===near?.043*beat:.013*Math.sin(t*3.5+e.i));
    }
    contacts.update(p);
  }
  return Object.assign(game,{group,actors,dress,wear,update});
}
