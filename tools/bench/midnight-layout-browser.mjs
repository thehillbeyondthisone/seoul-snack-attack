// Exercise real pause, tab, language and return controls. While paused, lay
// out concurrent prompts and long game strings. Preserve live HUD listeners
// and the world-space pointer. No fixtures are saved.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {createServer} from 'vite';
import {installPilot} from './midnight-full-book-pilot.mjs';

const out='_work/midnight-layout';
mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=process.env.SNACK_TEST_URL?null:await createServer({configFile:false,
  cacheDir:out+'/vite',optimizeDeps:{exclude:['three-mesh-bvh']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}});
const errors=[];
let browser,page;
const sizes=[[1366,768],[1024,576],[844,390],[390,844],[667,375],[360,740]];

function tabCheck(){
  const issues=[];
  const rect=el=>el.getBoundingClientRect();
  const paper=document.querySelector('#paper'),tabs=document.querySelector('#tabs'),body=document.querySelector('#page');
  const box=rect(paper);
  if(box.top<0 || box.left<0 || box.right>innerWidth || box.bottom>innerHeight)issues.push('offscreen paper');
  for(const el of [body,tabs,...paper.querySelectorAll('button')]){
    if(el.scrollWidth>el.clientWidth+1)issues.push('overflow '+(el.id||el.textContent.slice(0,14))+' +'+(el.scrollWidth-el.clientWidth));
  }
  if(rect(tabs).bottom>rect(body).top+.5 || body.clientHeight<110)issues.push('tabs obscure page');
  const active=document.activeElement;
  if(!paper.contains(active))issues.push('lost menu focus');
  else {
    const q=rect(active);
    if(q.left<box.left||q.right>box.right||q.top<box.top||q.bottom>box.bottom)issues.push('focus clipped');
  }
  body.scrollTop=body.scrollHeight;
  if(body.scrollTop+body.clientHeight+1<body.scrollHeight)issues.push('cannot reach page end');
  body.scrollTop=0;
  const map=document.querySelector('#bigmap');
  if(map){
    if(Math.abs(rect(map).width-rect(map).height)>1)issues.push('map aspect');
    if(rect(map).bottom>rect(body).bottom+1)issues.push('map cut off');
  }
  return issues;
}

function captureLayout(){
  const $=id=>document.getElementById(id);
  const touched='chapter objective details book race-line gap award combo dj line speed units equip use recall trick pop bell notice grab interact teaching';
  const markup=touched.split(' ').map(id=>[$(id),$(id).innerHTML]);
  const nodes=document.querySelectorAll('#play-hud [id],#touch-controls');
  const attrs=Array.from(nodes,el=>[el,el.hidden,el.className,el.style.cssText]);
  $('menu').hidden=true;
  $('play-hud').inert=false;
  $('touch-controls').classList.add('active');
  window.restoreLayout=()=>{
    for(const [node,value] of markup)node.innerHTML=value;
    for(const [node,hidden,name,style] of attrs){
      node.hidden=hidden;node.className=name;node.style.cssText=style;
    }
    $('play-hud').inert=true;
    $('menu').hidden=false;
    delete window.restoreLayout;
  };
}

function fixture([scene,touch]){
  const $=id=>document.getElementById(id);
  const ko=document.documentElement.lang==='ko',t=(en,korean)=>ko?korean:en;
  document.body.classList.toggle('touch-controls-active',touch);
  const race=scene==='race',foot=!race;
  $('touch-controls').classList.toggle('on-foot',foot);
  $('touch-controls').hidden=!touch;
  $('chapter').textContent=t('03 / Something’s fermenting','03 / 동네 말썽꾼');
  $('objective').textContent=t('Collect at Patchwork Pocha','밤참 분식에서 음식 받기');
  $('details').textContent=t('Spicy Tteokbokki Cup · 1,035 m','매운 떡볶이 컵 · 1,035 m');
  $('book').textContent='✦ 26/30  ·  ♫ 6/6  ·  '+(touch?t('Stamps','도장'):'View → Y');
  $('rally').hidden=!race;
  $('race-line').textContent=t('GIMBAP / 1 of 2 · 532 m','김밥 대결 / 1/2 · 532 m');
  $('gap').textContent=t('363.7 m behind','363.7 m 뒤처짐');
  $('rival').style.left='83%';$('driver').style.left='15%';$('split').style.left='50%';
  $('award').hidden=scene==='door';
  $('award').querySelector('span').textContent='도장 / 한 바퀴';
  $('award').querySelector('b').textContent=t('Both sides of the tape','테이프 양면 완주');
  $('award').querySelector('small').textContent=t('The long way home is the best way.','역시 집에 갈 땐 돌아가야 제맛이죠.');
  $('combo').hidden=false;
  $('combo').innerHTML='<b>12×</b> 무한리필';
  $('show').hidden=false;
  $('dj').textContent=t('DJ DAL / 달','DJ 달 / 목포 야간 방송');
  $('line').textContent=t('Bori, my rice cake maker wants a lift. You jump first. She’ll do the second one.',
    '보리야, 떡 찧던 달토끼가 같이 가고 싶대. 네가 뛰면 토끼가 한 번 더 뛰어 줄 거야.');
  $('speed').textContent=race?'114':t('ON','도보');
  $('units').textContent=race?'KM/H':t('FOOT','');
  $('gear').hidden=!foot;
  $('equip').hidden=$('use').hidden=false;
  $('equip').textContent=(touch?'↻':'→')+' · '+t('Umbrella','우산');
  $('use').textContent=(touch?'':'LT ')+t('Glide','활공');
  $('recall').textContent=touch?t('Recall','회수'):'LB';
  $('trick').hidden=!touch;
  $('trick').textContent=race?t('Drift','드리프트'):t('Dive','다이빙');
  $('pop').hidden=false;
  $('pop').innerHTML='<kbd>Menu</kbd> '+t('Hop again!','한 번 더!');
  $('bell').innerHTML='<kbd>LS</kbd> '+t('Supper bell','야식 종');
  $('notice').hidden=false;
  $('notice').textContent=t('Stand still to water both pots outside the pocha.',
    '밤참 분식 앞에 화분이 두 개 있어요. 각각 앞에 멈춰 서서 물을 주세요.');
  $('grab').hidden=race;
  $('grab').textContent=(touch?'':'↓ · ')+t('Throw','던지기');
  $('interact').hidden=scene!=='door';
  $('interact').textContent=(touch?'':'X · ')+t('Sing for the moon','달에게 노래 불러 주기');
  $('teaching').textContent=race?t('Finish at Bungeoppang FM · 532 m','결승점 붕어빵 라디오 · 532 m'):
    scene==='door'?'':t('Release · Moon tide · The snacks hang in the air like lanterns.',
    '손 떼기 · 달빛 밀물 · 간식이 등불처럼 공중에 둥실 떠요.');
}

function auditHud(spawn=false){
  const issues=[];
  const nodes=document.querySelectorAll('#mission,#book,#show,#minimap,#pause,#combo,#award,#rally,#notice,#interact,#grab,#teaching,#gear button,#powers-row button,#speedometer,#tapes,#gps,#touch-controls .touch-stick,#touch-controls .touch-action');
  const boxes=[];
  for(const node of nodes){
    const name=node.id||node.classList[1],q=node.getBoundingClientRect();
    if(!q.width||!q.height||getComputedStyle(node).visibility==='hidden'){
      if(!spawn && ['show','teaching'].includes(name) && node.textContent)issues.push('hidden '+name);
      continue;
    }
    if(q.left<-.5||q.top<-.5||q.right>innerWidth+.5||q.bottom>innerHeight+.5)issues.push('offscreen '+name);
    if(node.matches('button,.touch-stick')){
      const hit=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);
      if(!node.contains(hit))issues.push('blocked '+name);
    }
    for(const [other,b] of boxes){
      const x=Math.min(q.right,b.right)-Math.max(q.left,b.left);
      const y=Math.min(q.bottom,b.bottom)-Math.max(q.top,b.top);
      if(x>1 && y>1)issues.push(other+' overlaps '+name+' by '+Math.round(x)+'×'+Math.round(y));
    }
    boxes.push([name,q]);
  }
  return issues;
}

try {
  await server?.listen();
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  page=await browser.newPage({hasTouch:true,viewport:{width:844,height:390}});
  await page.addInitScript(installPilot);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const url=new URL('/midnight.html?test',process.env.SNACK_TEST_URL||server.resolvedUrls.local[0]);
  await page.goto(url.href);
  await page.locator('#title [data-tab=options]').tap({timeout:60000});
  await page.locator('[data-pref=low]').tap();
  await page.locator('header [data-action=close]').tap();
  await page.locator('#begin').tap();
  await page.waitForFunction(()=>window.__midnight?.runtime.stage==='roam');
  for(const lang of ['en','ko']){
    for(const [width,height] of sizes){
      const touch=width<=844;
      const tag=lang+'-'+width;
      const press=selector=>page.locator(selector)[touch?'tap':'click']();
      const shot=name=>page.screenshot({path:out+'/'+tag+'-'+name+'.png'});
      const record=(id,issues)=>{for(const why of issues)errors.push([tag,id,why].join(' '));};
      await page.setViewportSize({width,height});
      await page.evaluate(touch=>window.__midnight.runtime.input.touch.setPreference(touch?'on':'off'),touch);
      await page.evaluate(async()=>{await window.pilot.frame();await window.pilot.frame();});
      record('spawn',await page.evaluate(auditHud,true));
      if(lang==='en')await shot('spawn');
      await press('#pause');
      if(await page.locator('html').getAttribute('lang')!==lang){
        await press('#tabs [data-tab=options]');await press('#page [data-action=language]');
      }
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      for(const tab of ['pause','map','orders','journal','controls','options','credits']){
        await press('#tabs [data-tab='+tab+']');
        assert.equal(await page.evaluate(()=>window.__midnight.hud.tab),tab);
        record(tab,await page.evaluate(tabCheck));
        if((tab==='map'||tab==='journal')&&touch)await shot(tab);
      }
      await page.evaluate(captureLayout);
      for(const useTouch of [!touch,touch])for(const scene of ['door','bell','race']){
        await page.evaluate(fixture,[scene,useTouch]);
        await page.evaluate(async()=>{await window.pilot.frame();await window.pilot.frame();});
        record(scene+(useTouch?'-touch':'-keys'),await page.evaluate(auditHud));
        if(touch===useTouch && (touch||scene==='race'))await shot(scene);
      }
      await page.evaluate(()=>window.restoreLayout());
      await press('header [data-action=close]');
      await page.waitForFunction(()=>!window.__midnight.runtime.paused);
      if(width===390){
        await page.evaluate(()=>window.pilot.tap(8));
        assert.equal(await page.evaluate(()=>window.__midnight.hud.tab),'pause');
        record('gamepad',await page.evaluate(tabCheck));
        await shot('gamepad');
        await page.evaluate(()=>window.pilot.tap(3));
        assert.equal(await page.evaluate(()=>window.__midnight.hud.tab),'journal');
        record('gamepad journal',await page.evaluate(tabCheck));
        await page.evaluate(()=>window.pilot.tap(1));
        await page.waitForFunction(()=>!window.__midnight.runtime.paused);
      }
      console.log(tag,errors.filter(msg=>msg.startsWith(tag+' ')));
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS English + Korean, pause tabs and simultaneous HUD prompts',sizes);
}finally{await browser?.close();await server?.close();}
