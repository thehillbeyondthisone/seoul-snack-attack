// Click every journal clue and map pin, then earn the sampler and bail-out
// stamps through normal play. Runs in a clean profile, including on the EXE.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {STAMPS,ORDERS} from '../../src/midnight/night.js';
import {setKorean} from '../../src/midnight/language.js';
import {recipe,RECIPES} from '../../src/midnight/recipes.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-fulfillment';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL?null:await createServer({
  configFile:false,cacheDir:out+'/journal-vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
let page,browser;
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({viewport:{width:1000,height:660}});
  const wait=(fn,arg=null)=>page.waitForFunction(fn,arg,{timeout:23000});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url());});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const key=code=>page.keyboard.press(code);
  const tab=id=>page.locator('#play-hud [data-tab='+id+']').click();
  const click=(name,id)=>page.locator('#page [data-'+name+'='+id+']').click();
  const shot=id=>page.screenshot({path:out+'/'+id+'.png'});
  const close=async()=>{
    await key('Escape');
    await wait(()=>!window.__midnight.runtime.paused);
  };
  const pinned=async id=>{
    await wait(id=>{
      const {runtime:r,hud:{guide}}=window.__midnight;
      return !r.paused && (guide.pinned?.id===id ||
        !guide.pinned && guide.sites.some(s=>s.id===id && s.point.distanceTo(r.player.activePosition)<4));
    },id);
    assert(await page.evaluate(()=>{
      const {guide}=window.__midnight.hud;
      return !guide.pinned || (guide.target()===guide.pinned && Number.isFinite(guide.remaining));
    }),id+' should have a valid route');
  };
  const ko=process.argv.includes('--ko');
  setKorean(ko);
  await page.goto(url.href);
  await page.locator('#title [data-tab=options]').click({timeout:60000});
  await click('pref','low');
  if(ko)await click('action','language');
  await close();
  await page.locator('#title [data-action=begin]').click();
  await wait(()=>window.__midnight.runtime.stage==='roam');

  for(const s of STAMPS){
    await tab('journal');
    const previous=await page.evaluate(()=>window.__midnight.hud.guide.pinned?.id);
    const tag=page.locator('#page [data-stamp='+s.id+']');
    assert((await tag.textContent()).includes(s.name),s.id+' title');
    const clue=await tag.locator('span').last().textContent();
    assert(clue?.length && (s.id==='lost'||clue===s.hint),s.id+' clue');
    if(s===STAMPS[0]){
      assert.equal(await page.locator('#page [data-stamp]').count(),STAMPS.length);
      await shot('journal-'+(ko?'ko':'en'));
    }
    await tag.click();
    if(s.target==='order'){
      await wait(()=>window.__midnight.hud.tab==='orders');
      const ticket=page.locator('#page [data-order='+s.id+']');
      assert((await ticket.textContent()).includes(ORDERS[s.id][0]));
      assert.equal(await ticket.isDisabled(),s.id==='return');
      await close();
    }else if(s.id==='sampler'){
      await wait(()=>window.__midnight.runtime.radio.deck.isOpen());
      await close();
    }else{
      if(s.target)await pinned(s.target);
      else {
        await wait(()=>!window.__midnight.runtime.paused);
        assert.equal(await page.evaluate(()=>window.__midnight.hud.guide.pinned?.id),previous,s.id+' preserves a chosen destination');
      }
      assert.equal(await page.locator('#notice').textContent(),clue,s.id+' clue in HUD');
    }
  }
  console.log('PASS',STAMPS.length,'journal buttons and clues',ko?'ko':'en');
  const sites=await page.evaluate(()=>window.__midnight.hud.guide.sites.map(s=>s.id));
  for(const id of sites){
    await tab('map');
    await click('pin',id);
    await pinned(id);
  }
  await tab('map');
  await click('action','clear');
  assert.equal(await page.evaluate(()=>window.__midnight.hud.guide.target().id),'pocha');
  console.log('PASS',sites.length,'map destinations and follow objective');

  // The first block includes enough dishes to sample all four styles.
  // Restart at the pocha for each throw as a player can with Continue.
  const tracks=await page.evaluate(()=>window.__midnight.runtime.radio.music.tracks.map(t=>t.file));
  for(const style of Object.keys(RECIPES)){
    await tab('journal');
    await click('stamp','sampler');
    const i=tracks.findIndex(file=>recipe(file)===style);
    assert(i>=0);
    if(await page.evaluate(()=>window.__midnight.runtime.radio.style)!==style)
      await page.locator('.tape-card').nth(i).click();
    await wait(style=>window.__midnight.runtime.radio.style===style,style);
    await close();
    await page.keyboard.down('KeyQ');
    await wait(()=>window.__midnight.runtime.market.snapshot().charge>.7);
    await page.keyboard.up('KeyQ');
    await wait(style=>window.__midnight.runtime.night.run.recipes.includes(style),style);
    await page.reload();
    await page.locator('#title [data-action=begin]').click({timeout:60000});
    await wait(()=>window.__midnight.runtime.stage==='roam');
  }
  await wait(()=>window.__midnight.runtime.night.has('sampler'));
  console.log('PASS DJ sampler, all four styles and save restore');
  await page.keyboard.down('KeyW');
  await wait(()=>window.__midnight.runtime.physics.speedKmh>26);
  await page.keyboard.up('KeyW');
  await key('KeyF');
  await wait(()=>{
    const {player:p}=window.__midnight.runtime;
    return p.isStunting && p.grounded && Math.hypot(p.velocity.x,p.velocity.z)<2;
  });
  await key('Space');
  await wait(()=>window.__midnight.runtime.night.has('bail'));
  await tab('map');
  await click('pin','truck');
  await wait(()=>window.__midnight.hud.guide.target()?.id==='truck');
  await tab('journal');
  for(const id of ['bail','fling','sampler','strike']){
    const tag=page.locator('#page [data-stamp='+id+'].earned');
    assert(await tag.count(),id+' not earned');
    assert((await tag.textContent()).includes(STAMPS.find(s=>s.id===id).reward),id+' reward');
  }
  await shot('journal-earned-'+(ko?'ko':'en'));
  console.log('PASS truck impact, stunt recovery, truck pin and earned clues');
  assert.deepEqual(errors,[]);
}catch(e){
  console.error(await page?.evaluate(()=>{
    const {runtime:r,hud}=window.__midnight || {};
    return r && {run:r.night.run,tab:hud.tab,pin:hud.guide.pinned?.id,dest:hud.guide.target()?.id,
      mode:r.player.mode,foot:r.player.position,truck:r.physics.position,style:r.radio.style,
      text:document.getElementById('notice').textContent};
  }).catch(()=>null));
  await page?.screenshot({path:out+'/journal-failure.png'}).catch(()=>{});
  throw e;
}finally{
  await browser?.close();await server?.close();
}
