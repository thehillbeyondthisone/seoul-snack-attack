// Inspect each side of the turn, the sightline from asphalt and the join
// with the spa courtyard. Parked camera fixtures, no save fixtures.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';

const out='_work/midnight-sauna-signs';
mkdirSync(out,{recursive:true});
const server=await createServer({configFile:false,cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');

async function look({road,x,z,way}){
  const {runtime:r}=window.__midnight, {physics:p,world,camera,scene}=r;
  const spot=world.index.points;
  const pt=road?spot[road]:world.findGround(x,z).point;
  const dir=way?spot[road+way].clone().sub(spot[road-way]):pt.clone().set(-1,0,0);
  p.place(pt.clone().setY(pt.y+2),Math.atan2(dir.x,dir.z));
  p.controls={throttle:0,brake:0,steer:0,handbrake:true};
  for(let i=0;i<140;i++)p.step(1/120);
  r.resumeRoaming();
  for(let i=0;i<9;i++)await new Promise(requestAnimationFrame);
  const group=scene.getObjectByName('소금찜질방 · west turn');
  const [ground,lamps]=group.children;
  const {pin,style}=lamps.geometry.attributes;
  const {hangul,motion,clock}=lamps.material.uniforms;
  let signs=0,visible=0;
  for(let i=0;i<pin.count;i++){
    const pos=pt.clone().fromBufferAttribute(pin,i);
    const on=world.findGround(pos.x,pos.z).point;
    if(Math.abs(pos.y-on.y)>.12 || world.index.nearest(pos.x,pos.z,true).distance<7)throw Error('floating or roadside obstruction');
    pos.y+=style.getX(i)*.5;
    pos.project(camera);
    if(Math.max(Math.abs(pos.x),Math.abs(pos.y),Math.abs(pos.z))<1){
      visible++;
      if(style.getY(i)<2)signs++;
    }
  }
  return {on:group.visible,count:group.children.length,triangles:ground.geometry.attributes.position.count/3,
    language:hangul.value,motion:motion.value,clock:clock.value,signs,visible,rightX:camera.matrixWorld.elements[0]};
}

let browser;
try{
  await server.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  for(const ko of [false,true]){
    const tag=ko?'ko':'en',errors=[];
    const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto(new URL('/midnight.html?test',server.resolvedUrls.local[0]).href);
    await page.locator('#title [data-tab=options]').click({timeout:60000});
    if(ko){
      for(const id of ['low','wet','reduced'])await page.locator('[data-pref='+id+']').click();
      await page.locator('#page [data-action=language]').click();
    }
    await page.keyboard.press('Escape');
    await page.locator('#begin').click();
    await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
    await page.keyboard.down('Space');
    const way=ko?-1:1;
    const shots=[{road:115-way*17,way},{road:115-way*8,way},{road:115},{x:-230,z:400},{x:-264,z:400}];
    let last=0;
    for(const [i,position] of shots.entries()){
      const r=await page.evaluate(look,position);
      await page.screenshot({path:out+'/'+tag+'-'+i+'.png'});
      console.log(tag,i,r);
      assert.ok(r.on && r.triangles>0);
      assert.equal(r.count,2);
      assert.equal(r.language,+ko);
      assert.equal(r.motion,+!ko);
      if(!ko)assert.ok(r.clock>last);
      else assert.equal(r.clock,last);
      last=r.clock;
      if(position.way)assert.ok(r.signs>0 && r.rightX*way>.5);
      if(i===2)assert.ok(r.signs===2 && r.visible>=10);
      if(i===3)assert.ok(r.visible>=6);
      assert.deepEqual(errors,[]);
    }
    await page.close();
  }
  console.log('PASS sauna approach · both directions and languages, reduced motion, dry and rainy');
}finally{await browser?.close();await server.close();}
