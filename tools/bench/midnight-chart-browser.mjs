// Check the print against the loaded Mokpo terrain. Compare a second
// uninterrupted draw and verify that the rotating minimap stays untouched.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-chart';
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
  page.on('pageerror',e=>{errors.push(String(e));console.error(String(e));});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.addInitScript(()=>localStorage.setItem('snack-attack-midnight-v1',JSON.stringify({preferences:{low:true}})));
  await page.goto(server.resolvedUrls.local[0]+'midnight.html?test');
  await page.waitForFunction(()=>window.__midnight || !document.getElementById('error').hidden);
  assert.equal(await page.locator('#why').textContent(),'');
  const {png,...stats}=await page.evaluate(async()=>{
    const {drawChart}=await import('/src/midnight/chart.js');
    const {world}=window.__midnight.runtime;
    const x=world.index.points.map(p=>p.x), z=world.index.points.map(p=>p.z);
    const width=660, canvas=document.createElement('canvas');
    canvas.width=canvas.height=width;
    const c=canvas.getContext('2d',{willReadFrequently:true});
    const cx=.5*(Math.min(...x)+Math.max(...x)), cz=.5*(Math.min(...z)+Math.max(...z));
    const scale=width/(Math.max(Math.max(...x)-Math.min(...x),Math.max(...z)-Math.min(...z))+135);
    let visits=0;
    const project=p=>{visits++;return [330+(p.x-cx)*scale,330+(p.z-cz)*scale];};
    drawChart(c,{width,world,project,full:false});
    if(visits || c.getImageData(0,0,width,width).data.some(Boolean)) throw Error('minimap changed');
    const options={width,world,project,full:true};
    const start=performance.now();
    drawChart(c,options);
    const elapsed=performance.now()-start;
    const first=c.getImageData(0,0,width,width).data;
    const initial=visits;
    c.clearRect(0,0,width,width);
    const again=performance.now();
    drawChart(c,options);
    const cached=performance.now()-again, next=c.getImageData(0,0,width,width).data;
    if(!first.every((v,i)=>v===next[i])) throw Error('print changed');
    let sea=0,high=0;
    for(let i=0;i<first.length;i+=4) {
      if(first[i+3]!==255) throw Error('transparent holes');
      if(first[i+1]-first[i]>23)sea++;
      if(first[i]-first[i+1]>30)high++;
    }
    return {png:canvas.toDataURL(),elapsed,cached,sea,high,initial,cachedVisits:visits-initial};
  });
  console.log(stats);
  assert.ok(stats.sea>8000 && stats.high>8000);
  assert.ok(stats.initial>1500 && stats.cachedVisits<=3);
  writeFileSync(out+'/print.png',Buffer.from(png.split(',')[1],'base64'));
  await page.locator('#begin').click();
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  await page.evaluate(()=>window.__midnight.hud.guide.set('moon')?.id);
  await page.keyboard.press('m');
  await page.waitForFunction(()=>window.__midnight.hud.tab==='map');
  assert.ok(await page.locator('#bigmap').evaluate(canvas=>{
    const pixel=canvas.getContext('2d').getImageData(640,609,1,1).data;
    return pixel[1]-pixel[0]>20;
  }),'full-size map includes the harbor print');
  await page.screenshot({path:out+'/route.png'});
  await page.locator('#tabs [data-tab=options]').click();
  await page.locator('#page [data-action=language]').click();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.__midnight.runtime.paused);
  await page.keyboard.press('m');
  await page.waitForFunction(()=>window.__midnight.hud.tab==='map');
  await page.screenshot({path:out+'/ko-map.png'});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:out+'/ko-portrait.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS Mokpo chart, terrain and harbor ink, map reuse, minimap isolation and bilingual review');
} finally {
  await browser?.close();
  await server.close();
}
