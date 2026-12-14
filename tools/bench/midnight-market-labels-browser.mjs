// Side by side from both road directions, then tipped up like a bell launch.
// Use the real instanced shader including the courier cutaway. No test pose
// or manually placed actor ships with the game.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync,watchFile,unwatchFile} from 'node:fs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='_work/midnight-labels';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
const png=(id,data)=>writeFileSync(out+'/'+id+'.png',Buffer.from(data.split(',')[1],'base64'));
async function inspect() {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const url=new URL('midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:75000});
  await page.screenshot({path:out+'/title.png'});
  await page.locator('#begin').click();
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  const sheet=await page.evaluate(async()=>{
    const {hud,runtime:r}=window.__midnight;
    hud.open('pause');
    const {market,manager,camera,scene,world,renderer}=r;
    const {loadMarketMenu}=await import('/src/midnight/market-menu.js');
    const {Matrix4,Vector3}=await import('/node_modules/three/build/three.module.js');
    const menu=await loadMarketMenu(manager,'/');
    const batch=market.group.children.filter(o=>o.isInstancedMesh);
    const food=batch.slice(0,4);
    const labels=food[0].material.map;
    if(batch.length!==6 || batch[4].material.map || batch[5].material.map)throw Error('unexpected jar art');
    if(!food.every(o=>o.material.map===labels && o.material.emissiveMap===labels))throw Error('sheet not shared');
    if(!food.every(o=>String(o.material.onBeforeCompile).includes('dishDepth')))throw Error('missing cutaway');
    const ink=food.map(m=>m.geometry.attributes.color);
    function frame() {
      renderer.render(scene,camera);
      const {calls,triangles}=renderer.info.render;
      return {calls,triangles,image:renderer.domElement.toDataURL('image/png')};
    }
    window.inspectLabels=pose=>{
      if(pose!=='spawn') {
        const mid=world.index.points[31].clone();
        const base=mid.y;
        camera.position.copy(mid).add(new Vector3(0,2.31,6.3));
        camera.lookAt(mid.x,base+1.35,mid.z);
        camera.fov=48;camera.updateProjectionMatrix();camera.updateMatrixWorld();
        const front=pose==='front';
        for(const [i,m] of food.entries()){
          const x=[-3.18,-1.15,1.01,3.41][i], z=mid.z;
          const mat=new Matrix4();
          if(i<2)mat.makeRotationY(front?0:Math.PI);
          else mat.makeRotationX(front?1.36:-1.6);
          const floor=world.findGround(mid.x+x,z).point.y;
          mat.setPosition(mid.x+x,floor+(i<2?0:1.35),z);
          m.setMatrixAt(0,mat);m.count=1;m.instanceMatrix.needsUpdate=true;
        }
      }
      return [false,true].map(show=>{
        for(const [i,m] of food.entries()){
          m.material.map=m.material.emissiveMap=show?labels:null;
          m.material.emissive.set(show?'#5b4654':'#341e23');
          m.material.needsUpdate=true;
          m.geometry.setAttribute('color',show?ink[i]:menu[i].geometry.attributes.color);
        }
        return frame();
      });
    };
    window.releaseLabels=()=>{
      let count=0;labels.addEventListener('dispose',()=>count++);
      market.dispose();
      market.dispose();
      return count;
    };
    return labels.image.toDataURL('image/png');
  });
  png('sheet',sheet);
  for(const pose of ['spawn','front','back']) {
    const [a,b]=await page.evaluate(pose=>inspectLabels(pose),pose);
    png(pose+'-before',a.image);png(pose+'-after',b.image);
    assert.equal(a.calls,b.calls);assert.equal(a.triangles,b.triangles);
    assert.notEqual(a.image===b.image,true);
    assert.deepEqual(errors,[]);
    console.log(pose,{drawsAdded:b.calls-a.calls,trianglesAdded:b.triangles-a.triangles});
  }
  assert.equal(await page.evaluate(()=>releaseLabels()),1);
  await page.close();
}

try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  await inspect();
  if(process.argv.includes('--review') && server) {
    // Wait with the tab closed. An art revision can reuse the same Chrome.
    const file='src/midnight/market-labels.js';
    if(await new Promise(resolve=>{
      const timer=setTimeout(()=>{unwatchFile(file);resolve(false);},180000);
      watchFile(file,{interval:400},()=>{unwatchFile(file);clearTimeout(timer);resolve(true);});
    })){
      server.moduleGraph.invalidateAll();
      await inspect();
    }
  }
} finally {
  await browser?.close();
  await server?.close();
}
