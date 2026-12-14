// Compare the same camera and lighting with and without the single rubber
// layer. Keep the normal flour effects, vehicle, shadow and road shaders.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir='_work/midnight-tread';
mkdirSync(dir,{recursive:true});
const server=process.env.SNACK_TEST_URL ? null : await createServer({configFile:false,cacheDir:dir+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});

function fixture() {
  const r=window.__midnight.runtime;
  const {physics:p,world,scene,camera,renderer}=r;
  const mesh=scene.getObjectByName('타이어 자국 · skid marks');
  const q=world.index.points[43],turn=world.index.nearest(q.x,q.z).heading;
  const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const clock=mesh.material.uniforms.clock;
  const report=()=>({t:clock.value,kph:+p.speedKmh.toFixed(2),count:mesh.geometry.drawRange.count/6});
  const place=([speed,wet])=>{
    r.night.preferences.wet=wet;
    r.preferences();
    p.place(q.clone().setY(q.y+2),turn);
    p.controls={throttle:0,steer:0,brake:0,handbrake:true};
    for(let i=0;i<144;i++)p.step(1/120);
    p.velocity.set(0,0,speed).applyQuaternion(p.quaternion);
    r.tread.reset();r.flour.reset();
    r.resumeRoaming();
    return clock.value;
  };
  const capture=overhead=>{
    const lens=camera.clone();
    if(overhead){
      const center=q.clone().lerp(p.position,.45);
      const offset=p.position.clone().sub(q).setY(0).normalize().multiplyScalar(-7);
      lens.position.copy(center).add(offset);lens.position.y+=12.3;
      lens.fov=67;lens.lookAt(center);lens.updateProjectionMatrix();
    }
    const pixels=()=>{
      renderer.render(scene,lens);
      const data=new Uint8Array(4*w*h);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    };
    const visible=mesh.visible;
    mesh.visible=false;
    const before=pixels(),base=renderer.info.render.calls;
    mesh.visible=visible;
    const after=pixels(),draws=renderer.info.render.calls-base;
    let affected=0,change=0;
    for(let i=0;i<before.length;i+=4){
      const diff=Math.abs(after[i]-before[i])+Math.abs(after[i+1]-before[i+1])+Math.abs(after[i+2]-before[i+2]);
      if(diff>9){affected++;change+=diff;}
    }
    return {file:renderer.domElement.toDataURL(),...report(),affected,draws,
      mean:affected?+(change/(affected*3)).toFixed(2):0};
  };
  window.treadTest={capture,report,place};
}

let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  const base=process.env.SNACK_TEST_URL||server.resolvedUrls.local[0];
  await page.goto(new URL('midnight.html?test',base.replace(/\/?$/,'/')).href);
  await page.click('#begin');
  await page.waitForFunction(()=>window.__midnight?.runtime.stage==='roam');
  await page.evaluate(fixture);
  const place=(speed,wet)=>page.evaluate(values=>window.treadTest.place(values),[speed,wet]);
  const until=t=>page.waitForFunction(t=>window.treadTest.report().t>=t,t);
  const report=()=>page.evaluate(()=>window.treadTest.report());
  const key=page.keyboard,results=[];
  const snapshot=async(label,overhead)=>{
    const {file,...stats}=await page.evaluate(overhead=>window.treadTest.capture(overhead),overhead);
    writeFileSync(dir+'/'+label+'.png',Buffer.from(file.split(',')[1],'base64'));
    results.push({label,...stats});
    return stats;
  };
  for(const wet of [false,true]) {
    const sky=wet?'rain':'dry';
    const start=await place(18,wet);
    await key.down('s');await until(start+1.16);
    const brake=await snapshot(sky+'-brake',false);
    await key.press('Escape');await key.up('s');
    await page.waitForFunction(()=>window.__midnight.runtime.paused);
    const frozen=await report();
    const high=await snapshot(sky+'-stop',true);
    await page.waitForTimeout(180);
    assert.deepEqual(await report(),frozen);
    assert.equal(brake.draws,1);assert.ok(high.affected>0);
    const drift=await place(14,wet);
    await key.down('Space');await key.down('d');await until(drift+.69);
    await snapshot(sky+'-turn',false);
    await key.up('d');await key.up('Space');
    await until(drift+1.47);
    const turn=await snapshot(sky+'-drift',true);
    assert.equal(turn.draws,1);assert.ok(turn.affected>0);
    const go=await place(0,wet);
    await key.down('w');await until(go+1.55);await key.up('w');
    await snapshot(sky+'-launch',false);
    await key.press('r');await page.waitForTimeout(230);
    assert.equal((await report()).count,0);
  }
  console.table(results);
  writeFileSync(dir+'/results.json',JSON.stringify(results,null,2));
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await server?.close();
}
