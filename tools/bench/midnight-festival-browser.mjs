// Standalone WebGL art review. Provide PLAYWRIGHT_MODULE if Playwright is not
// installed in node_modules. No camera or driving fixtures ship in the build.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-festival';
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
  import { createFestival } from '/src/midnight/festival.js';
  import { createMarket } from '/src/midnight/market.js';
  const data=await (await fetch('/data/mokpo-study.json')).json();
  const manager=new THREE.LoadingManager(), def=getVehicle('pocha');
  const {group,metadata}=await loadValleyBuildings(manager,data);
  const world=createMokpoWorld(data,{buildings:group,metadata,artTextures:createMokpoArtTextures(),surfaceTextures:createRuralSurfaceTextures()});
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene(), sun=new THREE.DirectionalLight(), hemi=new THREE.HemisphereLight();
  sun.position.set(-300,600,250);sun.target.position.set(-50,15,200);
  const camera=new THREE.PerspectiveCamera(60,1,.1,2200);
  const truck=await loadVehicle(manager,def);
  truck.makeover.setEnabled(true);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-400,right:400,top:400,bottom:-400,near:1,far:1200});
  sun.shadow.normalBias=.2;sun.shadow.bias=-.0001;
  world.group.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=o.name.startsWith('mokpo-');}});
  truck.group.traverse(o=>{if(o.isMesh) o.castShadow=o.receiveShadow=true;});
  scene.add(world.group,truck.group,sun,sun.target,hemi);
  const physics=new VehiclePhysics(world), chase=new ChaseCamera(camera,world);
  Object.assign(physics.params,studyPochaParams(def));
  physics.attach(truck);
  function drive(index) {
    const p=world.index.points[index], q=world.index.points[index+1];
    if(p) physics.place(p.clone().add(new THREE.Vector3(0,2,0)),Math.atan2(q.x-p.x,q.z-p.z));
    else physics.place(world.spawn.position,world.spawn.heading);
    for(let i=0;i<240;i++) physics.step(1/120);
    truck.group.position.copy(physics.meshPosition);
    truck.group.quaternion.copy(physics.quaternion);
    truck.update(1/60,physics);
    chase.snapTo(physics);
  }
  drive();
  const player={activePosition:physics.position,isDriving:true};
  const market=await createMarket({world,scene,physics,player,manager});
  const festival=createFestival({world,scene,physics,player,camera,renderer,truck,sun,hemi});
  window.shot=([mode,w,h,index])=>{
    renderer.setSize(w,h);
    camera.aspect=w/h;
    const title=mode==='menu',finale=mode==='finale';
    if(title || finale) {
      drive();
      const view=title ? festival.titleShot() : festival.finaleShot();
      camera.position.copy(view.position);camera.lookAt(view.target);camera.fov=view.fov;
    } else {
      drive(index);
      if (mode==='bay' || mode==='bridge') {
        const p=world.index.points[index];
        camera.position.copy(p).add(new THREE.Vector3(0,2.35,4.25));
        camera.lookAt(p.clone().add(mode==='bay' ? new THREE.Vector3(-10,1,34) : new THREE.Vector3(-41,1,23)));
      }
    }
    camera.updateProjectionMatrix();
    const options={title,finale,beat:.65,energy:.43,stamps:index==null ? 0 : 8};
    festival.update(.02,options);
    if(finale) {
      festival.burst(physics.position,.9);
      festival.update(1.1,options);
      festival.burst(physics.position,.9);
    }
    festival.update(.74,options);
    renderer.render(scene,camera);
    return {draws:renderer.info.render.calls,png:renderer.domElement.toDataURL('image/png')};
  };
`;
const server=await createServer({
  configFile:false, cacheDir:'_work/midnight-festival/vite', server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  optimizeDeps:{exclude:['three-mesh-bvh']},
  plugins:[{
    name:'festival-review',
    configureServer(server){
      server.middlewares.use((request,response,next)=>{
        if(request.url!=='/') return next();
        response.setHeader('Content-Type','text/html');
        response.end('<link rel="icon" href="data:,"><script type="module" src="/festival-review.js"></script>');
      });
    },
    resolveId(id){return id==='/festival-review.js' ? id : null;},
    load(id){return id==='/festival-review.js' ? entry : null;},
  }],
});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e)); console.error(String(e));});
  page.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text()); console.error(msg.text());}});
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(()=>window.shot!=null,null,{timeout:30000});
  const shots=[
    ['menu',1280,720],['menu',960,800],['finale',1280,720],['drive',1280,720],
    ['drive',1120,630,43],['drive',1120,630,376],['drive',1120,630,245],['menu',390,844],['finale',390,844],
    ['drive',1120,630,148],['drive',1120,630,334],['bay',1120,630,46],['bridge',1120,630,46],
  ];
  for(const shot of shots) {
    const {draws,png}=await page.evaluate(s=>window.shot(s),shot);
    assert.equal(errors.length,0,errors.join('\n'));
    const name=shot.join('-');
    writeFileSync(out+'/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
    console.log('PASS',name,draws,'draws');
  }
} finally {
  await browser?.close();
  await server.close();
}
