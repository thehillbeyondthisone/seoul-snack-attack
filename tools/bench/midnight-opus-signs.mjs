// Inspect all six shelters, both destination languages and the bell from
// the same paused game. Projection and poses use the live route and terrain.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='_work/midnight-opus-signs';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,cacheDir:out+'/vite',
  optimizeDeps:{exclude:['three-mesh-bvh']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}});
let browser;
try{
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1120,height:630}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(new URL('midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]).href,
    {waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__midnight,null,{timeout:75000});
  await page.click('#begin');
  await page.waitForFunction(()=>window.__midnight.runtime.stage==='roam');
  const checks=await page.evaluate(async()=>{
    const {hud,runtime:r}=window.__midnight;
    hud.open('pause');
    const {world,scene,player,camera,renderer}=r;
    const route=r.bus.route;
    const {setKorean}=await import('/src/midnight/language.js');
    const {Raycaster,Vector3}=await import('/node_modules/three/build/three.module.js');
    const bvh=world.bvh;
    const {busArt:art,busSigns:signs,bus}=r;
    signs.mount(art.coach);
    await signs.ready;
    const [flags,paint]=signs.group.children;
    const led=art.coach.getObjectByName('08 · destination blinds and stop bell');
    const maps=[flags.material.uniforms.sheet.value,paint.material.uniforms.sheet.value,led.material.map];
    const pins=flags.geometry.attributes.pin;
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
    let gap=0,samples=0;
    for(const [i,stop] of route.stops.entries()){
      const x=pins.getX(i),z=pins.getZ(i);
      if(Math.abs(world.findGround(x,z).point.y-pins.getY(i))>.05)throw Error('floating marker');
      for(let j=0;j<17;j++){
        const x=stop.drop.x+Math.cos(j)*Math.min(j,1),z=stop.drop.z+Math.sin(j)*Math.min(j,1);
        const floor=world.findGround(x,z).point;
        ray.ray.origin.set(x,floor.y+1,z);
        const hit=ray.intersectObject(paint)[0];
        if(!hit || Math.max(Math.abs(hit.uv.x-.5),Math.abs(hit.uv.y-.5))>.495)throw Error('missing paint '+stop.id);
        gap=Math.max(gap,Math.abs(hit.point.y-floor.y));samples++;
      }
    }
    signs.update(0,bus,false);
    const v=maps.map(m=>m.version);
    for(let i=0;i<100;i++)signs.update(.05,bus,false);
    if(maps.some((m,i)=>m.version!==v[i]))throw Error('idle texture upload');
    if(world.bvh!==bvh)throw Error('changed physics');
    player._setMode('onFoot');
    const crop=new OffscreenCanvas(352,352).getContext('2d',{willReadFrequently:true});
    function subject() {
      const img=renderer.domElement;
      crop.drawImage(img,(352-img.width)*.5,(352-img.height)*.5);
      return crop.getImageData(0,0,352,352).data;
    }
    window.inspectBus=({index,view,korean,request})=>{
      setKorean(korean);
      const stop=route.stops[index],drop=stop.drop;
      const right=drop.clone().sub(stop.point).setY(0).normalize(),{forward}=route.sample(stop.s);
      bus.reset();
      player.heading=Math.atan2(forward.x,forward.z);
      player.position.copy(drop);
      player.group.position.copy(drop);player.group.rotation.y=player.heading;
      player.grounded=true;player.state='idle';player.velocity.set(0,0,0);
      player.updateVisual(1/60);r.footfall(1/60);
      const poster=['stop','reverse','approach'].includes(view);
      if(!poster) {
        if(!bus.board(stop))throw Error('unable to board at '+stop.id);
        for(let i=0;i<255;i++)bus.fixed(1/120);
        if(request && !bus.request())throw Error('missed stop request');
      }
      player.group.visible=poster;
      const shot=(p,h,s,x)=>p.clone().addScaledVector(forward,s).addScaledVector(right,x).add(new Vector3(0,h,0));
      let focus;
      camera.fov=50;
      if(view==='stop'){
        camera.position.copy(shot(drop,2.6,-6.8,-1.9));
        focus=shot(drop,2,.72,.66);
      }else if(view==='reverse'){
        // From here the vertical sign sits between the eyes and Bori.
        // It must not leave even a translucent veil over the rider.
        camera.position.copy(shot(drop,3.6,7,2.14));
        focus=shot(drop,1.14,0,0);
      }else if(view==='approach'){
        camera.position.copy(shot(stop.point,4.75,-16,-2.5));
        focus=shot(stop.point,1.06,7,-.45);camera.fov=58;
      }else{
        const [h,s,x]=view==='front'?[2.1,7.9,1]:view==='side'?[2.5,2.7,8.4]:[2.99,-8.1,.25];
        camera.position.copy(shot(stop.point,h,s,x));
        focus=shot(stop.point,1.92,0,0);
      }
      camera.lookAt(focus);camera.updateProjectionMatrix();camera.updateMatrixWorld();
      r.street.update(0,{beat:0,energy:0},false);
      r.festival.update(0);r.market.update(0);r.band.update(.04,{beat:0,reduced:true});
      art.update(0,0);signs.update(.04,bus,true);
      if(poster)art.coach.visible=art.pool.mesh.visible=false;
      const results=[];
      for(const show of [false,true]){
        signs.group.visible=led.visible=show;
        renderer.render(scene,camera);results.push(renderer.info.render.calls);
      }
      const image=renderer.domElement.toDataURL('image/png');
      const a=subject();
      flags.visible=false;renderer.render(scene,camera);
      const b=subject();
      let change=0;
      for(let i=0;i<a.length;i+=4)if(Math.abs(a[i+1]-b[i+1])>3)change++;
      flags.visible=true;
      return {calls:results[1]-results[0],image,change,
        led:maps[2].image.toDataURL(),sheet:view==='front'?maps[0].image.toDataURL():null};
    };
    return {gap,samples,posts:flags.geometry.instanceCount,paint:paint.geometry.attributes.position.count/3};
  });
  console.log(checks);
  assert.equal(checks.posts,6);assert.ok(checks.gap<.002 && checks.samples===102);
  function save(file,image){writeFileSync(out+'/'+file+'.png',Buffer.from(image.split(',')[1],'base64'));}
  for(const view of ['stop','reverse','approach','front','side','rear']){
    for(const index of view==='stop'?[0,1,2,3,4,5]:view==='reverse'?[5]:[0,3]){
      const korean=index%2===1,request=view==='rear'||(korean && view==='side');
      const result=await page.evaluate(args=>inspectBus(args),{view,index,korean,request});
      save(view+index,result.image);save(view+index+'-led',result.led);
      if(result.sheet)save('posters'+index,result.sheet);
      assert.deepEqual(errors,[]);
      assert.equal(result.calls,['stop','reverse','approach'].includes(view)?2:3);
      console.log(view,index,result.calls,'centre pixels',result.change);
      if(['side','reverse'].includes(view))assert.equal(result.change,0,'stop hides the rider');
      if(view==='stop')assert.ok(result.change>1000,'unobstructed stop was hidden');
    }
  }
} finally {
  await browser?.close();
  await server?.close();
}
