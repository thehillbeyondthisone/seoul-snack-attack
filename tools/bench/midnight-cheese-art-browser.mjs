// Examine the actual pulled dish and re-render the same dynamic geometry
// in isolation for color, near-camera fade and triangle/draw diagnostics.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir='_work/midnight-cheese-art';
mkdirSync(dir,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:dir+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
function capture(view){
  const {market,renderer,scene,camera,physics,sun}=window.__midnight.runtime;
  const [a,b]=market.cheese.points;
  const mesh=market.group.getObjectByName('치즈 추가 · cheese pull');
  const lens=camera.clone(),gl=renderer.getContext();
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const center=a.clone().lerp(b,.5);
  const side=b.clone().sub(a).cross(a.clone().set(0,1,0)).normalize();
  if(side.dot(center.clone().sub(physics.position))<0)side.negate();
  const isolate=['night','day','detail','clip'].includes(view);
  const stage=isolate?new scene.constructor():scene;
  const layer=isolate?mesh.clone():mesh;
  if(isolate){
    stage.background=sun.color.clone().setHex(view==='day'?0xffebcd:0x362754);
    stage.add(layer);
  }
  if(view!=='drive'){
    const close=view==='detail';
    const dist=view==='clip'?.26:close?3.9:Math.max(3.65,a.distanceTo(b)*.9);
    lens.position.copy(center).addScaledVector(side,dist);
    lens.position.y+=view==='clip'?0:dist*(view==='side'?.51:.17);
    center.y-=close?.23:.11;
    lens.lookAt(center);
    lens.fov=close?16:43;
    lens.updateProjectionMatrix();
  }
  const pixels=()=>{
    renderer.render(stage,lens);
    const result=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,result);
    return result;
  };
  layer.visible=false;
  const before=pixels(),base=renderer.info.render.calls;
  layer.visible=true;
  const after=pixels(),draws=renderer.info.render.calls-base;
  let area=0,gold=0;
  for(let i=0;i<after.length;i+=4){
    const d=Math.abs(after[i]-before[i])+Math.abs(after[i+1]-before[i+1])+Math.abs(after[i+2]-before[i+2]);
    if(d<10)continue;
    area++;
    if(after[i]>225 && after[i+1]>125 && after[i+2]+40<after[i])gold++;
  }
  return {draws,gold,area,span:a.distanceTo(b),file:renderer.domElement.toDataURL()};
}
let browser;
try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href);
  await page.locator('#begin').click({timeout:60000});
  await page.keyboard.down('KeyQ');
  await page.waitForFunction(()=>window.__midnight.runtime.market.snapshot().charge>.73);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(()=>window.__midnight.runtime.market.snapshot().cheese>0);
  await page.keyboard.up('KeyQ');
  await page.waitForTimeout(1250);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.__midnight.runtime.paused);
  const rows={};
  for(const view of ['drive','side','night','detail','day','clip']){
    const {file,...sample}=await page.evaluate(capture,view);
    writeFileSync(dir+'/'+view+'.png',Buffer.from(file.split(',')[1],'base64'));
    rows[view]=sample;
  }
  console.table(rows);
  for(const item of Object.values(rows))assert.equal(item.draws,1);
  for(const item of [rows.night,rows.detail,rows.day])assert(item.area>500 && item.gold>item.area*.33);
  assert.equal(rows.clip.area,0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.__midnight.runtime.paused);
  await page.keyboard.press('KeyQ',{delay:100});
  await page.waitForFunction(()=>!window.__midnight.runtime.market.group.getObjectByName('치즈 추가 · cheese pull').visible);
  assert.deepEqual(errors,[]);
  console.log('PASS single draw, camera fade, visible night/day cheese, release');
} finally {
  await browser?.close();
  await server?.close();
}
