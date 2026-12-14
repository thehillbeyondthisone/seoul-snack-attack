// Inspect the ink under actual trim and grilles, then ring from the truck
// and drive past the neighborhood shops using the live game loop.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-windows';
mkdirSync(out,{recursive:true});
const server=await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.goto(server.resolvedUrls.local[0]+'midnight.html?test');
  await page.waitForFunction(()=>window.__midnight || !document.getElementById('error').hidden);
  assert.equal(await page.locator('#why').textContent(),'');
  await page.locator('#begin').click();
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  const counts=await page.evaluate(()=>{
    const r=window.__midnight.runtime, {scene,world,renderer,camera}=r;
    const crowd=scene.children.find(m=>m.name.endsWith('window neighbors'));
    const u=crowd.material.uniforms;
    const {sill,frame}=crowd.geometry.attributes;
    function position(i) {
      return world.spawn.position.clone().fromBufferAttribute(sill,i);
    }
    const lotNames=[];
    world.group.traverse(o=>{if(o.material?.name==='glass')lotNames.push(o.name);});
    const types=new Set(), heights={};
    for(let i=0;i<sill.count;i++){
      types.add(sill.getW(i));
      const h=frame.getW(i).toFixed(2);
      heights[h]=(heights[h]||0)+1;
    }
    window.checkWindow={crowd,u,position};
    renderer.render(scene,camera);
    const n=renderer.info.render.calls;
    crowd.visible=false;
    renderer.render(scene,camera);
    const calls=n-renderer.info.render.calls;
    crowd.visible=true;
    return {calls,types:types.size,count:sill.count,heights,lotNames};
  });
  console.log(counts);
  assert.equal(counts.calls,1);
  assert.equal(counts.types,4);
  const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
  async function ring() {
    await page.keyboard.down('q');
    await page.waitForTimeout(140);
    await page.keyboard.up('q');
    await page.waitForFunction(()=>window.checkWindow.u.since.value<.8,null,{timeout:5000});
    await page.waitForFunction(()=>window.checkWindow.u.since.value>.71);
  }
  await ring();
  await shot('pocha-road');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.__midnight.runtime.paused);
  const freeze=await page.evaluate(()=>window.checkWindow.u.since.value);
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>window.checkWindow.u.since.value),freeze);
  const portraits=await page.evaluate(()=>{
    const {crowd,u,position}=window.checkWindow;
    const {camera,renderer,scene}=window.__midnight.runtime;
    const {sill,frame}=crowd.geometry.attributes;
    const prev=camera.clone(), shots=[];
    const bell=u.bell.value.clone(), courier=u.courier.value.clone(), since=u.since.value;
    for(const [name,i,range] of [['home',27,3],['radish',0,3],['shop',1,4],['shop2',21,4],
      ['pocha',45,6],['moon',46,6]]){
      if(i>=sill.count)throw Error('Missing '+name+' window');
      const spot=position(i);
      const height=frame.getW(i);
      spot.y+=height*.48;
      camera.position.copy(spot);
      camera.position.x-=frame.getY(i)*range;
      camera.position.z+=frame.getX(i)*range;
      camera.position.y-=range>4 ? 2.35 : .22;
      camera.lookAt(spot);
      camera.fov=38; camera.updateProjectionMatrix();
      u.bell.value.copy(spot);u.courier.value.copy(camera.position);
      for(const active of [false,true]){
        u.since.value=active ? .93 : 10;
        renderer.render(scene,camera);
        shots.push([name+(active?'-bell':''),renderer.domElement.toDataURL()]);
      }
      if(shots.at(-1)[1]===shots.at(-2)[1])throw Error('No visible reaction in '+name);
    }
    camera.copy(prev);
    u.bell.value.copy(bell); u.courier.value.copy(courier); u.since.value=since;
    return shots;
  });
  for(const [name,url] of portraits)writeFileSync(out+'/'+name+'.png',Buffer.from(url.split(',')[1],'base64'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.__midnight.runtime.paused);
  for(const station of [134,171,432]) {
    await page.evaluate(index=>{
      const {world,physics,queued}=window.__midnight.runtime;
      const p=world.index.points[index], q=world.index.points[index+1];
      physics.place(p.clone().setY(p.y+2),Math.atan2(q.x-p.x,q.z-p.z));
      physics.controls={handbrake:true,steer:0,throttle:0,brake:0};
      for(let i=0;i<140;i++)physics.step(1/120);
      queued.add('KeyC');
    },station);
    await page.waitForFunction(()=>window.__midnight.runtime.cockpit);
    await page.keyboard.press('c');
    await page.waitForFunction(()=>!window.__midnight.runtime.cockpit);
    await page.keyboard.down('w');
    await ring();
    await shot('drive-'+station);
    await page.keyboard.up('w');
    await page.waitForTimeout(420);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS artwork on glass, bell, pause and drive');
}finally{
  await browser?.close();
  await server.close();
}
