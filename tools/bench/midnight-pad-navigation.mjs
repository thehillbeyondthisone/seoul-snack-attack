// Upper checkpoint, six stamps, no star. From title onwards use only the
// standard Gamepad API, including every concert note, menu choice and replay.
// The companion midnight-pad-browser and midnight-foot-stamps-browser start
// empty and cover driving, the first shop, gear, towing and the lookout.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { footInput } from '../../src/midnight/foot-input.js';

// A high-refresh display may sample a D-pad edge in a frame that contains no
// fixed tick. Releasing it leaves one queued shove, separate from the RT dive.
const edges=new Set([14]);
const foot=footInput({gamepadEdge:edges},()=>false,new Set());
foot.sample(); edges.clear(); foot.sample();
assert.equal(foot.controls.pressed('shove'),true);
assert.equal(foot.controls.pressed('shove'),false);
assert.equal(foot.controls.pressed('dive'),false);

async function runPad() {
  const store='snack-attack-midnight-v1';
  localStorage.setItem(store,JSON.stringify({
    run:{started:true,checkpoint:'mokpo-upper',job:null,stamps:['supper','milk','fish','roll','chain','six']},
    preferences:{low:true,assist:false,rumble:true},
  }));
  const pad={mapping:'standard',id:'Standard controller',connected:true,index:0,
    axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false})),
    get timestamp(){return performance.now();}};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad,null,null,null]});
  const A=0,B=1,X=2,Y=3,RB=5,VIEW=8,MENU=9,LS=10,UP=12,DOWN=13;
  const frame=()=>new Promise(requestAnimationFrame);
  const report={passed:[],issues:[],menus:[],score:0};
  function check(value,message) {
    if(value)report.passed.push(message);
    else { report.issues.push(message); console.warn('PAD_ISSUE '+message); }
  }
  async function wait(fn,label,ms=15000) {
    const start=performance.now();
    while(!fn()) {
      if(performance.now()-start>ms)throw Error('Timeout waiting for '+label);
      await frame();
    }
  }
  const press=(i,on)=>{pad.buttons[i]={value:+on,pressed:on,touched:on};};
  const tap=async i=>{
    press(i,true);await frame();await frame();
    press(i,false);await frame();
  };
  const focused=selector=>document.activeElement?.matches(selector);
  const query=s=>document.querySelector(s);
  function panel() {
    const r=window.__midnight.runtime;
    return r.radio.deck.isOpen()?r.radio.deck.el:window.__midnight.hud.tab?query('#menu'):query('#title');
  }
  function targets() {
    return [...panel().querySelectorAll('button:not([disabled]),a[href],input[type=range]')]
      .filter(el=>el.getClientRects().length);
  }
  function inView(el=document.activeElement) {
    const rect=el.getBoundingClientRect();
    const parent=el.closest('#page,#tabs') || panel();
    const bounds=parent.getBoundingClientRect();
    return rect.height>0 && rect.top>=bounds.top-1 && rect.bottom<=bounds.bottom+1;
  }
  async function moveTo(selector) {
    for(let i=0;i<48 && !focused(selector);i++) {
      const all=targets(),to=all.findIndex(el=>el.matches(selector));
      if(to<0)throw Error('Cannot select '+selector);
      const from=all.indexOf(document.activeElement);
      const down=(to-from+all.length)%all.length;
      await tap(down<=all.length/2?DOWN:UP);
    }
    if(!focused(selector))throw Error('D-pad cannot reach '+selector);
    check(inView(),'Visible focus on '+selector);
  }
  async function choose(selector) {
    await moveTo(selector);await tap(A);
  }
  async function inspect(name,scroll=false) {
    const page=query('#page');
    const info={name,max:page.scrollHeight-page.clientHeight,focus:document.activeElement.textContent.trim().slice(0,36),
      visible:inView(),focusable:targets().filter(el=>page.contains(el)).length};
    report.menus.push(info);
    check(info.visible,'Initial selection visible on '+name);
    if(scroll && info.max>4) {
      pad.axes[3]=1;
      await wait(()=>page.scrollTop>=info.max-1,'reach end of '+name);
      pad.axes[3]=0;
      info.scrolled=page.scrollTop;
      check(info.scrolled>=info.max-1,'Can read lower part of '+name);
      pad.axes[3]=-1;
      await wait(()=>page.scrollTop<1,'scroll back to top of '+name);
      pad.axes[3]=0;
    }
  }
  const pauseTab=async name=>{
    await tap(VIEW);
    if(name==='map')await tap(X);
    else if(name==='journal')await tap(Y);
    else if(name!=='pause')await choose('#tabs [data-tab="'+name+'"]');
    check(window.__midnight.hud.tab===name,'View to '+name);
  };
  try {
    await wait(()=>window.__midnight && focused('#begin'),'title',60000);
    const {runtime:r,hud}=window.__midnight;
    const {night,orders,player,radio,input}=r;
    await choose('#new');
    check(hud.tab==='new' && focused('[data-action=close]'),'Keep save is the default');
    await tap(B);
    await choose('#title [data-tab=controls]');
    await inspect('Controls',true);
    check(query('#page').textContent.includes('D-pad left') && query('#paper header').textContent.includes('RS'),'Shove and scroll labels');
    await tap(B);
    await choose('#title [data-tab=options]');
    await choose('#page [data-action=language]');
    check(night.preferences.korean && document.documentElement.lang==='ko','Switch to Korean');
    await tap(A);
    check(!night.preferences.korean && document.documentElement.lang==='en','Switch back to English');
    await choose('button[data-pref=rumble]');
    check(!night.preferences.rumble,'Controller vibration off');
    await tap(A);
    await tap(B);
    await choose('#begin');
    await wait(()=>r.stage==='roam' && player.isDriving,'continued shift');
    check(night.count===6 && night.ready && !night.has('star'),'Upper checkpoint without concert result');
    check(input.mode==='gamepad' && query('#book').textContent.includes('View'),'Controller-specific HUD');
    const tape=radio.music.index;
    await tap(RB);
    check(radio.music.index!==tape,'Driving RB next tape');
    await tap(DOWN);
    check(radio.music.index===tape,'Driving D-pad down previous tape');
    const angle=night.preferences.angle;
    await tap(UP);
    check(night.preferences.angle!==angle,'D-pad up chase angle');
    await pauseTab('pause');
    await inspect('Shift',true);
    check(query('#tabs [data-tab=map]').textContent.includes('X') &&
      query('#tabs [data-tab=journal]').textContent.includes('Y'),'Pause labels');
    await tap(X);
    await inspect('Map');
    await choose('[data-pin=kimchi]');
    check(!r.paused && hud.guide.target()?.id==='kimchi','Map pins a singer');
    await pauseTab('map');
    await choose('[data-action=clear]');
    check(!r.paused && !hud.guide.pinned && hud.guide.target()?.id==='moon','Return to concert objective');
    await pauseTab('journal');
    await inspect('Stamps');
    check(query('#page').querySelectorAll('[data-stamp]').length===30,'All thirty stamp cards');
    check(focused('[data-stamp=milk]'),'Journal opens on first stamp');
    pad.axes[3]=1;
    await wait(()=>document.activeElement.getBoundingClientRect().bottom<query('#page').getBoundingClientRect().top,'scroll past focus');
    pad.axes[3]=0;
    await tap(A);
    check(hud.tab==='journal' && inView(),'A reveals a scrolled-away selection without activating it');
    await choose('[data-stamp=toss]');
    check(hud.guide.pinned?.id==='crate','Journal pin');
    await pauseTab('journal');
    await choose('[data-stamp=sampler]');
    await wait(()=>radio.deck.isOpen(),'sampler tape deck');
    await choose('.t-next');
    check(radio.music.index!==tape,'Choose tape from sampler clue');
    await tap(B);
    await pauseTab('orders');
    await inspect('Orders');
    await choose('[data-order=return]');
    check(!r.paused && night.run.job==='return' && !hud.guide.pinned,'Return ticket clears old pin');
    await tap(B);
    await wait(()=>player.mode==='onFoot','step out');
    pad.axes[1]=-1;
    await wait(()=>orders.delivery.snapshot().canInteract,'walk to Moon Hotteok');
    pad.axes[1]=0;
    await tap(X);
    check(orders.delivery.state==='delivering','X collects hotteok');
    await pauseTab('orders');
    await choose('[data-action=cancelCheck]');
    check(hud.tab==='cancel' && focused('[data-action=close]'),'Keep food is the default');
    await tap(B);
    check(orders.delivery.state==='delivering' && player.mode==='onFoot','B keeps food without entering truck');
    await pauseTab('orders');
    await choose('[data-action=cancelCheck]');
    await choose('[data-action=cancel]');
    check(!orders.delivery.active && !night.run.carried,'Return food');
    await pauseTab('map');
    await choose('[data-pin=truck]');
    check(hud.guide.target()?.id==='truck','Find my truck');
    await pauseTab('map');
    await choose('[data-action=clear]');
    await wait(()=>hud.canSing(),'standing at concert door');
    await tap(X);
    await wait(()=>r.stage==='song','start concert');
    check(query('#sing').textContent.includes('X / LS'),'Both controller inputs on the karaoke prompt');
    await tap(VIEW);
    const frozen=r.karaoke.time;
    await choose('#tabs [data-tab=options]');
    await choose('[data-pref=assist]');
    check(night.preferences.assist,'Song settings');
    await tap(A);
    check(!night.preferences.assist && r.karaoke.time===frozen,'Song clock frozen in options');
    await tap(B);
    check(!r.paused && r.stage==='song','B resumes performance');
    console.log('PAD_PROGRESS singing');
    for (const [i,n] of r.karaoke.notes.entries()) {
      await wait(()=>r.karaoke.time>=n.at-.09,'note '+i);
      await tap(i%2?X:LS);
    }
    await wait(()=>r.stage==='end','concert results',40000);
    await inspect('Results');
    report.score=r.karaoke.score;
    check(r.karaoke.hits===20 && !r.karaoke.assisted && night.has('star') && night.run.stats.score===r.karaoke.score,
      '20/20 manual notes with stick click and X, score and star saved');
    await choose('#page [data-tab=credits]');
    await inspect('End credits');
    await tap(B);
    check(hud.tab==='end','B returns to results');
    await choose('[data-action=replay]');
    check(r.stage==='song' && r.karaoke.hits===0,'Replay');
    await tap(VIEW);
    await choose('[data-action=leaveSong]');
    check(r.stage==='roam' && !r.paused && night.has('star'),'Leave replay in feast mode');
    await pauseTab('pause');
    await choose('[data-action=photo]');
    await wait(()=>r.photo.active,'postgame photo');
    await tap(B);
    check(!r.photo.active && hud.tab==='pause','Photo B returns to pause');
    await choose('[data-action=recover]');
    await wait(()=>player.isDriving && !r.paused,'recover from menu');
    await tap(MENU);
    check(r.jump.cooldown>0,'Controller Menu triggers truck pop');
    await tap(Y);
    check(!r.paused && player.isDriving && night.has('star'),'Y recovery preserves ending');
    check(JSON.parse(localStorage.getItem(store)).run.stamps.includes('star'),'Saved star after postgame');
    report.userGesture=navigator.userActivation.hasBeenActive;
  } catch(error) {
    report.issues.push(error.message);
    const {runtime:r,hud}=window.__midnight||{};
    report.state={tab:hud?.tab,stage:r?.stage,mode:r?.player.mode,
      focus:document.activeElement?.outerHTML.slice(0,150),position:r?.player.position.toArray()};
  }
  console.log('PAD_NAV '+JSON.stringify(report));
}

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='_work/midnight-pad-navigation';
mkdirSync(out,{recursive:true});
const server=process.env.SNACK_TEST_URL ? null : await createServer({
  configFile:false, cacheDir:out+'/vite', optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
});
let browser;
try {
  await server?.listen();
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL || server.resolvedUrls.local[0]);
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1024,height:576}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(m.type()==='error') errors.push(m.text());
    if(/^PAD_(ISSUE|PROGRESS)/.test(m.text()))console.log(m.text());
  });
  const response=page.waitForEvent('console',{predicate:m=>m.text().startsWith('PAD_NAV '),timeout:280000});
  await page.addInitScript(runPad);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const report=JSON.parse((await response).text().slice(8));
  console.table(report.menus);
  console.log(report.passed.length,'checks passed, score',report.score,'user activation',report.userGesture);
  if(report.state)console.log(report.state);
  await page.screenshot({path:out+'/finish.png'});
  assert.deepEqual([...errors,...report.issues],[]);
} finally {
  await browser?.close();
  await server?.close();
}
