import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createGeodataStudyWorld } from '../world/geodata-study.js';
import { createRuralHandlingCourse } from '../world/rural-handling-course.js';
import { createRuralValleyWorld, loadValleyBuildings, districtPoint } from '../world/rural-valley.js';
import { VehiclePhysics } from '../vehicle/physics.js';
import { studyPochaParams, StudyDriveControls } from '../vehicle/rural-profile.js';
import { loadVehicle } from '../vehicle/vehicle.js';
import { getVehicle } from '../game/data/vehicles.js';
import { ChaseCamera } from '../vehicle/camera.js';
import { CockpitCamera } from '../vehicle/cockpit-camera.js';
import { loadInterior } from '../vehicle/interior.js';
import { Input } from '../core/input.js';
import { PlayerCharacter } from '../character/controller.js';
import { OnFootCamera } from '../character/camera.js';
import { ValleyDelivery, createValleyDeliveryVisuals } from '../game/valley-delivery.js';
import { adaptValleyForCourier } from '../world/valley-courier.js';
import { loadValleyScenery } from '../world/rural-valley-scenery.js';
import { createRuralSurfaceTextures } from '../world/rural-surface-detail.js';
import { createRiverMarketPhysics } from '../game/river-market-physics.js';
import { TerraceJump } from '../game/terrace-jump.js';
import { loadTerraceRampVisual } from '../world/terrace-ramp-visual.js';
import { createTerraceGuidance } from '../world/terrace-guidance.js';

const el = (id) => document.getElementById(id);
async function boot() {
  const response = await fetch(`${import.meta.env.BASE_URL}data/yangpyeong-study.json`);
  if (!response.ok) throw new Error(`Study data: HTTP ${response.status}`);
  const data = await response.json(), riverside = createGeodataStudyWorld(data);
  const valleyResponse = await fetch(`${import.meta.env.BASE_URL}data/yangpyeong-valley.json`);
  if (!valleyResponse.ok) throw new Error(`Valley data: HTTP ${valleyResponse.status}`);
  const valleyData = await valleyResponse.json();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#a6c4cf');
  scene.add(riverside.group, new THREE.HemisphereLight('#e0f2ff', '#80775a', 1.1));
  const sun = new THREE.DirectionalLight('#fff0ce', 2); sun.position.set(-800, 1500, -500); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .12, 15000), orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI * .49; orbit.maxDistance = 11000;
  const manager = new THREE.LoadingManager(), def = getVehicle('pocha'), truck = await loadVehicle(manager, def);
  el('status').textContent = 'Loading the three shop districts…';
  const assets = await loadValleyBuildings(manager, valleyData.valley, import.meta.env.BASE_URL);
  const terraceRampResponse = await fetch(`${import.meta.env.BASE_URL}assets/world/harbor-loading-ramp.json`);
  if (!terraceRampResponse.ok) throw new Error(`Terrace ramp metadata: HTTP ${terraceRampResponse.status}`);
  const terraceRampMetadata = await terraceRampResponse.json();
  const surfaceTextures=createRuralSurfaceTextures({anisotropy:Math.min(8,renderer.capabilities.getMaxAnisotropy())});
  const valley = createRuralValleyWorld(valleyData, {buildings:assets.group,metadata:assets.metadata,scenery:false,surfaceTextures,terrace:true,terraceRampMetadata}); scene.add(valley.group);
  el('status').textContent = 'Welding the terrace access and loading the jump deck…';
  await loadTerraceRampVisual(manager,valley.terrace,import.meta.env.BASE_URL);
  valley.terrace.group.add(createTerraceGuidance(valley.terrace.layout));
  el('status').textContent = 'Planting pine clusters and dressing the shop courts…';
  const scenery = await loadValleyScenery(manager, valleyData, valley, {baseUrl:import.meta.env.BASE_URL});
  valley.group.add(scenery.group); valley.addCollisionParts(scenery.parts); scenery.parts.forEach(g=>g.dispose());
  adaptValleyForCourier(valley);
  el('status').textContent = 'Setting out River Market cones and bins…';
  const physicsArea = await createRiverMarketPhysics({world:valley,data:valleyData,manager,baseUrl:import.meta.env.BASE_URL});
  valley.group.add(physicsArea.group);
  physicsArea.setActive(false);
  const terraceJump = new TerraceJump({layout:valley.terrace.layout});
  // Reuse the authored facade signs. Add sparse road-scale direction boards.
  for (const d of valley.districts) {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#244b45'; ctx.fillRect(0,0,1024,256); ctx.strokeStyle = '#eee6c7'; ctx.lineWidth = 10; ctx.strokeRect(12,12,1000,232);
    ctx.fillStyle = '#fff2c9'; ctx.font = '600 72px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText(d.name,512,109); ctx.font = '48px Segoe UI'; ctx.fillText('SHOP COURT  ·  PULL OFF',512,191);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(8,2), new THREE.MeshStandardMaterial({map:texture,side:THREE.DoubleSide,roughness:1}));
    const p = districtPoint(d,-90,13); p.y = valley.findGround(p.x,p.z).point.y + 3.3; board.position.copy(p); board.rotation.y = d.heading + Math.PI; valley.group.add(board);
  }
  scene.add(truck.group);
  for (const light of [...truck.headlights, truck.heroFill]) light.intensity = 0;
  const chase = new ChaseCamera(camera, riverside), cockpitCam = new CockpitCamera(camera), input = new Input();
  let interior = null;
  try { interior = await loadInterior(manager, def); } catch (error) { console.warn('Study cockpit unavailable:', error); }
  if (interior) { truck.group.add(interior.group); cockpitCam.setEye(interior.eye); }
  let world = valley, course = null, physics, driveControls, player, delivery, deliveryVisuals, profile = 'rural';
  const onFootCam = new OnFootCamera(camera, valley);
  const warpIds = ['drive','reverse','hill','overview','river-market','hill-village','orchard-court','strip','course','physics-visit','terrace-visit','terrace-retry'];
  let driving = false, cockpit = false, wet = false, accumulator = 0, previousTime = performance.now(), direction = 1, simulatedSeconds = 0, frameCount = 0, laps = 0, previousRouteIndex = null;
  let parked = false;
  let surfaceDetail = true;
  let notice = '', noticeUntil = 0;
  function notify(message) { notice=message;noticeUntil=performance.now()+2500; }
  let physicsNotice = '', physicsNoticeUntil = 0;
  function physicsContext() { return {physics,player,paused:document.hidden || !!delivery?.paused,deliveryActive:!!delivery?.active}; }
  function terraceContext() { return {active:driving && world===valley && profile==='rural',paused:document.hidden || !!delivery?.paused,deliveryActive:!!delivery?.active,driving:player?.isDriving??true}; }
  function renderTerraceJump() {
    const context=terraceContext(), available=terraceJump.resetAvailability(context), snap=terraceJump.snapshot();
    el('terrace-visit').disabled=!!delivery?.active || document.hidden;
    el('terrace-retry').disabled=!available.ok;
    let message=snap.message;
    if(context.deliveryActive) message='Free drive enables the jump challenge. Keep delivery access clear.';
    else if(context.paused) message='Paused · return to the game to continue.';
    else if(context.driving===false) message='Enter the truck to try a run.';
    else if(profile!=='rural') message='Try terrace jump selects the Rural truck for comparable runs.';
    else if(!context.active) message='An uphill jump on real terrain · 35–45 km/h. Stop before turning.';
    const metrics=snap.metrics, result=snap.result;
    el('terrace-note').textContent=message;
    el('terrace-live').textContent=context.active && metrics?.airSeconds>0
      ? `${metrics.airSeconds.toFixed(2)} s air${metrics.flightDistanceM>0?` · ${metrics.flightDistanceM.toFixed(1)} m flight`:''}` : '';
    el('terrace-result').textContent=context.active && result
      ? result.ok?`${result.score} pts · clean stop${result.personalBest?' · session best':''}`
        : 'Line up again or choose Retry run.' : '';
    el('terrace-best').textContent=snap.best?`Best ${snap.best.score} · ${snap.completed} clean ${snap.completed===1?'run':'runs'} · session only` : '';
    Object.assign(el('terrace-jump').dataset,{state:context.active?snap.state:'inactive',attempts:String(snap.attempts),completed:String(snap.completed),busted:String(snap.busted),score:String(result?.score??0),best:String(snap.best?.score??0),airSeconds:String(metrics?.airSeconds??0),flightDistance:String(metrics?.flightDistanceM??0),stopStation:String(metrics?.stopStationM??''),retryReady:String(available.ok),retryReason:available.reason});
  }
  function renderPhysicsArea() {
    const availability = physicsArea.resetAvailability(physicsContext());
    el('physics-reset').disabled = !availability.ok;
    el('physics-visit').disabled = !!delivery?.active || document.hidden;
    const messages = {
      inactive:'Visit the valley to knock over 10 cones and 2 bins.',
      delivery:'Free drive enables prop reset. The delivery route stays clear.',
      occupied:'Move the truck and courier clear of the props before resetting.',
      paused:'Return to the game to reset the props.',
    };
    el('physics-note').textContent = performance.now()<physicsNoticeUntil ? physicsNotice
      : availability.ok ? 'Drive through the marked pocket. Loose debris returns once settled and clear.' : messages[availability.reason] ?? '10 cones and 2 bins beside the through road.';
    const snap = physicsArea.snapshot();
    Object.assign(el('river-physics').dataset,{count:String(snap.count),resets:String(snap.resetCount),recovered:String(snap.recoveredCount),awake:String(physicsArea.world.awakeCount),displaced:String(snap.displacedCount),resetReady:String(availability.ok),resetReason:availability.reason??'ready'});
  }
  const frameSamples=[];
  const map = el('route-map'), mapCtx = map.getContext('2d'), mapBase = document.createElement('canvas'); mapBase.width = map.width; mapBase.height = map.height;
  const mapDraw = mapBase.getContext('2d'), points = valley.route.points, xs = points.map(p=>p[0]), zs = points.map(p=>p[2]);
  const bounds = {x:Math.min(...xs)-150,z:Math.min(...zs)-150,w:Math.max(...xs)-Math.min(...xs)+300,h:Math.max(...zs)-Math.min(...zs)+300};
  const mapScale = Math.min((map.width-30)/bounds.w,(map.height-55)/bounds.h), mapPoint = p => [15+(p[0]-bounds.x)*mapScale,30+(p[2]-bounds.z)*mapScale];
  mapDraw.fillStyle = '#142b2de8'; mapDraw.fillRect(0,0,map.width,map.height); mapDraw.font = '12px Segoe UI'; mapDraw.fillStyle = '#e6e8d4'; mapDraw.fillText('RIVER + HILLS · 7.23 km    N ↑',12,18);
  for (const hill of [false,true]) { mapDraw.beginPath(); for(let i=0;i<points.length;i++) { if ((i >= valley.route.hillStartIndex) !== hill) continue; const [x,y]=mapPoint(points[i]); if (i===0 || i===valley.route.hillStartIndex) mapDraw.moveTo(x,y); else mapDraw.lineTo(x,y); } mapDraw.strokeStyle = hill ? '#b6da8c' : '#eac373'; mapDraw.lineWidth = 3; mapDraw.stroke(); }
  for (const d of valley.districts) { const [x,y]=mapPoint(d.center); mapDraw.fillStyle='#fff2ce'; mapDraw.beginPath();mapDraw.arc(x,y,4,0,Math.PI*2);mapDraw.fill(); mapDraw.font='11px Segoe UI'; const left=x>map.width/2;mapDraw.textAlign=left?'right':'left';mapDraw.fillText(d.name,x+(left?-8:8),y-7); }
  for(const path of valley.terrace.layout.mapPaths) {
    mapDraw.beginPath();path.points.forEach((point,i)=>{const [x,y]=mapPoint(point);if(i===0)mapDraw.moveTo(x,y);else mapDraw.lineTo(x,y);});
    mapDraw.strokeStyle=path.id==='runway'?'#ffb178':'#cdb68a';mapDraw.lineWidth=2;mapDraw.stroke();
  }
  const terraceMapPoint=mapPoint(valley.terrace.sample(64,0).toArray());
  mapDraw.textAlign='right';mapDraw.fillStyle='#ffcb8c';mapDraw.fillText('Terrace Air',terraceMapPoint[0]-7,terraceMapPoint[1]-6);
  function updateMap() {
    mapCtx.clearRect(0,0,map.width,map.height); mapCtx.drawImage(mapBase,0,0);
    if (!driving || world!==valley) return;
    if (delivery?.state==='delivering') {
      // Highlight the actual 3.3 km road journey, including the loop seam.
      mapCtx.strokeStyle='#45e4cd';mapCtx.lineWidth=4;mapCtx.beginPath();
      const r=delivery.route,n=points.length-1;
      for(let i=r.pickupIndex,step=0;step<=n;step++,i=(i+r.direction+n)%n){const [x,y]=mapPoint(points[i]);if(step===0)mapCtx.moveTo(x,y);else mapCtx.lineTo(x,y);if(i===r.dropoffIndex)break;}
      mapCtx.stroke();
    }
    if (delivery?.target) { const [x,y]=mapPoint(delivery.target.toArray());mapCtx.strokeStyle=delivery.state==='toPickup'?'#ff537c':'#45e4cd';mapCtx.lineWidth=3;mapCtx.beginPath();mapCtx.arc(x,y,9,0,Math.PI*2);mapCtx.stroke(); }
    const pose=player.playerPose, [x,y]=mapPoint(pose.position.toArray());
    mapCtx.strokeStyle='#ffffff';mapCtx.lineWidth=2;mapCtx.beginPath();mapCtx.moveTo(x,y);mapCtx.lineTo(x+Math.sin(pose.heading)*10,y+Math.cos(pose.heading)*10);mapCtx.stroke();
    mapCtx.fillStyle=pose.driving?'#ffb178':'#ffffff';mapCtx.beginPath();mapCtx.arc(x,y,4,0,Math.PI*2);mapCtx.fill();
  }
  function buildPhysics(position = world.spawn.position, heading = world.spawn.heading) {
    // Rebuild inertia and CoM as well as params for a complete comparison.
    physics = new VehiclePhysics(world);
    Object.assign(physics.params, studyPochaParams(def, profile)); physics.attach(truck);
    physics.place(position, heading); physics.wetness = wet ? 1 : 0;
    physics.onCrash = (severity) => { chase.onCrash(severity); cockpitCam.onCrash(severity); terraceJump.notifyCrash(severity); };
    driveControls = new StudyDriveControls(profile); accumulator = 0; simulatedSeconds = 0; frameCount = 0;
    parked = false;
    previousRouteIndex = null;
    if (player) { player.phys = physics; player.city = world; onFootCam.city = world; }
    chase.city = world; chase.snapTo(physics); cockpitCam.snapTo();
  }
  function reset() {
    if (!driving) return;
    if (player && !player.isDriving) { player.resetToRoad(); onFootCam.setHeading(player.heading); return; }
    physics.resetToRoad(); driveControls.reset(); accumulator = 0; chase.snapTo(physics); cockpitCam.snapTo();
    terraceJump.resetReview(terraceContext());
  }
  function setCockpit(on) {
    cockpit = !!interior && on && (!player || player.isDriving); interior?.setVisible(cockpit);
    if (truck.body) truck.body.visible = !cockpit;
    el('view').textContent = `View: ${cockpit ? 'cockpit' : 'chase'}`;
    cockpitCam.snapTo(); chase.snapTo(physics);
  }
  function overview() {
    if (delivery?.active) return;
    driving = false; orbit.enabled = true; truck.group.visible = false; accumulator = 0; scene.fog = null;
    physicsArea.setActive(false);
    terraceJump.step(0,null,terraceContext());
    if (player) { player.group.visible = false; player.prompt.style.display = 'none'; }
    valley.group.visible = true; riverside.group.visible = false; if (course) course.group.visible = false;
    document.body.classList.remove('driving');
    el('options').open = true;
    camera.fov = 55; camera.updateProjectionMatrix(); camera.position.set(-4800, 3600, 2800); orbit.target.set(-2500, 80, -850); orbit.update();
    el('speed').textContent = 'Terrain overview'; el('instructions').textContent = 'Drag to orbit · scroll to zoom · right-drag to pan';
    el('status').textContent = '7.23 km circuit · three shop courts · real terrain'; updateMap();
  }
  function start(mode = 'valley', reverse = false, districtId = null) {
    if (delivery?.active) return;
    if (mode === 'course' && !course) { course = createRuralHandlingCourse(); scene.add(course.group); }
    world = mode === 'course' ? course : mode === 'riverside' ? riverside : valley;
    valley.group.visible = world === valley; riverside.group.visible = world === riverside; if (course) course.group.visible = world === course;
    direction = reverse ? -1 : 1;
    const points = world.index.points, i = world === valley ? (mode === 'hill' ? valley.route.hillStartIndex + 200 : 55) : reverse ? points.length - 10 : 8, p = points[i], b = points[i + direction];
    const spot = districtId === 'river-market-terrace' ? valley.terrace.getSafeReset()
      : districtId === 'river-market-physics' ? physicsArea.reviewSpawn()
      : districtId ? valley.districtSpawn(districtId) : {position:p.clone().add(new THREE.Vector3(0,2.5,0)),heading:Math.atan2(b.x-p.x,b.z-p.z)};
    buildPhysics(spot.position, spot.heading); laps = 0;
    if (player) { player._setMode('driving'); player.state = 'driving'; }
    driving = true; orbit.enabled = false; truck.group.visible = true; scene.fog = new THREE.Fog('#a6c4cf', 2500, 8500);
    physicsArea.setActive(world===valley);
    terraceJump.resetReview({...terraceContext(),active:world===valley && profile==='rural',driving:true});
    document.body.classList.add('driving');
    el('options').open = false;
    el('instructions').textContent = 'WASD drive / walk · F/B exit / enter · E/X shop · R reset · C cockpit';
  }
  el('drive').onclick = () => start(); el('reverse').onclick = () => start('valley', true); el('course').onclick = () => start('course');
  el('hill').onclick = () => start('hill'); el('strip').onclick = () => start('riverside');
  for(const d of valley.districts) el(d.id).onclick = () => start('valley',false,d.id);
  el('overview').onclick = overview; el('reset').onclick = reset; el('view').onclick = () => setCockpit(!cockpit);
  el('physics-visit').onclick=()=>{start('valley',false,'river-market-physics');el('physics-visit').blur();renderPhysicsArea();};
  el('physics-reset').onclick=()=>{
    const result=physicsArea.reset(physicsContext());
    physicsNotice=result.ok?'Cones and bins reset.':result.reason==='occupied'?'Move clear of the props, then reset.':'Reset is available in valley free drive.';
    physicsNoticeUntil=performance.now()+3000;renderPhysicsArea();
    el('physics-reset').blur();
  };
  function visitTerrace() {
    if(delivery?.active || document.hidden) return;
    profile='rural';el('handling').value=profile;
    start('valley',false,'river-market-terrace');
    el('profile-note').textContent='Rural truck · 35–45 km/h terrace jump. Land, settle, then brake on the straight.';
    renderTerraceJump();
  }
  el('terrace-visit').onclick=()=>{visitTerrace();el('terrace-visit').blur();};
  el('terrace-retry').onclick=()=>{if(terraceJump.resetAvailability(terraceContext()).ok)visitTerrace();el('terrace-retry').blur();};
  el('wet').onclick = () => { wet = !wet; physics.wetness = wet ? 1 : 0; el('wet').textContent = `Road grip: ${wet ? 'wet' : 'dry'}`; };
  el('detail').onclick=()=>{surfaceDetail=!surfaceDetail;valley.setSurfaceDetail(surfaceDetail);el('detail').textContent=`Surface detail: ${surfaceDetail?'on':'off'}`;el('detail').setAttribute('aria-pressed',String(surfaceDetail));};
  el('handling').onchange = () => {
    profile = el('handling').value;
    const spot = world.getSafeReset(physics.position);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(physics.quaternion);
    buildPhysics(spot.position, Math.atan2(forward.x, forward.z));
    el('profile-note').textContent = profile === 'rural'
      ? 'Softer suspension · deliberate pedals · progressive steering. Switching stops and resets the truck here.'
      : 'Original study / stunt setup. Switching stops and resets the truck here.';
    el('handling').blur();
  };
  buildPhysics();
  player = new PlayerCharacter({scene,city:valley,phys:physics,getVehicleDef:()=>def,
    hud:{toast:(_ko,en)=>notify(en)},gameplayProfile:'normal'});
  player.propFacade = physicsArea;
  player.onModeChange = mode => {
    input.touch.setGameplayMode?.(mode);
    driveControls.reset();
    if (mode==='driving') { parked=false;chase.snapTo(physics); }
    else if(mode==='onFoot') {
      setCockpit(false);
      if(delivery?.state==='toPickup' && player.position.distanceTo(delivery.pickup.point)<35) {
        const toward=delivery.pickup.point.clone().sub(player.position);
        player.heading=Math.atan2(toward.x,toward.z);
      }
      onFootCam.setHeading(player.heading);
    }
  };
  delivery = new ValleyDelivery({world:valley,player}); delivery.freePlay();
  deliveryVisuals = createValleyDeliveryVisuals({scene,delivery});
  const money = value => `₩${Math.round(value).toLocaleString('en-US')}`;
  function renderJob() {
    const job=delivery.snapshot(), active=job.active;
    for (const id of warpIds) el(id).disabled=active;
    el('handling').disabled=active || !player.isDriving;
    el('view').disabled=!interior || !player.isDriving;
    el('detail').disabled=world!==valley;
    el('start-delivery').textContent=active?'Restart delivery':'Start delivery';
    el('job').dataset.state=job.state;
    el('job').dataset.mode=player.mode;
    el('job').dataset.distance=Number.isFinite(job.distance)?job.distance.toFixed(2):'';
    el('job').dataset.canInteract=String(job.canInteract);
    el('job-title').textContent=job.state==='toPickup'?'Collect at River Market':job.state==='delivering'?'Deliver to Hill Village':job.state==='result'?'Delivery complete':'River Market → Hill Village';
    el('job-detail').textContent=active?`${job.site.nameEn} · ${job.dish.nameEn}${job.state==='delivering'?' · 3.4 km via hill road':''}`:job.state==='result'?`${job.dish.nameEn} arrived at Moon Hotteok`:'A 3.4 km hill delivery · park and collect on foot';
    el('job-timer').textContent=job.state==='delivering'?`${Math.floor(job.seconds/60)}:${String(Math.floor(job.seconds%60)).padStart(2,'0')} · ${job.seconds>0?'time remaining':'late · delivery still accepted'}`:job.state==='toPickup'?'8 minutes · timer starts at collection':'';
    const direct=job.distance>100?'direct to shop':'to shop door';
    el('job-prompt').textContent=active ? job.canInteract?`E / X · ${job.action}`:player.isDriving?job.state==='delivering'&&job.distance>100?'Follow the cyan road on the map · park, then F / B':`${Math.round(job.distance)} m to shop · park, then F / B to step out`:job.reason==='blocked'?'Walk around to the marked shop entrance':`${Math.round(job.distance)} m ${direct} · WASD walk · Shift sprint` : job.state==='result'?'Start another delivery or keep exploring.':'Open roads, three shop courts · F / B to explore on foot';
    if(performance.now()<noticeUntil)el('job-prompt').textContent=notice;
    el('job-result').textContent=job.result?`${money(job.result.total)} earned · base ${money(job.result.base)} + time tip ${money(job.result.timeTip)} · session only`:'';
    el('job-interact').hidden=!active; el('job-interact').disabled=!job.canInteract;el('job-interact').textContent=job.action??'Collect order';
    el('free-drive').disabled=!active && job.state!=='result';
  }
  el('start-delivery').onclick=()=>{
    delivery.freePlay(); start('valley',true,'river-market');
    const p=delivery.pickup.point.clone().addScaledVector(delivery.pickup.front,10);
    p.y=valley.findGround(p.x,p.z).point.y+2.5;
    const q=valley.index.nearest(p.x,p.z,true), a=valley.index.points[q.index], b=valley.index.points[q.index+1];
    buildPhysics(p,Math.atan2(b.x-a.x,b.z-a.z)+(delivery.route.direction<0?Math.PI:0));
    delivery.restart();terraceJump.step(0,null,terraceContext());renderJob();renderTerraceJump();updateMap();
  };
  el('free-drive').onclick=()=>{delivery.freePlay();if(!driving)start();renderJob();};
  el('job-interact').onclick=()=>{delivery.interact();renderJob();};
  renderer.domElement.addEventListener('click',()=>{if(driving&&!player.isDriving)renderer.domElement.requestPointerLock?.();});
  for (const b of document.querySelectorAll('button,select')) b.disabled = false;
  el('view').disabled = !interior;
  overview();renderJob();renderPhysicsArea();renderTerraceJump();
  // Read-only state for inspection; no control injection or auto-driving.
  Object.defineProperty(window, '__geodataStudy', { value: { data, valleyData, camera, scenery, player, delivery, physicsArea, terraceJump, get world() { return world; }, get physics() { return physics; }, get profile() { return profile; }, get driving() { return driving; }, get cockpit() { return cockpit; }, get chaseAngle() { return chase.angle.id; } } });
  function frame(now) {
    requestAnimationFrame(frame);
    const frameMs = now - previousTime, dt = Math.min(.05, Math.max(0, frameMs / 1000)); previousTime = now;
    input.update();
    if (driving && !document.hidden) {
      if (input.pressed('reset')) reset();
      if (player.isDriving && input.pressed('view')) setCockpit(!cockpit);
      if (input.pressed('camAngle')) chase.angleIndex = (chase.angleIndex + 1) % 3;
      if (world===valley && input.pressed('interact')) {
        if(player.isDriving) player.exitVehicle();
        else if(player.mode==='onFoot' && !player.beginEnterVehicle())notify('Walk closer to the side of the truck.');
      }
      const raw = player.isDriving?{ throttle: input.actionValue('throttle'), brake: input.actionValue('brake'), steer: input.steerAxis(), handbrake: input.isDown('handbrake') }:{throttle:0,brake:0,steer:0,handbrake:true};
      accumulator += dt;
      while (accumulator >= 1 / 120) {
        physics.controls = driveControls.step(1 / 120, raw);
        // A local parking latch avoids low-speed tire creep while the courier
        // is outside. Settle on the suspension first; release on entry.
        if (!player.isDriving && physics.groundedWheels>=2 && physics.speedKmh<2) parked=true;
        if (parked) {physics.velocity.set(0,0,0);physics.angularVelocity.set(0,0,0);}
        else physics.step(1 / 120);
        if(world===valley)player.updateFixed(1/120,input,onFootCam.forward);
        if(world===valley)physicsArea.step(1/120,physics,player,physicsContext());
        terraceJump.step(1/120,physics,terraceContext());
        accumulator -= 1 / 120; simulatedSeconds += 1 / 120;
      }
      player.updateVisual(dt);delivery.update(dt,input);deliveryVisuals.update(dt);renderJob();
      physicsArea.update();
      truck.group.position.copy(physics.meshPosition); truck.group.quaternion.copy(physics.quaternion);
      truck.update(dt, physics); truck.setBraking(physics.controls.brake > .1); interior?.update(dt, physics);
      const look = input.consumeLookAxes(dt);
      if (!player.isDriving) onFootCam.update(dt,player,look);else if (cockpit) cockpitCam.update(dt, physics, look); else chase.update(dt, physics, look);
      el('speed').textContent = player.isDriving?`${Math.round(Math.hypot(physics.velocity.x, physics.velocity.z) * 3.6)} km/h`:'On foot';
      // DOM-readable inspection only; no browser automation control path.
      Object.assign(el('speed').dataset, { world:world.route.id, profile, mass: String(physics.params.mass), contacts: String(physics.groundedWheels), throttle: String(physics.controls.throttle), frames: String(++frameCount), simulatedSeconds: simulatedSeconds.toFixed(3), cockpit: String(cockpit), chaseAngle: chase.angle.id, visibility: document.visibilityState, focused: String(document.hasFocus()), frameMs: frameMs.toFixed(1) });
      Object.assign(el('speed').dataset,{positionX:physics.position.x.toFixed(3),positionY:physics.position.y.toFixed(3),positionZ:physics.position.z.toFixed(3),parked:String(parked)});
      const terraceFrame=valley.terrace.frame(physics.position);
      Object.assign(el('speed').dataset,{terraceStation:terraceFrame.station.toFixed(3),terraceCross:terraceFrame.cross.toFixed(3)});
      if(document.visibilityState==='visible')frameSamples.push(frameMs);
      if(frameSamples.length>180)frameSamples.shift();
      if(frameCount%60===0&&frameSamples.length){const sorted=[...frameSamples].sort((a,b)=>a-b);Object.assign(el('speed').dataset,{frameMedianMs:sorted[Math.floor(sorted.length*.5)].toFixed(1),frameP95Ms:sorted[Math.floor(sorted.length*.95)].toFixed(1)});}
      const near = world.index.nearest(physics.position.x, physics.position.z, true), surface = world.surfaceAt(physics.position).id;
      if (world === valley) {
        if(previousRouteIndex !== null && direction * (near.index-previousRouteIndex) < -world.index.points.length*.8) laps++;
        previousRouteIndex=near.index;
        const district=valley.districts.find(d=>Math.hypot(physics.position.x-d.center[0],physics.position.z-d.center[2])<140);
        const onTerrace=valley.terrace.contains(physics.position.x,physics.position.z);
        el('status').textContent = `${onTerrace?'Terrace Air':district ? district.name : near.index >= valley.route.hillStartIndex ? 'Hill return' : 'Riverside'} · ${surface} · lap ${laps+1}`;
      }
      else if ((direction > 0 && near.index > world.index.points.length - 22) || (direction < 0 && near.index < 20)) el('status').textContent = 'End of test strip ahead · slow down and turn around';
      else if (world === course) el('status').textContent = `Suspension course · ${surface} · rolling bumps between amber posts`;
      else el('status').textContent = `Riverside · ${surface}${near.distance > 10 ? ' · R / Y returns to asphalt' : ' · free drive'}`;
      if (physics.position.y < world.killY) reset();
    } else { orbit.update(); interior?.update(dt, physics); }
    if(frameCount % 6 === 0 || !driving) updateMap();
    valley.updateScenery(camera.position,!driving);
    scenery.update(camera.position,!driving);
    renderPhysicsArea();
    renderTerraceJump();
    renderer.render(scene, camera);
    Object.assign(el('speed').dataset,{drawCalls:String(renderer.info.render.calls),triangles:String(renderer.info.render.triangles),sceneryPlacements:String(scenery.layout.records.length),surfaceDetail:String(surfaceDetail)});
    input.endFrame();
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    accumulator = 0; previousTime = performance.now(); driveControls.reset(); physics.controls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  });
  window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
}
boot().catch((error) => { console.error(error); el('status').textContent = 'Study could not load'; el('load-error').textContent = error.message; });
