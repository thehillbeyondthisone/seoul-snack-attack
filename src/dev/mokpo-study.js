import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMokpoWorld } from '../world/mokpo-study.js';
import { loadValleyBuildings } from '../world/rural-valley.js';
import { VehiclePhysics } from '../vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../vehicle/rural-profile.js';
import { getVehicle } from '../game/data/vehicles.js';
import { loadVehicle } from '../vehicle/vehicle.js';
import { loadInterior } from '../vehicle/interior.js';
import { ChaseCamera } from '../vehicle/camera.js';
import { CockpitCamera } from '../vehicle/cockpit-camera.js';
import { Input } from '../core/input.js';
import { PlayerCharacter } from '../character/controller.js';
import { OnFootCamera } from '../character/camera.js';
import { ValleyDelivery, createValleyDeliveryVisuals } from '../game/valley-delivery.js';
import { createMokpoArtTextures } from '../world/mokpo-neighborhood-art.js';
import { createRuralSurfaceTextures } from '../world/rural-surface-detail.js';
import { createMokpoActivities } from '../game/mokpo-activities.js';
import { mokpoInteraction, useMokpoInteraction } from '../game/mokpo-interactions.js';
import { KEEP_LEVEL_DISH_ID } from '../game/data/restaurants.js';
import { createCourierGear } from '../game/courier-gear.js';
import { districtPoint } from '../world/rural-valley.js';
import { createMokpoMusic } from './mokpo-music.js';
import '../ui/mobile.css';
const el=id=>document.getElementById(id);
async function boot(){
  const response=await fetch(`${import.meta.env.BASE_URL}data/mokpo-study.json`);if(!response.ok)throw Error(`Map data: HTTP ${response.status}`);
  const data=await response.json(),manager=new THREE.LoadingManager(),def=getVehicle('pocha');
  const assets=await loadValleyBuildings(manager,{placements:data.placements,districts:data.districts},import.meta.env.BASE_URL);
  const world=createMokpoWorld(data,{buildings:assets.group,metadata:assets.metadata,artTextures:createMokpoArtTextures(),surfaceTextures:createRuralSurfaceTextures()});
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;el('app').appendChild(renderer.domElement);
  const scene=new THREE.Scene();scene.background=new THREE.Color('#b8d2d6');scene.fog=new THREE.Fog('#b8d2d6',650,1500);scene.add(world.group,new THREE.HemisphereLight('#eff9ff','#8e896a',1.5));const sun=new THREE.DirectionalLight('#fff0d3',2.3);sun.position.set(-300,600,250);scene.add(sun);
  sun.target.position.set(-50,15,200);scene.add(sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-400,right:400,top:400,bottom:-400,near:1,far:1200});sun.shadow.normalBias=.2;sun.shadow.bias=-.0001;
  world.group.traverse(o=>{if(o.isMesh){o.receiveShadow=o.name!=='Sea level · visual';o.castShadow=o.name.startsWith('mokpo-')||o.name==='Detected source footprints · assumed low-rise heights';}});
  const camera=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.1,2200),orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.maxPolarAngle=Math.PI*.49;
  const truck=await loadVehicle(manager,def);scene.add(truck.group);for(const light of [...truck.headlights,truck.heroFill])light.intensity=0;
  truck.group.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const physics=new VehiclePhysics(world);Object.assign(physics.params,studyPochaParams(def));physics.attach(truck);
  const chase=new ChaseCamera(camera,world),cockpitCam=new CockpitCamera(camera),footCam=new OnFootCamera(camera,world),input=new Input(),driveControls=new StudyDriveControls();
  const interior=await loadInterior(manager,def);truck.group.add(interior.group);cockpitCam.setEye(interior.eye);
  let noticeSeconds=0;
  function notice(message){el('notice').textContent=message;noticeSeconds=4;}
  const player=new PlayerCharacter({scene,city:world,phys:physics,getVehicleDef:()=>def,propHandling:true,hud:{toast:(ko,en)=>notice(en||ko)}});
  const delivery=new ValleyDelivery({world,player,duration:240,timing:'relaxed',job:{pickupEntranceId:'mokpo-pickup/patchwork-pocha',dropoffEntranceId:'mokpo-upper/moon-hotteok'}});delivery.freePlay();
  const visuals=createValleyDeliveryVisuals({scene,delivery,compact:true});
  const activities=await createMokpoActivities({world,scene,player,physics,manager,baseUrl:import.meta.env.BASE_URL,onNotice:notice});
  player.propFacade=activities.propFacade;
  const gear=await createCourierGear({world,scene,player,physics,activities,manager,baseUrl:import.meta.env.BASE_URL,onNotice:notice});
  const interactionContext={player,delivery,activities},queuedActions=new Set();
  const gameplayInput=Object.create(input);
  gameplayInput.pressed=action=>{const native=input.pressed(action),queued=queuedActions.delete(action);return native||queued;};
  let overview=false,cockpit=false,parked=false,accumulator=0,last=performance.now(),wet=false,frames=0,manualPause=false,heldAbility=false;
  const {soundtrack,deck}=createMokpoMusic({container:el('music-ui'),launcher:el('music-launcher'),onNotice:notice,onToggle:open=>{
    accumulator=0;driveControls.reset();queuedActions.clear();heldAbility=false;input.keys.clear();input.consumeLookAxes(0);
    input.setTouchSuspended(open||manualPause||overview||document.hidden);orbit.enabled=overview&&!open;
  }});
  function setCockpit(on){cockpit=on&&player.isDriving;interior.setVisible(cockpit);if(truck.body)truck.body.visible=!cockpit;el('view').textContent=cockpit?'Chase view':'Cockpit';chase.snapTo(physics);cockpitCam.snapTo();}
  function spawn(districtId='mokpo-pickup',direction=1){
    gear.reset();heldAbility=false;
    const s=world.districtSpawn(districtId);physics.place(s.position,s.heading+(direction<0?Math.PI:0));driveControls.reset();accumulator=0;parked=false;
    player._setMode('driving');player.state='driving';player.velocity.set(0,0,0);player.group.visible=false;player.prompt.style.display='none';overview=false;orbit.enabled=false;truck.group.visible=true;setCockpit(false);
  }
  player.onModeChange=mode=>{
    input.touch.setGameplayMode?.(mode);driveControls.reset();queuedActions.clear();heldAbility=false;gear.onModeChange();
    if(player.isDriving)parked=false;else setCockpit(false);
    if(mode==='onFoot'&&delivery.target&&player.position.distanceTo(delivery.target)<18){
      const aim=delivery.target.clone().sub(player.position);player.heading=Math.atan2(aim.x,aim.z);
    }
    footCam.setHeading(player.heading);
  };
  el('drive').onclick=()=>{if(!delivery.active)spawn();};
  el('overview').onclick=()=>{if(delivery.active)return;overview=true;orbit.enabled=true;truck.group.visible=false;player.group.visible=false;player.prompt.style.display='none';camera.position.set(330,480,720);orbit.target.set(-80,20,220);orbit.update();};
  let streetView=0;
  el('streets').onclick=()=>{
    if(delivery.active)return;overview=true;orbit.enabled=true;truck.group.visible=false;player.group.visible=false;player.prompt.style.display='none';
    const lot=data.placements[streetView===2?1:0],u=new THREE.Vector3(Math.cos(lot.angle),0,-Math.sin(lot.angle)),n=new THREE.Vector3(Math.sin(lot.angle),0,Math.cos(lot.angle));
    if(streetView===1){camera.position.set(-155,19,337);orbit.target.set(-196,13,315);}
    else {const target=new THREE.Vector3(lot.x,lot.y+3.1,lot.z);orbit.target.copy(target);camera.position.copy(target).addScaledVector(n,22).addScaledVector(u,-12).add(new THREE.Vector3(0,4.5,0));}
    el('streets').textContent=['Street views · harbor','Street views · hillside','Street views · upper stop'][streetView];streetView=(streetView+1)%3;orbit.update();
  };
  el('reset').onclick=()=>{gear.reset();heldAbility=false;if(player.isDriving)physics.resetToRoad();else player.resetToRoad();driveControls.reset();parked=false;chase.snapTo(physics);};
  el('view').onclick=()=>setCockpit(!cockpit);
  el('wet').onclick=()=>{wet=!wet;physics.wetness=wet?1:0;el('wet').textContent=wet?'Wet road':'Dry road';};
  function startJob(timing,dishId=null){if(delivery.active||manualPause)return;if(overview){overview=false;orbit.enabled=false;truck.group.visible=true;player.group.visible=!player.isDriving;setCockpit(false);}delivery.restart({timing,dishId});if(dishId===KEEP_LEVEL_DISH_ID&&!el('panel-content').hidden)el('panel-toggle').click();notice(dishId===KEEP_LEVEL_DISH_ID?'Open tasting tray · drive level, take your time.':timing==='timed'?'Timed run · clock starts when you collect.':'Relaxed delivery · collect whenever you like.');}
  el('start-job').onclick=()=>startJob('relaxed');
  el('timed-job').onclick=()=>startJob('timed');
  el('level-job').onclick=()=>startJob('relaxed',KEEP_LEVEL_DISH_ID);
  el('continue-relaxed').onclick=()=>{if(delivery.continueRelaxed())notice('Take your time · food and destination kept.');};
  el('free').onclick=()=>{delivery.freePlay();notice('Free roaming · explore, help, or play.');};
  el('use-action').onclick=()=>queuedActions.add('accept');
  el('grab-action').onclick=()=>queuedActions.add('grab');
  for(const id of ['tray','umbrella','tow'])el(`gear-${id}`).onclick=()=>{heldAbility=false;gear.select(id);};
  el('gear-recall').onclick=()=>gear.recall();
  el('gear-release').onclick=()=>gear.tow.release('manual');
  const useGearButton=el('gear-use');
  useGearButton.addEventListener('pointerdown',event=>{if(useGearButton.disabled)return;heldAbility=true;queuedActions.add('ability');useGearButton.setPointerCapture?.(event.pointerId);event.preventDefault();});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])useGearButton.addEventListener(type,()=>{heldAbility=false;});
  useGearButton.addEventListener('click',event=>{if(event.detail===0)queuedActions.add('ability');});
  function startGearPlayground(){
    if(delivery.active||manualPause)return;spawn();
    const district=world.districts.find(d=>d.id==='mokpo-pickup'),point=districtPoint(district,10.2,12.5);
    point.y=world.findGround(point.x,point.z).point.y+2;
    const direction=world.activityLayout.toss.direction,heading=Math.atan2(-direction.x,-direction.z);
    physics.place(point,heading);driveControls.reset();
    const foot=districtPoint(district,7.8,19.8);foot.y=world.findGround(foot.x,foot.z).point.y;
    player._setMode('onFoot');player.state='idle';player.position.copy(foot);player._lastSafe.copy(foot);player.velocity.set(0,0,0);player.grounded=true;player.heading=Math.atan2(direction.x,direction.z);player.group.position.copy(foot);player.group.rotation.y=player.heading;
    footCam.setHeading(player.heading);gear.select('tray');
    if(!el('panel-content').hidden)el('panel-toggle').click();
    notice('All three gear prototypes are ready. Place a tray, then try an umbrella bounce.');
  }
  el('try-gear').onclick=startGearPlayground;
  function pause(){manualPause=!manualPause;accumulator=0;driveControls.reset();queuedActions.clear();heldAbility=false;el('pause').textContent=manualPause?'Resume':'Pause';}
  el('pause').onclick=pause;
  renderer.domElement.addEventListener('click',()=>{if(!overview&&!manualPause&&!deck.isOpen()&&input.mode!=='touch')renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});});
  el('focus-job').onclick=()=>{if(!delivery.active)return;const p=player.activePosition;notice(`${Math.round(p.distanceTo(delivery.target))} m to ${delivery.site.nameEn} · ${delivery.state==='toPickup'?'collect':'deliver'} on foot at the door.`);};
  el('panel-toggle').onclick=()=>{const hidden=!el('panel-content').hidden;el('panel-content').hidden=hidden;el('panel').classList.toggle('compact',hidden);el('panel-toggle').textContent=hidden?'Show':'Hide';el('panel-toggle').setAttribute('aria-expanded',String(!hidden));};
  el('evidence').textContent=`239 detected buildings / ${world.sourceFootprintCount} polygon parts; ${world.backgroundCount} neighborhood shells. Roofs, windows, fictional shop signs and street details are photo-informed art. Two delivery shops fitted to source outlines. Both routes retained.`;
  const ctx=el('map').getContext('2d'),e=data.extent;
  const map=p=>[(p[0]-e.minX)/e.width*300,(p[2]-e.minZ)/e.depth*300];
  function drawMap(){ctx.fillStyle='#e6e2d2';ctx.fillRect(0,0,300,300);ctx.strokeStyle='#738779';ctx.lineWidth=3;ctx.beginPath();world.index.points.forEach((p,i)=>{const[x,y]=map(p.toArray());i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();
    for(const entrance of world.entrances){const[x,y]=map(entrance.position);ctx.fillStyle=entrance.asset==='patchwork-pocha'?'#ba513b':'#237f7e';ctx.fillRect(x-3,y-3,6,6);}
    if(delivery.target){const[x,y]=map(delivery.target.toArray());ctx.strokeStyle='#b62e76';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.stroke();}
    const pose=player.playerPose,[x,y]=map(pose.position.toArray());ctx.fillStyle='#142f35';ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#142f35';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(pose.heading)*10,y+Math.cos(pose.heading)*10);ctx.stroke();}
  physics.onCrash=s=>{chase.onCrash(s);cockpitCam.onCrash(s);};spawn();
  if(new URLSearchParams(location.search).get('gear')==='playground')startGearPlayground();
  if(new URLSearchParams(location.search).get('delivery')==='level')startJob('relaxed',KEEP_LEVEL_DISH_ID);
  Object.defineProperty(window,'__mokpoStudy',{value:{data,world,physics,player,delivery,activities,gear,camera,soundtrack,deck,get overview(){return overview;},get paused(){return manualPause||deck.isOpen();}}});
  function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;input.update();
    soundtrack.update(dt);
    if(input.hadActivity&&!soundtrack.started&&!document.hidden)soundtrack.play();
    if(input.pressed('cassette'))deck.toggle();
    if(input.pressed('Escape'))pause();
    const paused=manualPause||deck.isOpen()||overview||document.hidden;delivery.paused=paused;input.setTouchSuspended(paused);activities.update(0,{paused});gear.update(0,{paused});
    if(!paused){
      if(player.mode==='onFoot'){
        for(const [action,id]of [['gearTray','tray'],['gearUmbrella','umbrella'],['gearTow','tow']])if(input.pressed(action)){heldAbility=false;gear.select(id);}
        if(input.pressed('gearCycle')){heldAbility=false;gear.cycle();}
      }
      if(input.pressed('gearRecall'))gear.recall();
      if(gameplayInput.pressed('ability'))gear.use();
      gear.setHeld(heldAbility||input.held('ability'));
      if(input.pressed('view'))setCockpit(!cockpit);if(input.pressed('camAngle'))chase.cycleAngle();
      if(input.pressed('interact')){if(player.isDriving)player.exitVehicle();else if(player.mode==='onFoot')player.beginEnterVehicle();}
      if(input.pressed('reset'))el('reset').click();
      const raw=player.isDriving?{throttle:input.actionValue('throttle'),brake:input.actionValue('brake'),steer:input.steerAxis(),handbrake:input.isDown('handbrake')}:{throttle:0,brake:0,steer:0,handbrake:true};
      accumulator+=dt;while(accumulator>=1/120){physics.controls=driveControls.step(1/120,raw);if(!player.isDriving&&physics.groundedWheels>=2&&physics.speedKmh<2)parked=true;
        if(parked){physics.velocity.set(0,0,0);physics.angularVelocity.set(0,0,0);}else physics.step(1/120);
        gear.beforeCharacterFixed(1/120);player.updateFixed(1/120,gameplayInput,footCam.forward);activities.updateFixed(1/120);gear.afterPhysicsFixed(1/120);delivery.stepFood(1/120);accumulator-=1/120;}
      player.updateVisual(dt);delivery.update(dt);activities.update(dt,{paused:false});
      gear.update(dt,{paused:false});
      if(gameplayInput.pressed('accept'))useMokpoInteraction(interactionContext);
      visuals.update(dt);truck.group.position.copy(physics.meshPosition);truck.group.quaternion.copy(physics.quaternion);truck.update(dt,physics);truck.setBraking(physics.controls.brake>.1);interior.update(dt,physics);
      noticeSeconds=Math.max(0,noticeSeconds-dt);if(!noticeSeconds)el('notice').textContent='';
      const look=input.consumeLookAxes(dt);if(!player.isDriving)footCam.update(dt,player,look);else if(cockpit)cockpitCam.update(dt,physics,look);else chase.update(dt,physics,look);
      if(physics.position.y<world.killY)physics.resetToRoad();
    }else{orbit.update();}
    const s=delivery.snapshot();el('speed').textContent=overview?'Overview':player.isDriving?`${Math.round(physics.speedKmh)} km/h`:'On foot';
    el('status').textContent=overview?'Drag to look around the neighborhood':'Harbor road · Yudal climb · Borimadang bends';
    el('job-status').textContent=s.state==='freePlay'?'Free roaming · two ways around the hill.':s.state==='result'?(s.condition!=null?`Delivered · ${Math.round(s.condition*100)}% of the tray intact`:s.timing==='timed'?`Delivered · ${Math.round(s.elapsed)} seconds`:'Delivered · thank you for bringing lunch!'):`${s.state==='toPickup'?'Collect at Patchwork Pocha':'Deliver to Upper Hotteok'}${s.timing==='timed'?(s.state==='toPickup'?' · timed run':` · ${Math.ceil(s.seconds)} s`):' · relaxed'}`;
    const levelJob=s.condition!=null&&s.state!=='freePlay';
    document.body.classList.toggle('level-delivery',levelJob);
    el('food-care').hidden=!levelJob;
    if(levelJob){
      const intact=Math.round(s.condition*100),danger=['tilt','airborne'].includes(s.foodStatus);
      el('food-dish').textContent=s.dish.nameEn;
      el('food-condition').value=intact;el('food-percent').textContent=`${intact}% intact`;
      el('food-care').classList.toggle('unsteady',danger);
      const careText={awaitingPickup:'Collect the open tray at the shop door.',paused:'Paused',onFoot:'Packed safely while you explore on foot.',steady:'Steady · take the bends smoothly.',tilt:'Tray leaning · settle the truck.',airborne:'Tray airborne · land smoothly.',delivered:'Thanks for bringing the tasting tray.'};
      el('food-status').textContent=intact===0&&s.state==='delivering'?'Tray tumbled · you can still finish the delivery.':careText[s.foodStatus]||'Keep the tray level.';
      el('food-tilt').textContent=s.state==='delivering'&&player.isDriving?`${s.tiltDegrees.toFixed(1)}° lean`:'';
    }
    const selected=paused?null:mokpoInteraction(interactionContext);
    el('prompt').textContent=manualPause?'Paused · Escape or Resume':selected?`${selected.action}${input.touch.enabled?'':' · E / X'}`:'';
    el('use-action').hidden=!selected;el('use-action').textContent=selected?.action||'Use';
    el('grab-action').hidden=paused||player.mode!=='onFoot'||(!player.heldProp&&!activities.propFacade.findGrabCandidate(player.position,new THREE.Vector3(Math.sin(player.heading),0,Math.cos(player.heading))));
    el('grab-action').textContent=input.touch.enabled?(player.heldProp!=null?'Throw':'Grab'):(player.heldProp!=null?'Throw · H / D-pad down':'Grab · H / D-pad down');
    el('start-job').disabled=delivery.active||manualPause;el('timed-job').disabled=delivery.active||manualPause;el('level-job').disabled=delivery.active||manualPause;el('continue-relaxed').hidden=!delivery.active||s.timing!=='timed';el('continue-relaxed').disabled=manualPause;el('focus-job').hidden=!delivery.active;el('free').disabled=manualPause;el('wet').disabled=manualPause;
    el('overview').disabled=delivery.active||manualPause;el('streets').disabled=delivery.active||manualPause;el('drive').disabled=delivery.active||manualPause;el('view').disabled=overview||manualPause;el('reset').disabled=overview||manualPause;
    el('try-gear').disabled=delivery.active||manualPause;
    const equipment=gear.snapshot();
    for(const id of ['tray','umbrella','tow']){el(`gear-${id}`).setAttribute('aria-pressed',String(equipment.selected===id));el(`gear-${id}`).disabled=paused;}
    el('gear-hint').textContent=equipment.hint;
    el('gear-use').textContent=equipment.selected==='tray'?'Place tray':equipment.selected==='umbrella'?'Hold to glide':equipment.tow.attached?'Hold to reel':'Attach line';
    if(equipment.selected==='tow'&&equipment.tow.nearHitch)el('gear-use').textContent='Clip to rear hitch';
    el('gear-use').disabled=paused||player.mode!=='onFoot';el('gear-recall').disabled=paused;el('gear-release').hidden=!equipment.tow.attached;el('gear-release').disabled=paused;
    el('gear-state').textContent=[equipment.tray.active?'Tray placed':'',equipment.umbrella.open?'Umbrella open':'',equipment.tow.attached?`Line: ${equipment.tow.source==='truck'?'rear hitch':'hand'} · ${equipment.tow.length.toFixed(1)} m`:''].filter(Boolean).join(' · ');
    const activityState=activities.snapshot(),pose=player.playerPose,cratePose=activities.world.getPose(activities.placements[0].handle);
    Object.assign(el('speed').dataset,{ready:'true',frames:String(++frames),x:physics.position.x.toFixed(3),y:physics.position.y.toFixed(3),z:physics.position.z.toFixed(3),contacts:String(physics.groundedWheels),mode:player.mode,job:s.state,cockpit:String(cockpit),wet:String(wet),timing:s.timing,playerX:pose.position.x.toFixed(3),playerY:pose.position.y.toFixed(3),playerZ:pose.position.z.toFixed(3),heading:pose.heading.toFixed(4),watered:String(activityState.watered.length),pouring:activityState.pouring||'',tossLandings:String(activityState.landings),discovered:String(activityState.discovered),heldProp:String(player.heldProp!=null),paused:String(paused)});
    Object.assign(el('speed').dataset,{crateX:cratePose.position.x.toFixed(3),crateY:cratePose.position.y.toFixed(3),crateZ:cratePose.position.z.toFixed(3)});
    Object.assign(el('speed').dataset,{dish:s.dish.id||'',foodCondition:s.condition==null?'':s.condition.toFixed(5),foodStatus:s.foodStatus||'',foodTilt:String(s.tiltDegrees??0),foodAir:String(s.airSeconds??0)});
    Object.assign(el('speed').dataset,{gear:equipment.selected,trayActive:String(equipment.tray.active),trayBounces:String(equipment.tray.courierBounces),propBounces:String(equipment.tray.propBounces),umbrellaOpen:String(equipment.umbrella.open),glideSeconds:String(equipment.umbrella.glideSeconds),towAttached:String(equipment.tow.attached),towSource:equipment.tow.source||'',towLength:String(equipment.tow.length)});
    if(frames%6===0)drawMap();renderer.render(scene,camera);input.endFrame();
  }
  document.addEventListener('visibilitychange',()=>{accumulator=0;last=performance.now();driveControls.reset();queuedActions.clear();heldAbility=false;});
  window.addEventListener('blur',()=>{heldAbility=false;queuedActions.clear();});
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});requestAnimationFrame(frame);
}
boot().catch(error=>{console.error(error);el('status').textContent='Mokpo could not load';el('error').textContent=error.message;});
