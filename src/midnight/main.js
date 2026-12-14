import * as THREE from 'three';
import { createMokpoWorld } from '../world/mokpo-study.js';
import { bathColliders } from './sauna-site.js';
import { galchiSite,galchiColliders } from './galchi-site.js';
import { createGalchi } from './galchi.js';
import { createSaunaDrive } from './sauna-drive.js';
import { createSaunaPlaza } from './sauna-plaza.js';
import { createSaunaHouse } from './sauna-house.js';
import { createSaunaEggs } from './sauna-eggs.js';
import { createLastBus } from './octobus.js';
import { createOctoRoute } from './opus-route.js';
import { createOctoRider } from './octo-rider.js';
import { createOctoSigns } from './opus-signs.js';
import { createOctoArt } from './octo-art.js';
import { loadValleyBuildings } from '../world/rural-valley.js';
import { createMokpoArtTextures } from '../world/mokpo-neighborhood-art.js';
import { createRuralSurfaceTextures } from '../world/rural-surface-detail.js';
import { VehiclePhysics } from '../vehicle/physics.js';
import { midnightParams, MidnightControls } from './handling.js';
import { getVehicle } from '../game/data/vehicles.js';
import { loadVehicle } from '../vehicle/vehicle.js';
import { loadInterior } from '../vehicle/interior.js';
import { roadCamera } from './road-camera.js';
import { Input } from '../core/input.js';
import { PlayerCharacter } from '../character/controller.js';
import { OnFootCamera } from '../character/camera.js';
import { createMokpoActivities } from '../game/mokpo-activities.js';
import { mokpoInteraction, useMokpoInteraction } from '../game/mokpo-interactions.js';
import { createCourierGear } from '../game/courier-gear.js';
import { Night, Karaoke, byId } from './night.js';
import { createMarket } from './market.js';
import { createFestival } from './festival.js';
import { createRadio } from './radio.js';
import { createOrders } from './orders.js';
import { createCargo } from './cargo.js';
import { createNeighborhood, PopJump } from './neighborhood.js';
import { createHUD } from './hud.js';
import { sticker } from './characters.js';
import { truckCutaway,avoidSnacks } from './foot-camera.js';
import { createBowling } from './bowling.js';
import { createUnclaimed } from './unclaimed.js';
import { dressCourier } from './courier.js';
import { createHosts } from './hosts.js';
import { createFlour } from './flour.js';
import { createFoley } from './foley.js';
import { createTidalWake } from './tidal-wake.js';
import { createTread } from './tread.js';
import { createShoal } from './shoal.js';
import { createShoreVerge } from './shore-verge.js';
import { seatDriver } from './cab.js';
import { createRacer } from './racer.js';
import { createRally } from './rally.js';
import { footInput } from './foot-input.js';
import { createFootRest } from './foot-rest.js';
import { createFootfall } from './footfall.js';
import { createTumble } from './tumble.js';
import { createSpill } from './spill.js';
import { createParking } from './parking.js';
import { createPhoto } from './photo.js';
import { createTailLights } from './tail-lights.js';
import { createSignShop } from './sign-shop.js';
import { installSaveGuard } from './save-guard.js';
import { createSteam } from './steam.js';
import { createSteamArt } from './steam-art.js';
import { createRabbit } from './moon-rabbit.js';
import { createWindows } from './windows.js';
import { createBand } from './band.js';
import { createTigerTrial } from './tiger.js';
import { createTigerArt } from './tiger-art.js';
import { createPercussion } from './percussion.js';
import { createDash } from './dash.js';
import { createMitts } from './mitts.js';
import { createGearPose } from './gear-pose.js';
import { createRumble } from './rumble.js';
import { t,setKorean } from './language.js';

const $ = id => document.getElementById(id);
const STEP = 1/120;
$('mascot').innerHTML = sticker('cake',true);
function fail(error) {
  console.error(error);
  $('error').hidden = false;
  $('why').textContent = error.message+' · '+t('Please use a WebGL 2 browser and launch the game through the included server.','동봉된 서버로 게임을 실행하고 WebGL 2를 지원하는 브라우저를 사용하세요.');
}
async function boot() {
  let hud, storage;
  try { storage = localStorage; } catch { /* Allow a private session. */ }
  const input = new Input();
  input.setTouchSuspended(true);
  const night = new Night(storage, (stamp,chapter) => {
    hud?.award(stamp, chapter);
    festival.burst(player.activePosition, .8);
    radio.sound('stamp');
  }, matchMedia('(prefers-reduced-motion: reduce)').matches, input.touch.detected);
  const prefs = night.preferences;
  setKorean(prefs.korean);
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('app').append(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); fail(Error('The graphics device lost its connection.'));
  });
  const camera = new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.1,2200);
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  sun.position.set(-300,600,250); sun.target.position.set(-50,15,200);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-400,right:400,top:400,bottom:-400,near:1,far:1200});
  sun.shadow.normalBias=.2; sun.shadow.bias=-.0001;
  scene.add(hemi,sun,sun.target);
  const resize = () => {
    camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, prefs.low ? 1 : 1.5) * (prefs.low ? .8 : 1));
    renderer.setSize(innerWidth,innerHeight);
  };
  resize();
  const baseUrl = import.meta.env.BASE_URL;
  const manager = new THREE.LoadingManager(), def = getVehicle('pocha');
  const response = await fetch(baseUrl+'data/mokpo-study.json');
  if (!response.ok) throw Error('Unable to load the neighborhood.');
  const data = await response.json();
  $('load-label').textContent=t('Opening the night market…','야시장 문을 여는 중…');
  const [assets,truck,interior] = await Promise.all([
    loadValleyBuildings(manager,{placements:data.placements,districts:data.districts},baseUrl),
    loadVehicle(manager,def),loadInterior(manager,def)]);
  const stalls=galchiSite(data.route.points);
  const world = createMokpoWorld(data,{buildings:assets.group,metadata:assets.metadata,apronBlend:10,
    extraCollision:[...bathColliders(),...galchiColliders(stalls)],
    artTextures:createMokpoArtTextures(),surfaceTextures:createRuralSurfaceTextures()});
  truck.makeover?.setEnabled(true);
  scene.add(world.group,truck.group);
  world.group.traverse(o=>{if(o.isMesh){o.receiveShadow=o.name!=='Sea level · visual';o.castShadow=o.name.startsWith('mokpo-');}});
  truck.group.traverse(o=>{if(o.isMesh) o.castShadow=o.receiveShadow=true;});
  truck.group.add(interior.group); interior.setVisible(false);
  const physics = new VehiclePhysics(world);
  Object.assign(physics.params,midnightParams(def)); physics.attach(truck);
  const drive = new MidnightControls();
  const parking = createParking(physics,drive);
  const foot = new OnFootCamera(camera,world);
  const notice = message => hud?.notice(message);
  const say = (id,line) => hud?.say(id,line);
  const player = new PlayerCharacter({scene,city:world,phys:physics,getVehicleDef:()=>def,gameplayProfile:'stunt',
    hud:{toast:(ko,en,kind)=>{
      // The live action hint already handles getting out, getting in,
      // throwing and recovering. Preserve any error from the controller.
      if(kind==='bad')notice(t(en,ko));
    }}});
  const spill=createSpill(player,createFootRest(player));
  const road=roadCamera({camera,world,input,truck,interior,physics,player,prefs});
  const {chase,seat:cockpitCam,view}=road;
  const rumble=createRumble(input,prefs);
  const shared = {scene,world,physics,player,manager,baseUrl,night,camera,renderer,truck,sun,hemi,notice,say};
  const festival = createFestival(shared);
  const verge = createShoreVerge(shared);
  const saunaDrive=createSaunaDrive({...shared,festival});
  const plaza=createSaunaPlaza({...shared,festival});
  const route=createOctoRoute(world);
  const bus=createLastBus({...shared,route,onEvent:busEvent});
  const busSigns=createOctoSigns({...shared,route});
  const neighbors=createWindows(shared);
  const flour = createFlour(shared);
  const jump = new PopJump(shared);
  const radio = createRadio({night, onToggle: suspend, onTape(title,i,paused,muted) {
    $('now').textContent = `${muted?t('Muted','음소거'):paused?t('Paused','일시 정지'):'P  /  '+String(i+1).padStart(2,'0')}   ${title}`;
  }});
  $('load-label').textContent=t('Checking the supper bell…','야식 종을 조율하는 중…');
  const percussion=createPercussion();
  const galchi=createGalchi({...shared,radio,percussion},stalls);
  const dash=createDash({interior,radio,night});
  const tiger=createTigerTrial({world,player,physics,reduced:()=>prefs.reduced,onAction:tigerEvent,
    allowed:()=>prefs.tiger && !rally.current && !steam.active && !bowl.snapshot().inBox});
  const [market,street,activities,bowl,bori,hosts,racer,rabbit,band,tigerArt,shoal,saunaHouse,sauna,busArt] = await Promise.all([
    createMarket({...shared,tiger,onEvent:marketEvent}),
    createNeighborhood({...shared,radio,festival}),
    createMokpoActivities({...shared,onNotice:notice}),
    createBowling({...shared,best:night.run.stats.bowling,onResult:({score,label})=>{
      night.record('bowling',score);
      if (score>=3) night.stamp('bowling');
      notice(label+' · '+score+t('/6 pins',' / 6핀'));radio.sound('sell');
    }}),
    dressCourier(shared),createHosts(shared),createRacer(shared),createRabbit(shared),createBand(shared),
    createTigerArt(shared,tiger),createShoal({...shared,radio,festival,rumble}),
    createSaunaHouse(shared),
    createSaunaEggs({...shared,radio,rumble,festival,plaza}),
    createOctoArt(shared,bus),busSigns.ready,
  ]);
  busSigns.mount(busArt.coach);
  const gear = await createCourierGear({...shared,activities,onNotice:notice});
  const gearPose=createGearPose({...shared,bori,gear,activities});
  const footfall=createFootfall({...shared,bori});
  const tumble=createTumble({...shared,bori});
  const cargo=createCargo({...shared,gear,bori});
  const orders = createOrders({...shared,radio,cargo,onHandoff:id=>{hosts.celebrate(id);rumble.pulse('serve');}});
  const rally=createRally({...shared,street,racer,radio});
  const driver=seatDriver({truck,interior,cameraRig:cockpitCam,bori});
  sauna.dress(bori,truck);
  const mitts=createMitts({interior,bori,truck,physics});
  const cutaway=truckCutaway(truck);
  const tailLights=createTailLights({...shared,cutaway});
  player.propFacade = activities.propFacade;
  avoidSnacks(market.group);
  const foley=createFoley({...shared,gear,bus});
  const wake=createTidalWake({...shared,radio});
  const tread=createTread(shared);
  const steam=createSteam({...shared,gear,street,radio,rumble});
  const steamArt=createSteamArt({...shared,street});
  const lost = createUnclaimed({...shared,activities,gear});
  const rider=createOctoRider({...shared,bori,bus,foot});
  function busEvent(id,stop){
    if(id==='hail'){
      market.cancel();market.cheese.clear();gear.setHeld(false);
      actions.clear();pendingBell=false;spill.reset();
      radio.sound('fare');rumble.pulse('ring');
    }else if(id==='open'){
      radio.sound('doors');
    }else if(id==='stop'){
      radio.sound('request');rumble.pulse('bell');
      notice(t('Stop requested · ','하차 예약 · ')+byId[stop.id].name);
    }else if(id==='leap'){
      notice(t('Off at the next puddle!','물웅덩이에서 하차합니다!'));
      radio.sound('pop');flour.launch();
    }else if(id==='arrive'){
      radio.sound('doors');
      notice(t('Now arriving · ','이번 정류장은 ')+byId[stop.id].name);
    }else if(id==='land'){
      rumble.pulse('land');radio.chime(5);
    }
  }
  const queued = new Set(), held = new Set();
  let stage='title', karaoke=null, accumulator=0;
  let last=performance.now(), pendingBell=false, bailed=false, laneTimer=0, inLane=false;
  function tigerEvent(id,d) {
    if(id==='beg'){
      radio.sound('tiger');
    } else if(id==='bite'){
      radio.sound('bite',d.hits);
      rumble.pulse('ring');
    } else {
      const best=d.hits>night.run.stats.tiger;
      if(d.hits){
        night.record('tiger',d.hits);
        festival.burst(d.point,Math.min(1.4,.5+d.hits*.15));
        radio.sound(d.hits>=3?'sell':'stamp');
      }
      const line=!d.hits?t('I said rice cake. That was air.','떡을 달랬더니 바람을 줬네!'):
        d.spicy?t('HOT! Fetch the milk union!','매워! 바나나 우유 노조 좀 불러 줘!'):
        d.perfect?t('I even ate the receipt.','영수증까지 먹어 버렸네.'):
        t('I saved the plates for you.','접시는 돌려줄게.');
      notice(t('Tiger','호랑이')+'  '+d.hits+'/'+d.count+'  ·  '+line+(best?t('  ★ Best!','  ★ 신기록!'):''));
    }
  }
  function marketEvent(id,d) {
    if(id==='cheese'){
      radio.sound('stretch',d.count);
      rumble.pulse('dish');
      if(d.count===1)notice(t('Extra cheese! Brush another snack to link it.','치즈 추가! 다른 간식에 닿으면 줄줄이 붙어요.'));
      else hud.combo(d.count,'치즈 추가!');
      return;
    }
    if (id==='bell') {
      radio.sound('bell'); street.ring(); bori.cheer();neighbors.ring();band.ring();
      shoal.ring(street.near?.id);
      sauna.ring(d.charged);
      galchi.ring();
      if(road.cockpit && !prefs.reduced)interior.bump(d.charged?3.2:1.7);
      rumble.pulse(d.charged && d.count?'fling':'bell');
      if (lost.ring(street.near?.id)) hud.caseChanged();
      if (d.charged && d.count>=3) night.stamp('fling');
      if (d.charged && d.count) night.sample(d.style);
      if (d.count) hud.combo(d.combo, '야식 배달!');
    } else if (id==='ferment') {
      say('kimchi',t('The jars are hatching. I repeat, THE JARS ARE HATCHING.','장독에서 뭔가 깨어나고 있어요. 다시 말합니다. 장독이 부화하고 있어요!'));
      radio.sound('pop');
    } else {
      if (id==='smash' && d.source==='truck') night.stamp('strike');
      if (id==='chain' || id==='pop') night.stamp('chain');
      if(d.source==='truck' || d.source==='foot')rumble.pulse('dish');
      radio.sound(id==='pop'?'pop':'impact',1.1); hud.combo(d.combo,d.ko);
    }
    if (d.combo>=6) night.stamp('six');
    if (d.combo>night.run.stats.combo) night.record('combo',d.combo);
  }
  const padBell = () => !!input.gamepad?.buttons[10]?.pressed;
  const bellEdge = () => input.pressed('KeyQ') || input.gamepadEdge.has(10) || queued.delete('bell');
  const press = action => {
    const queuedPress = queued.delete(action);
    return input.pressed(action) || queuedPress;
  };
  const actions=footInput(input,press,queued);
  function syncTruck(dt) {
    truck.group.position.copy(physics.meshPosition); truck.group.quaternion.copy(physics.quaternion);
    truck.update(dt,physics); truck.setBraking(physics.controls.brake>.1); interior.update(dt,physics);
  }
  function spawn(id) {
    const s=world.districtSpawn(id);
    physics.place(s.position,s.heading-(id==='mokpo-upper'?.5:0));
    parking.settle(STEP);
    syncTruck(0); view(false);
  }
  function preferences() {
    sauna.wear();
    document.body.classList.toggle('reduced',prefs.reduced);
    renderer.shadowMap.enabled=!prefs.low;
    physics.wetness=prefs.wet?1:0; radio.sync(); resize();
  }
  function suspend() {
    road.cancel();
    rumble.stop();
    document.exitPointerLock?.();
    input.keys.clear(); input.endFrame(); input.consumeLookAxes(0);
    drive.reset(); accumulator=0; last=performance.now(); held.clear(); queued.clear();
    pendingBell=false; actions.clear(); market.cancel(); bowl.cancel(); gear.setHeld(false);
    input.setTouchSuspended(true);
  }
  function shot(frame) {
    camera.position.copy(frame.position); camera.up.set(0,1,0); camera.lookAt(frame.target);
    camera.fov=frame.fov; camera.updateProjectionMatrix();
  }
  function start(fresh) {
    night.checkSave();
    if(night.stale)return;
    const first=fresh || !night.run.started;
    if (fresh) {night.newGame();street.ghost.reset(true);} else night.start();
    runtime.signs.restore();
    sauna.reset();sauna.wear();
    stage='roam'; suspend(); radio.start(); orders.init();
    if (night.run.checkpoint==='mokpo-upper') spawn(night.run.checkpoint);
    else view(false);
    hud.play();
    if (first) say('moon',t('Bori! DJ Dal here. I’m the moon. I’m starving. Could you bring me some tteokbokki?','보리야! 나 DJ 달이야. 배가 고파서 자꾸 초승달이 돼. 떡볶이 좀 갖다줄래?'));
    else say('moon',night.has('star')?t('You’re back! The night shift never ends.','다시 왔구나! 우리 야시장은 문 닫는 법이 없지.'):t('Welcome back to the night shift.','다시 만났네. 오늘 밤도 잘 부탁해!'));
  }
  function recover() {
    spill.reset();
    bus.reset();rider.reset();
    tread.reset();
    steam.reset(); gear.reset(); jump.reset(); flour.reset(); rally.reset(); bailed=false; street.circuit.reset();street.ghost.reset();
    // R brings the courier back to the truck even after a long downhill bail.
    player._setMode('driving'); player.state='driving';
    player.velocity.set(0,0,0); player.grounded=false;
    physics.resetToRoad(); parking.settle(STEP);
    market.reset(); bowl.reset(); sauna.reset(); syncTruck(0); view(false);
    notice(t('Back on the road · order kept','도로 복귀 · 주문 유지'));
  }
  function beginSong() {
    stage='song'; suspend(); flour.reset(); karaoke=new Karaoke();
    hud.karaoke(karaoke);
    shot(festival.finaleShot());
  }
  function finishSong() {
    if(!karaoke.assisted)night.record('score',karaoke.score);
    night.stamp('star');
    stage='end'; suspend(); hud.ending(karaoke);
  }
  function resumeRoaming() {
    stage='roam'; suspend(); karaoke=null;
    if (player.isDriving) view(false); else {foot.setHeading(player.heading);foot.update(0,player);}
    hud.play();
  }
  function encore() {
    resumeRoaming();
    say('moon',t('Feast mode! Double bell range. Hold it a little longer near the snacks. Someone else is hungry.','잔치 모드! 종소리는 두 배 멀리! 간식 옆에서 조금 더 길게 눌러 봐. 배고픈 친구가 또 있대.'));
  }
  const runtime={...shared,market,street,gear,cargo,activities,festival,radio,orders,jump,input,queued,held,bowl,lost,hosts,flour,racer,rally,foley,wake,shoal,tailLights,tread,saunaDrive,saunaHouse,sauna,plaza,
    start,suspend,preferences,encore,resumeRoaming,recover,cutaway,interior,beginSong,steam,steamArt,rabbit,neighbors,band,percussion,dash,mitts,tiger,tigerArt,verge,footfall,spill,bori,bus,busSigns,busArt,galchi,
    returnFromPhoto(){truck.makeover?.update();hud.open('pause');},
    get stage(){return stage;}, get karaoke(){return karaoke;},
    get paused(){return night.stale || !!hud?.tab || runtime.photo?.active || radio.deck.isOpen() || document.hidden;},
    get cockpit(){return road.cockpit;},get rear(){return road.rear;},
  };
  runtime.signs=createSignShop(runtime);
  hud = createHUD(runtime);
  runtime.photo=createPhoto(runtime);
  player.onModeChange=mode=>{
    input.touch.setGameplayMode(mode); drive.reset(); held.clear(); queued.clear(); actions.clear(); gear.onModeChange();
    if (!player.isDriving) view(false);
    const target=orders.delivery?.target;
    if (mode==='onFoot' && !player.isStunting && target && target.distanceTo(player.position)<22) {
      const d=target.clone().sub(player.position); player.heading=Math.atan2(d.x,d.z);
    }
    foot.setHeading(player.heading);
  };
  player.stuntCompleted=()=>{if (bailed) night.stamp('bail'); bailed=false;};
  physics.onCrash=severity=>{
    if (!prefs.reduced) {chase.onCrash(severity);cockpitCam.onCrash(severity);if(road.cockpit)interior.bump(severity);}
    radio.sound('impact',Math.min(2,severity/5));
    if(player.isDriving)rumble.pulse('hit',Math.min(1.25,severity/9));
  };
  const selectGear=['tray','umbrella','tow'];
  function roam(dt) {
    const delivery=orders.delivery;
    if (press('reset')) recover();
    // Switching tapes is legal during a charged throw. The recipe used is
    // the one on deck at release, including when the music has been paused.
    const previous=press('BracketLeft') || (player.isDriving && input.gamepadEdge.has(13));
    const next=press('BracketRight') || (player.isDriving && input.gamepadEdge.has(5));
    if(previous!==next) {
      if(previous)radio.music.previous();else radio.music.next();
      radio.sound('page');notice(radio.music.currentTrack.title+'  ·  '+radio.effect.label);
    }
    if(press('KeyN')) {
      if(radio.music.wantPlaying)radio.music.pause();else radio.music.resume();
    }
    road.controls(dt,press('KeyC'));
    if (press('camAngle')) {
      chase.angleIndex=(chase.angleIndex+1)%3; chase.orbitPitch=0;
      prefs.angle=chase.angleIndex; night.save(); notice(t(chase.angle.en+' camera','카메라 · '+chase.angle.ko));
    }
    const riding=bus.active;
    if (player.mode==='onFoot' && !steam.active && !riding) {
      for (let i=0;i<3;i++) if (press('Digit'+(i+1))) gear.select(selectGear[i]);
      if (press('gearCycle')) gear.cycle();
      if (press('ability')) gear.use();
    }
    gear.setHeld(!riding && (!!steam.active || held.has('ability') || input.held('ability')));
    if (press('gearRecall') && !steam.active && !riding) gear.recall();
    if (riding) {
      if(bellEdge())bus.request();
      if(press('accept') || press('interact') || press('jump'))bus.leap();
      queued.clear();pendingBell=false;
    }
    if (!riding && press('interact') && !steam.active) {
      if (player.isDriving) {
        if (physics.speedKmh>10) bailed=player.bailVehicle();
        else player.exitVehicle();
      } else if (player.mode==='onFoot' && !player.beginEnterVehicle()) notice(
        input.touch.enabled && input.mode!=='gamepad'?t('Get closer to the truck or tap reset','트럭 가까이 가거나 복귀 아이콘을 누르세요'):
          t('Move closer to the truck · R / Y to recover','트럭 가까이 가세요 · R / Y로 복귀'));
    }
    if (!riding && (press('KeyK') || queued.delete('jumpPower') || input.gamepadEdge.has(9)) && !steam.active) {
      const extra=jump.ready;
      const issue=jump.launch();
      if (issue) notice(issue);
      else {
        radio.sound('pop'); flour.launch();rumble.pulse('pop');shoal.pop();
        if(extra) {
          rabbit.kick();festival.burst(player.activePosition,.65);
          radio.chime(3);radio.chime(6,.11);
        }
      }
    }
    if (!riding && bellEdge()) pendingBell=true;
    const bellDown=!riding && (input.keys.has('KeyQ') || padBell() || held.has('bell'));
    const interact=!riding && press('accept') && !steam.active &&
      (player.isStunting || !market.stringDish());
    const raw=player.isDriving ? {throttle:input.actionValue('throttle'),brake:input.actionValue('brake'),
      steer:input.steerAxis(),handbrake:input.isDown('handbrake') || held.has('trick')} : {throttle:0,brake:0,steer:0,handbrake:true};
    if(!riding && !player.isDriving && !steam.active)actions.sample();
    else queued.delete('trick');
    const wind=steam.active?input.moveAxes():null;
    accumulator+=dt;
    while (accumulator>=STEP) {
      parking.step(STEP,raw,player.isDriving,jump.flight!=null);
      bus.fixed(STEP);
      shoal.fixed(STEP);
      gear.beforeCharacterFixed(STEP);
      steam.beforeFixed(STEP,wind);
      if(!bus.active)spill.tick(STEP,actions.controls,steam.active?.dir || foot.forward);
      actions.clear();
      activities.updateFixed(STEP);
      gear.afterPhysicsFixed(STEP);
      steam.afterFixed();
      const bowling=bowl.fixed(STEP,pendingBell || bellDown);
      market.fixed(STEP,!bowling && (pendingBell || bellDown),night.has('star'),radio.style,bus);
      sauna.fixed(STEP);
      galchi.fixed(STEP);
      pendingBell=false;
      const airborne=jump.flight>.2;
      jump.fixed(STEP);
      if(airborne && jump.flight===null && player.isDriving && physics.groundedWheels>=2)rumble.pulse('land');
      delivery.stepFood(STEP);
      accumulator-=STEP;
    }
    bori.update(prefs.reduced?0:musicFrame.beat,gear);
    player.updateVisual(dt);
    footfall(dt);
    activities.update(dt,{paused:false}); gear.update(dt,{paused:false});
    if (lost.update()) hud.caseChanged();
    bowl.update(dt,prefs.reduced,musicFrame.beat);
    const lane=bowl.snapshot();
    gearPose(dt,lane);
    tumble(dt);
    rider.pose(dt,prefs.reduced?0:musicFrame.beat);
    market.cheese.pose(bori.rig.case);
    market.update(dt,prefs.reduced);
    tigerArt.update(dt,prefs.reduced);
    const interaction={player,delivery,activities};
    if (interact && !player.isStunting) {
      if (!street.ghost.active && rally.available()) rally.start();
      else if (steam.available()) {
        if (steam.launch()) {
          foot.setHeading(player.heading);
          flour.launch();
        }
      }
      else if (lane.inBox && bowl.rerack()) radio.sound('page');
      else if (hud.canSing()) { beginSong(); return; }
      else if (bus.available()){
        if(player.heldProp!=null || gear.tow.snapshot().attached)notice(t('Let go of the crate before boarding.','상자를 내려놓고 견인 줄을 풀어 주세요.'));
        else bus.board(bus.available());
      }
      else if (!useMokpoInteraction(interaction)) notice(!player.isDriving?t('Face the marker and move closer.','표시를 바라보고 더 가까이 가세요.'):
        input.touch.enabled && input.mode!=='gamepad'?t('Park and tap the door to step out.','주차한 뒤 문 아이콘을 눌러 내리세요.'):
          t('Park and step out with F / B.','주차한 뒤 F / B로 내리세요.'));
    }
    orders.update(dt);
    syncTruck(dt);
    const look=road.lookAxes(dt), cockpit=road.cockpit;
    if (lane.inBox && !inLane) laneTimer=.6;
    inLane=lane.inBox;
    laneTimer=Math.max(0,laneTimer-dt);
    if (lane.inBox && (laneTimer>0 || lane.aiming || lane.state==='rolling')) {
      foot.yaw=THREE.MathUtils.damp(foot.yaw,foot.yaw+Math.atan2(Math.sin(bowl.heading+Math.PI-foot.yaw),Math.cos(bowl.heading+Math.PI-foot.yaw)),11,dt);
      foot.pitch=THREE.MathUtils.damp(foot.pitch,.48,9,dt);
    }
    if(!rider.frame(dt,look)){
      if (steam.active)steam.frame(camera,dt);
      else if (!player.isDriving) foot.update(dt,player,look);
      else road.frame(dt,look);
    }
    if(!road.rear)tigerArt.frame(camera,cockpit,prefs.reduced);
    cutaway(player,camera,dt);
    camera.updateMatrixWorld();
    street.update(dt,musicFrame,cockpit);
    shoal.update(dt);
    shoal.frame(dt,musicFrame.beat);
    verge.update(dt);
    galchi.update(dt,musicFrame);
    saunaDrive.update(dt,prefs.reduced);
    saunaHouse.update(dt,prefs.reduced);
    plaza.update(dt,prefs.reduced);
    sauna.update(dt,prefs.reduced,musicFrame.beat);
    busArt.update(dt,musicFrame.beat);
    busSigns.update(dt,bus,prefs.reduced);
    band.update(dt,{beat:musicFrame.beat,reduced:prefs.reduced,percussion});
    rabbit.update(dt,musicFrame.beat,cockpit,jump.ready);
    rally.update(dt,musicFrame.beat);
    flour.update(dt,{...musicFrame,track:radio.music.index,reduced:prefs.reduced,cockpit});
    steamArt.update(dt,{beat:musicFrame.beat,reduced:prefs.reduced,near:steam.near,active:steam.active});
    const a=activities.snapshot(),g=gear.snapshot();
    if (a.watered.length===2) night.stamp('water');
    if (a.landings) night.stamp('toss');
    if (a.discovered) night.stamp('view');
    if (g.tray.courierBounces) night.stamp('spring');
    if (g.umbrella.glideSeconds>.18) night.stamp('glide');
    if (g.tow.source==='truck' && player.isDriving && physics.speedKmh>5) night.stamp('tow');
    hud.update(dt,{a,g,m:market.snapshot(),lane,selection:mokpoInteraction(interaction)});
  }
  function sing(dt) {
    const done=karaoke.update(dt);
    const next=karaoke.notes.find(n=>!n.result);
    const ring=bellEdge() || press('accept') || press('sing') || (prefs.assist && next?.at<=karaoke.time);
    if (ring && karaoke.cooldown<=0) {
      const note=karaoke.ring(prefs.assist);
      radio.hit(note);
      if(note && !prefs.assist)rumble.pulse('note');
      if (note) festival.burst(player.activePosition,1);
    }
    hud.perform(karaoke);
    if (done) finishSong();
  }
  let musicFrame={beat:0,energy:0};
  // The sun stays fixed. Only roaming moves shadow casters. A photo swaps
  // the cab for the truck exterior, so refresh once on each change of pose.
  let shadowPose;
  function updateShadows(playing) {
    const map=renderer.shadowMap;
    const pose=!map.enabled?'off':playing?'moving':runtime.photo.active?'photo':stage;
    map.autoUpdate=playing || pose!==shadowPose;
    shadowPose=pose;
  }
  function frame(now) {
    if(night.stale)return;
    const dt=Math.min(.075,Math.max(0,(now-last)/1000)); last=now;
    input.update();
    if(runtime.photo.active)runtime.photo.update(dt);
    else hud.controls();
    const paused=runtime.paused, playing=!paused && stage==='roam';
    if (orders.delivery) orders.delivery.paused=!playing;
    if (input.touch.suspended===playing) input.setTouchSuspended(!playing);
    // Physics is frozen in menus and photo mode. Leave the canopy at its
    // current pose so pausing a steam flight won't fold it or reset its lift.
    if (activities.paused===playing) activities.update(0,{paused:!playing});
    musicFrame=radio.update(dt,physics,player.isDriving,!playing,stage==='song');
    percussion.update({ctx:radio.ctx,master:radio.master,paused:!playing,energy:musicFrame.energy});
    if (playing) roam(dt);
    else if (!paused && stage==='song') sing(dt);
    const title=stage==='title', finale=stage==='song'||stage==='end';
    foley.update(dt,{ctx:radio.ctx,master:radio.master,paused:!playing || stage!=='roam'});
    wake.update(playing && stage==='roam'?dt:0);
    tread.update(playing && stage==='roam'?dt:0);
    driver(paused?0:dt,player.isDriving,physics.steerAngle,musicFrame.beat,prefs.reduced);
    tailLights.update();
    const inCab=road.cockpit && !runtime.photo.active;
    mitts.update(paused?0:dt,{cockpit:inCab,reduced:prefs.reduced});
    if(inCab)dash.update(dt,musicFrame);
    const pulse=radio.song(stage==='song'?karaoke.time:null,runtime.paused);
    if(stage==='song') musicFrame=pulse;
    if (title) shot(festival.titleShot());
    if (finale) shot(festival.finaleShot());
    hosts.update(paused?0:dt,{beat:musicFrame.beat,reduced:prefs.reduced});
    neighbors.update(paused?0:dt,{beat:musicFrame.beat,reduced:prefs.reduced});
    festival.update(paused?0:dt,{...musicFrame,title,finale,stamps:night.count,reduced:prefs.reduced,low:prefs.low,
      tiger:tigerArt.attention,cut:cutaway.level.value});
    if(runtime.photo.active) truck.makeover?.update();
    updateShadows(playing);
    if(hud.tab==='signs')runtime.signs.draw(dt);
    else renderer.render(scene,camera);
    runtime.photo.afterRender();
    rumble.flush(runtime.paused);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  renderer.domElement.addEventListener('click',()=>{
    if (!runtime.paused && stage==='roam' && !input.touch.enabled) renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});
  });
  window.addEventListener('resize',resize);
  window.addEventListener('blur',()=>{
    if (!runtime.paused && ['roam','song'].includes(stage)) hud.open('pause');
    suspend();
  });
  document.addEventListener('visibilitychange',suspend);
  window.addEventListener('pagehide',()=>{if(night.run.started)night.save();});
  preferences(); spawn('mokpo-pickup'); shot(festival.titleShot());
  festival.update(0,{title:true,reduced:prefs.reduced});
  $('load-label').textContent=t('Lighting the harbor…','항구에 불을 밝히는 중…');
  await renderer.compileAsync(scene,camera);
  renderer.render(scene,camera);
  hud.title();
  installSaveGuard(runtime);
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) {
    Object.defineProperty(window,'__midnight',{value:{runtime,hud}});
  }
  last=performance.now(); requestAnimationFrame(frame);
}
boot().catch(fail);
