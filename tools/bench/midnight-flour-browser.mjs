// Run the effect in an isolated copy of the native festival with no save,
// audio or gameplay hooks. Captures include the real truck and courier rigs.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-flour';
mkdirSync(out,{recursive:true});
const entry=`
  import * as THREE from 'three';
  import { createMokpoWorld } from '/src/world/mokpo-study.js';
  import { loadValleyBuildings } from '/src/world/rural-valley.js';
  import { createMokpoArtTextures } from '/src/world/mokpo-neighborhood-art.js';
  import { createRuralSurfaceTextures } from '/src/world/rural-surface-detail.js';
  import { VehiclePhysics } from '/src/vehicle/physics.js';
  import { studyPochaParams } from '/src/vehicle/rural-profile.js';
  import { getVehicle } from '/src/game/data/vehicles.js';
  import { loadVehicle } from '/src/vehicle/vehicle.js';
  import { ChaseCamera } from '/src/vehicle/camera.js';
  import { OnFootCamera } from '/src/character/camera.js';
  import { PlayerCharacter } from '/src/character/controller.js';
  import { dressCourier } from '/src/midnight/courier.js';
  import { createFestival } from '/src/midnight/festival.js';
  import { createFlour } from '/src/midnight/flour.js';
  import { PopJump } from '/src/midnight/neighborhood.js';
  const data=await (await fetch('/data/mokpo-study.json')).json();
  const manager=new THREE.LoadingManager(), def=getVehicle('pocha');
  const {group,metadata}=await loadValleyBuildings(manager,data);
  const world=createMokpoWorld(data,{buildings:group,metadata,artTextures:createMokpoArtTextures(),surfaceTextures:createRuralSurfaceTextures()});
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene(), sun=new THREE.DirectionalLight(), hemi=new THREE.HemisphereLight();
  sun.position.set(-300,600,250);
  const camera=new THREE.PerspectiveCamera(60,1,.1,2200);
  const truck=await loadVehicle(manager,def);
  truck.makeover.setEnabled(true);
  scene.add(world.group,truck.group,sun,sun.target,hemi);
  const physics=new VehiclePhysics(world), chase=new ChaseCamera(camera,world), foot=new OnFootCamera(camera,world);
  Object.assign(physics.params,studyPochaParams(def));
  physics.attach(truck);
  const player=new PlayerCharacter({scene,city:world,phys:physics,getVehicleDef:()=>def,gameplayProfile:'stunt'});
  const shared={world,scene,physics,player,camera,renderer,truck,sun,hemi,manager,baseUrl:'/'};
  await dressCourier(shared);
  const festival=createFestival(shared), flour=createFlour(shared);
  const root=scene.children.find(c=>c.name.includes('midnight trails'));
  const pop=new PopJump({...shared,night:{unlocked:true,has(){return false;},stamp(){},record(){}}});
  let landing;
  window.shot=([mode,index,frames,track=2,portrait=false])=>{
    const w=portrait ? 390 : 1280, h=portrait ? 844 : 720;
    renderer.setSize(w,h); camera.aspect=w/h; camera.updateProjectionMatrix();
    flour.reset(); pop.reset();
    const p=world.index.points[index], q=world.index.points[index+1];
    const angle=Math.atan2(q.x-p.x,q.z-p.z);
    const dive=mode==='dive' || mode==='tumble', slide=mode.startsWith('drift') || mode==='reduced';
    const jump=mode==='launch'||mode==='land';
    landing=null;
    const drive=world.spawn;
    physics.place(dive ? drive.position : p, dive ? drive.heading : angle);
    physics.controls={throttle:0,steer:0,brake:0,handbrake:true};
    for(let i=0;i<180;i++) physics.step(1/120);
    if(slide) {
      physics.velocity.set(6,0,17).applyQuaternion(physics.quaternion);
      physics.controls.steer=.85;
    }
    player._setMode(dive ? 'onFoot' : 'driving');
    if(!dive) player.state='driving';
    if(dive) {
      player.state='idle'; player.position.copy(p); player.heading=angle;
      if(mode==='dive') player.position.y=world.findGround(p.x,p.z).point.y+.05;
      player.grounded=true; player.velocity.set(0,0,0);
      foot.setHeading(angle); foot.update(0,player);
    }
    chase.angleIndex=mode==='drift-high' ? 2 : 1;
    chase.snapTo(physics);
    if(jump) {
      const issue=pop.launch();
      if(issue) throw Error(issue);
      flour.launch();
    }
    let draws=0;
    for(const mesh of root.children) mesh.onBeforeRender=()=>draws++;
    const opts={track,energy:.64,beat:.85,reduced:mode==='reduced'};
    for(let i=0;i<frames;i++) {
      for(let j=0;j<2;j++) {
        physics.step(1/120);
        const flight=pop.flight;
        pop.fixed(1/120);
        if(flight>0 && pop.flight===null) landing=i;
        if(dive) player.updateFixed(1/120,{held:()=>false,pressed:key=>i===0 && key==='dive',moveAxes:()=>({x:.55,y:.8})},foot.forward);
      }
      if(dive) {player.updateVisual(1/60);foot.update(1/60,player);}
      else chase.update(1/60,physics);
      flour.update(1/60,opts);
      festival.update(1/60,opts);
    }
    truck.group.position.copy(physics.meshPosition);
    truck.group.quaternion.copy(physics.quaternion);
    truck.update(1/60,physics);
    renderer.render(scene,camera);
    return {draws,landing,state:player.state,png:renderer.domElement.toDataURL('image/png')};
  };
`;
const server=await createServer({
  configFile:false,cacheDir:out+'/vite',server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  optimizeDeps:{exclude:['three-mesh-bvh']},
  plugins:[{
    name:'flour-review',
    configureServer(server){
      server.middlewares.use((request,response,next)=>{
        if(request.url!=='/') return next();
        response.setHeader('Content-Type','text/html');
        response.end('<link rel="icon" href="data:,"><script type="module" src="/flour-review.js"></script>');
      });
    },
    resolveId(id){return id==='/flour-review.js' ? id : null;},
    load(id){return id==='/flour-review.js' ? entry : null;},
  }],
});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(String(e));});
  page.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text());console.error(msg.text());}});
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(()=>window.shot!=null,null,{timeout:30000});
  const shots=[
    ['drift',43,23],['drift-high',334,30,0],['launch',43,11],['launch',43,24],
    ['land',43,88],['dive',46,5],['tumble',46,8],['drift',46,23,4,true],['reduced',43,23],
  ];
  for(const shot of shots) {
    const {draws,landing,state,png}=await page.evaluate(s=>window.shot(s),shot);
    assert.equal(errors.length,0,errors.join('\n'));
    const name=shot.join('-');
    writeFileSync(out+'/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
    console.log(name,draws,'draws',landing==null ? state : 'landed '+landing);
    if(shot[0]==='reduced') assert.equal(draws,0);
    else assert.ok(draws>=1 && draws<=3);
    if(shot[0]==='land') assert.ok(landing>20);
    if(shot[0]==='dive') assert.equal(state,'dive');
    if(shot[0]==='tumble') assert.equal(state,'tumble');
  }
} finally {
  await browser?.close();
  await server.close();
}
