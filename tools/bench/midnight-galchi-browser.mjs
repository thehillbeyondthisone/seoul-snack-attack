import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const out='_work/midnight-galchi';
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const packed=process.argv.includes('--packed');
const server=packed?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser,host,done;
try{
  let address;
  if(packed){
    host=spawn('_work/Midnight-Delivery/Midnight.exe',['--check-server'],
      {windowsHide:true,stdio:['pipe','pipe','inherit'],timeout:180000});
    done=once(host,'exit');
    for await(const line of createInterface({input:host.stdout})){
      if(line.startsWith('http://127.0.0.1:')){address=line;break;}
    }
    assert.ok(address);
  }else{
    await server.listen();address=server.resolvedUrls.local[0];
  }
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message); console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.goto(new URL('/midnight.html?test',address).href);
  await page.click('#begin',{timeout:45000});
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  async function park(k,dir,wet=false){
    await page.evaluate(({k,dir,wet})=>{
      const {runtime:r}=window.__midnight;
      const {physics:p,world:{index:{points}}}=r;
      r.night.preferences.wet=wet;r.preferences();
      const spot=points[k].clone(),forward=points[k+dir].clone().sub(spot);
      p.place(spot.setY(spot.y+2),Math.atan2(forward.x,forward.z));
      p.controls={throttle:0,brake:0,steer:0,handbrake:true};
      for(let i=0;i<140;i++)p.step(1/120);
      r.resumeRoaming();
    },{k,dir,wet});
    await page.waitForTimeout(530);
    await page.keyboard.press('u');
    await page.waitForTimeout(90);
  }
  const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
  await park(11,1);
  await shot('from-harbor');
  await park(28,1);
  await page.keyboard.press('q');
  await page.waitForTimeout(380);
  await shot('market');
  await page.waitForFunction(()=>window.__midnight.runtime.galchi.music.status.answers>=10);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.__midnight.runtime.paused);
  const time=()=>page.evaluate(()=>window.__midnight.runtime.galchi.music.status.age);
  const t=await time();
  await page.waitForTimeout(180);
  assert.equal(await time(),t);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.__midnight.runtime.paused);
  await park(47,-1,true);
  await shot('reverse');
  await park(28,1,true);
  // Reproducible contact prints from the live WebGL scene. Pose only the
  // preview camera and market animation, with the simulation between frames.
  for(const id of ['galchi-market','galchi-monger','galchi-hairtail']){
    const png=await page.evaluate(id=>{
      const {runtime:r}=window.__midnight;
      const {galchi:g,scene,camera,renderer,world}=r;
      const cam=camera.clone(),u=g.school.fish.material.uniforms;
      u.clockTime.value=1.9;u.bass.value=.46;
      const view=(eye,target,fov)=>{
        cam.position.set(...eye);cam.lookAt(...target);
        cam.fov=fov;cam.updateProjectionMatrix();
      };
      if(id==='galchi-monger'){
        view([-117.25,4.06,467.62],[-114.9,3.58,463.83],36);
      }else if(id==='galchi-hairtail'){
        u.clockTime.value=(Math.PI/2+5*Math.PI*2-1.4*20)/.83;
        const p=world.index.points[20];
        view([p.x+.71,p.y+5.4,p.z-2.48],[p.x+.34,p.y+5.72,p.z+4.1],30);
      }else{
        const p=world.index.points[28];
        view([p.x+10.8,p.y+5.37,p.z-1.21],[p.x-8,p.y+2.31,p.z+.67],61);
      }
      g.school.draw(g.chimes,'house',false,false);
      renderer.render(scene,cam);
      return renderer.domElement.toDataURL('image/png');
    },id);
    const path=process.argv.includes('--previews')?'tools/blender/previews':out;
    writeFileSync(path+'/'+id+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
  const stats=await page.evaluate(()=>{
    const {runtime:r}=window.__midnight;
    const g=r.galchi;
    r.night.preferences.reduced=r.night.preferences.low=true;
    g.update(.02,{beat:1});
    const u=g.school.fish.material.uniforms,start=u.clockTime.value;
    g.update(.05,{beat:1});
    return {still:start===u.clockTime.value && u.bass.value===0,fish:g.school.fish.count,
      visible:g.group.visible,answers:g.music.status.answers};
  });
  assert.ok(stats.still && stats.visible && stats.fish===26 && stats.answers>=10);
  console.log(await page.evaluate(()=>{
    const {renderer}=window.__midnight.runtime;
    const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {driver:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),...renderer.info.render};
  }));
  assert.deepEqual(errors,[]);
  console.log('PASS Silver Hairtail, two approaches, bell, pause, reduced motion and low mode',stats);
} finally {
  await browser?.close();await server?.close();
  if(host){host.stdin.end('\n');await done;}
}
