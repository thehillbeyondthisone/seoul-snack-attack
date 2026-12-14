// Put the truck on an approach to singer 6. From here on the standard pad
// steers, accepts and drives. Capture race landmarks from the chase camera.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {drive,installPilot} from './midnight-full-book-pilot.mjs';

const before=process.argv.includes('--before'),loss=process.argv.includes('--loss');
const out='_work/midnight-sprint/'+(before?'before':loss?'loss':'after');
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,
  cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(installPilot);
  await page.goto(new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]).href);
  await page.locator('#title [data-tab=options]').click({timeout:60000});
  await page.locator('[data-pref=low]').click();
  if(loss)await page.locator('#page [data-action=language]').click();
  await page.keyboard.press('Escape');
  await page.locator('#begin').click();
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  await page.evaluate(()=>{
    const {runtime:r}=window.__midnight;
    const points=r.world.index.points,p=r.physics;
    const k=Math.round((points.length-1)*r.street.singers[5].station)-50;
    const origin=points[k].clone(),delta=points[k+1].clone().sub(points[k-1]);
    p.place(origin.setY(origin.y+2),Math.atan2(delta.x,delta.z));
    p.controls={throttle:0,brake:0,steer:0,handbrake:true};
    for(let i=0;i<140;i++)p.step(1/120);
    r.resumeRoaming();
    const rendered=window.sprintFrames={large:0,maxOpacity:0,signs:0};
    const projected=origin.clone();
    function check(sprite,singer){
      const native=sprite.onBeforeRender;
      sprite.onBeforeRender=function(renderer,scene,camera,...rest){
        native.call(this,renderer,scene,camera,...rest);
        if(camera!==r.camera)return;
        const depth=-projected.setFromMatrixPosition(sprite.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
        const ratio=sprite.scale.y*camera.projectionMatrix.elements[5]/(2*depth);
        if(singer && ratio>.45){
          rendered.large++;
          rendered.maxOpacity=Math.max(rendered.maxOpacity,sprite.material.opacity);
        }
        if(!singer && sprite.material.opacity>.55)rendered.signs++;
      };
    }
    for(const s of r.street.singers)check(s.face,true);
    r.scene.getObjectByName('김밥 대결 · gates')?.traverse(o=>{if(o.isSprite)check(o,false);});
  });
  const shot=async (label,condition)=>{
    await page.waitForFunction(condition,null,{timeout:95000});
    await page.screenshot({path:out+'/'+label+'.png'});
    console.log(label,await page.evaluate(()=>{
      const {rally,night,physics}=window.__midnight.runtime,r=rally.current;
      return [r&&Math.round(r.distance),r&&Math.round(r.length-r.distance),Math.round(physics.speedKmh),night.has('race')];
    }));
  };
  page.evaluate(drive,{to:'steam',extra:!loss}).catch(e=>{
    if(!page.isClosed())errors.push(e.message);
  });
  await shot('01-approach',()=>{
    const {street,player}=window.__midnight.runtime;
    return street.singers[5].point.distanceTo(player.activePosition)<34;
  });
  if(loss){
    await page.waitForFunction(()=>window.__midnight.runtime.rally.available());
    await page.keyboard.press('KeyE');
  }
  await shot('02-start',()=>window.__midnight.runtime.rally.current?.distance>2);
  await shot('03-chase',()=>window.__midnight.runtime.rally.current?.distance>13);
  await shot('04-split',()=>{
    const r=window.__midnight.runtime.rally.current;
    return r && r.mid-r.distance<24;
  });
  await shot('05-split-close',()=>{
    const r=window.__midnight.runtime.rally.current;
    return r && r.mid-r.distance<10;
  });
  await shot('06-passed',()=>window.__midnight.runtime.rally.current?.split);
  if(!loss) {
    await shot('07-finish',()=>{
      const r=window.__midnight.runtime.rally.current;
      return r && r.length-r.distance<24;
    });
    await shot('08-finish-close',()=>{
      const r=window.__midnight.runtime.rally.current;
      return r && r.length-r.distance<10;
    });
  }
  await shot('09-result',()=>!window.__midnight.runtime.rally.current);
  await page.waitForTimeout(410);
  await shot('10-after',()=>true);
  const lead=await page.evaluate(()=>window.__midnight.runtime.night.run.stats.lead);
  const seen=await page.evaluate(()=>window.sprintFrames);
  if(!before){
    assert.ok(seen.signs>15,'pennants were visible');
    assert.ok(seen.large>0 && seen.maxOpacity<.01,'singer faded in front of the chase camera');
  }
  assert.equal(lead>0,!loss);
  assert.deepEqual(errors,[]);
  console.log('PASS sprint', {loss,lead,...seen});
} finally {await browser?.close();await server?.close();}
