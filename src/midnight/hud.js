import {ORDERS,SINGERS,STAMPS,byId} from './night.js';
import {sticker} from './characters.js';
import {createGuide} from './guide.js';
import {menuPage,chapter,pages,objective} from './pages.js';
import {t,isKorean,setKorean,sharedText} from './language.js';
import {createChoir,syllables} from './choir.js';
import {bindBackup} from './backup.js';
import {bindMap} from './map-controls.js';
import {sideName,splitText} from './ghost.js';
import {VALLEY_INTERACTION_REACH} from '../game/valley-delivery.js';

const $=id=>document.getElementById(id);
function text(id,value) {
  const el=$(id);
  if (el.textContent!==value) el.textContent=value;
}
function key(id,value) {
  const el=$(id);
  if (el.dataset.copy!==value) { el.dataset.copy=value; el.innerHTML=value; }
}
const chip = (bind,name) => `<kbd>${bind}</kbd> ${name}`;
const focus = el=>el?.focus({preventScroll:true});
const touchButton = (button,down,up)=>{
  button.addEventListener('pointerdown',e=>{
    e.preventDefault(); button.setPointerCapture(e.pointerId); down();
  });
  for(const type of ['lostpointercapture','pointercancel','pointerup']) button.addEventListener(type,up);
  button.addEventListener('click',e=>{if(e.detail===0){down();up();}});
};
export function createHUD(r) {
  const {night,input,street,orders,player,physics,radio,queued,held}=r;
  const guide=createGuide(r);
  const choir=createChoir(night);
  $('rival').innerHTML=sticker('roll',true);
  let tab='',seconds=0,awardTime=0,dialogueTime=0,noticeTime=0,comboTime=0,hint='',previousHit=-1;
  const awards=[],lines=[];
  const pad=()=>input.mode==='gamepad';
  let clean=false;
  function cleanView(on) {
    clean=on && !input.touch.enabled;
    $('play-hud').hidden=clean;
    $('play-hud').inert=clean;
  }
  const binding=(key,padKey)=>pad()?padKey:key;
  const nearMoon=()=>player.activePosition.distanceTo(guide.moon.point);
  const menuHeader=$('paper').querySelector('header span');
  let controllerHeader,scrollTime=0;
  function menuBindings() {
    controllerHeader=pad();
    menuHeader.textContent=controllerHeader
      ? t('D-pad · Move   /   A · Select   /   B · Back   /   RS · Scroll','십자키 이동   /   A 선택   /   B 뒤로   /   오른쪽 스틱 스크롤')
      : t('야식 대소동   /   MIDNIGHT DELIVERY','야식 대소동   /   심야 배달');
  }
  function visibleInPage(el) {
    if(!$('page').contains(el))return true;
    const page=$('page').getBoundingClientRect(),item=el.getBoundingClientRect();
    const visible=Math.min(item.bottom,page.bottom)-Math.max(item.top,page.top);
    return visible>=Math.min(item.height,page.height)-1;
  }
  function canSing() {
    return night.ready && !orders.delivery.active && nearMoon()<=6 && player.mode==='onFoot' && !player.isStunting;
  }
  function labels() {
    document.documentElement.lang=t('en','ko');
    document.title=t('Seoul Snack Attack — Midnight Delivery','서울 스낵 어택 — 심야 배달');
    const toggle=$('title-choices').querySelector('[data-action=language]');
    toggle.lang=t('ko','en');toggle.textContent=t('한국어','English');
    for(const b of $('title-choices').querySelectorAll('[data-tab]'))b.textContent=pages[b.dataset.tab];
    text('new',t('New game','새 게임'));
    text('begin',night.run.started?t('Continue','이어 하기'):t('Start your shift','배달 시작'));
    text('saved',!night.canSave?t('Session only · storage unavailable','저장 불가 · 이번에만 플레이할 수 있어요'):night.run.started?
      `${chapter(night)}  ·  ${night.count}/${STAMPS.length} ${t('stamps','도장')}`:'');
    text('sound-unlock',t('Click or press a key to enable sound','소리를 켜려면 클릭하거나 키를 누르세요'));
    menuBindings();
    for(const [id,en,ko] of [['minimap','Map','지도'],['book','Stamp book','도장 수첩'],['pause','Pause','일시 정지'],
      ['tapes','Tape deck','카세트'],['app','Seoul Snack Attack · Midnight Delivery','서울 스낵 어택 · 심야 배달'],
      ['title-menu','Title','시작 메뉴'],['play-hud','Courier','배달'],['menu','Pause menu','일시 정지 메뉴']])$(id).setAttribute('aria-label',t(en,ko));
    $('paper').querySelector('header button').setAttribute('aria-label',t('Close menu','메뉴 닫기'));
  }
  function title() {
    $('load').hidden=true; $('title-menu').hidden=false;
    $('new').hidden=!night.run.started;
    labels();
    focus($('begin'));
  }
  function play() {
    tab=''; $('menu').hidden=$('title').hidden=$('finale').hidden=true;
    $('finale').inert=false;
    cleanView(false);
    $('app').focus();document.activeElement?.blur();
  }
  function open(name) {
    if(radio.deck.isOpen())return;
    if(tab==='signs'){
      $('menu').classList.remove('signs');
      $('play-hud').hidden=false;
      r.signs.close();
    }
    if(clean)cleanView(false);
    r.suspend(); radio.sound('page');
    tab=name; $('menu').hidden=false;
    if(tab==='signs'){
      $('menu').classList.add('signs');
      $('play-hud').hidden=true;
      r.signs.open($('page'),()=>open('pause'));
      return;
    }
    menuBindings();
    scrollTime=performance.now();
    $('play-hud').inert=$('title').inert=$('finale').inert=true;
    const available=r.stage==='title'?['controls','options','credits']:
      r.stage==='song'?['pause','options']:r.stage==='end'?[]:Object.keys(pages);
    $('tabs').innerHTML=['cancel','new'].includes(tab)?'':available.map(id=>
      `<button data-tab="${id}" aria-pressed="${tab===id}">${pad() && tab==='pause'?({journal:'Y · ',map:'X · '}[id]||''):''}${pages[id]}</button>`).join('');
    $('page').innerHTML=menuPage(tab,r,guide);
    if(tab==='options' && r.stage==='title') bindBackup(night,$('page'));
    $('page').scrollTop=0;
    if($('bigmap'))bindMap($('bigmap'),guide.draw);
    // Choose a visible starting point. The journal's primary action is a
    // shortcut to the tapes, several screens below the first stamp.
    const first=$('page').querySelector(tab==='journal'?'[data-stamp]':'.primary');
    const fallback=$('tabs').querySelector('[aria-pressed=true]') || $('menu').querySelector('button');
    focus(first && visibleInPage(first)?first:fallback);
  }
  function close() {
    if(tab==='signs')return open('pause');
    if(r.stage==='end' && tab!=='end')return open('end');
    if(r.stage==='end')return act('encore');
    tab='';r.suspend();$('menu').hidden=true;
    $('play-hud').inert=$('title').inert=$('finale').inert=false;
    if(r.stage==='title')focus($('begin'));else document.activeElement?.blur();
  }
  function notice(message) {
    text('notice',sharedText(message)); noticeTime=3.5;
  }
  function clearBroadcast() {
    lines.length=awards.length=0;
    dialogueTime=noticeTime=awardTime=comboTime=0;
    for(const id of ['show','notice','award','combo'])$(id).hidden=true;
  }
  function say(id,line) {
    if (lines.length<4) lines.push({id,line});
  }
  function award(s,newChapter) {
    const singer=SINGERS.some(a=>s.id===a.id);
    const paint=t('New paint · Shift → Sign shop','새 도색 · 근무 → 간판집');
    const pop=t('Pop jump unlocked','뻥튀기 점프 해제')+(input.touch.enabled?'':' · K / Menu');
    awards.push({s,subtitle:night.count===2?pop:singer||s.id==='star'?paint:newChapter?chapter(night):s.reward});
    if (!guide.trackingCase && guide.pinned?.id===s.target) guide.set(null);
    if (singer) {
      say(s.id,s.reward);
      if(night.count===2)notice(paint);
    }
    if (night.complete) {
      awards.push({s:{name:t('Moon rabbit','달토끼'),ko:'달토끼'},subtitle:t('Pop again in midair for a second jump!','뻥튀기 점프 중 한 번 더 눌러 보세요!')});
      lines.push({id:'moon',line:t('Bori, my rice cake maker wants a lift. You jump first. She’ll do the second one.','보리야, 떡 찧던 달토끼가 같이 가고 싶대. 네가 뛰면 토끼가 한 번 더 뛰어 줄 거야.')});
      [0,2,1,0,4,7].forEach((note,i)=>radio.chime(note,i*.16,.72));
    }
    if (newChapter && night.ready && !night.has('star')) {
      guide.set(null); say('moon',t('The choir is here! Come to the door at Moon Hotteok. It’s showtime.','합창단이 모였어! 달밤 호떡 앞으로 와. 이제 무대에 오를 시간이야.'));
    }
  }
  function combo(n,ko) {
    if (!n)return;
    comboTime=2.3;
    key('combo',`<b>${n}×</b> ${ko}`);
  }
  function act(action) {
    switch (action) {
      case 'language': {
        night.preferences.korean=!isKorean();setKorean(night.preferences.korean);
        night.save();labels();radio.sync();
        // Don't render a previous-language toast over the translated menu.
        clearBroadcast();hint='';
        if(tab){open(tab);focus($('page').querySelector('[data-action=language]'));}
        if(r.stage==='song'){previousHit=-1;singLabel();perform(r.karaoke);}
        break;
      }
      case 'begin':case 'replace':
        close();r.start(action==='replace');break;
      case 'new': open('new');break;
      case 'signs':open('signs');break;
      case 'close':close();break;
      case 'home':night.save();if(!night.stale)location.reload();break;
      case 'clear':guide.set(null);hint='';close();break;
      case 'clean':close();cleanView(true);break;
      case 'deck':close();radio.deck.open();break;
      case 'photo':
        if(tab!=='pause')open('pause');
        r.photo.open();break;
      case 'recover':r.recover();close();break;
      case 'sideA':case 'sideB':
        street.ghost.arm(action==='sideA'?1:-1);
        close();break;
      case 'stopGhost':street.ghost.stop();close();break;
      case 'cancelCheck':open('cancel');break;
      case 'cancel':orders.cancel();guide.set(null);close();break;
      case 'relax':
        if (orders.delivery.continueRelaxed()) {
          night.run.job='supper';night.save();notice(t('No deadline · same order','주문 유지 · 시간제한 없음'));
        }
        close();break;
      case 'encore':tab='';r.encore();break;
      case 'replay':tab='';r.beginSong();break;
      case 'leaveSong':tab='';r.resumeRoaming();break;
      case 'gear':queued.add('gearCycle');break;
      default:queued.add(action);
    }
  }
  const buttons='button:not([disabled]),a[href],input[type=range]';
  function navigate(dir) {
    const container=radio.deck.isOpen()?radio.deck.el:tab?$('menu'):$('title');
    const items=[...container.querySelectorAll(buttons)].filter(el=>el.getClientRects().length);
    if (!items.length)return;
    const i=items.indexOf(document.activeElement);
    const el=items[(i+dir+items.length)%items.length];
    el.focus();el.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if (!button || button.disabled || radio.deck.isOpen())return;
    const {action,tab:name,pin,order,stamp,pref}=button.dataset;
    if (action)act(action);
    if (name)open(name);
    if (order && orders.choose(order)) {
      guide.set(null); close(); notice(ORDERS[order][0]+t(' · collect at the door',' · 가게 앞에서 받으세요'));
    }
    if (pin) {
      const dest=guide.set(pin); hint='';
      close(); notice(t('Pinned','목적지')+' · '+dest.name);
    }
    if (stamp) {
      const entry=byId[stamp];
      if(entry.target==='order')return open('orders');
      if(stamp==='sampler')return act('deck');
        const clue=stamp==='lost'?r.lost.snapshot().clue:entry.hint;
        // A location-free trick can be tried along the chosen route.
        if(entry.target){guide.set(entry.id);hint=clue;}
        close();notice(clue);
        noticeTime=Math.max(4.5,clue.length*(isKorean()?.105:.065));
    }
    if(pref) {
      night.preferences[pref]=!night.preferences[pref];
      const value=night.preferences[pref];
      button.setAttribute('aria-pressed',String(value));button.querySelector('b').textContent=value?t('ON','켜짐'):t('OFF','꺼짐');
      if(r.stage==='song')singLabel();
      r.preferences();night.save();
    }
    if(!tab && r.stage!=='title' && !radio.deck.isOpen())button.blur();
  });
  $('page').addEventListener('input',e=>{
    const el=e.target;
    if(!el.dataset.pref)return;
    night.preferences[el.dataset.pref]=el.valueAsNumber/100;
    el.nextElementSibling.textContent=el.value+'%';
    if(el.dataset.pref!=='sensitivity')radio.sync();
    night.save();
  });
  for(const el of document.querySelectorAll('[data-hold]')) {
    const id=el.dataset.hold;
    touchButton(el,()=>{held.add(id);queued.add(id);},()=>held.delete(id));
  }
  function controls() {
    const esc=input.pressed('Escape') || input.pressed('settings');
    const deckKey=input.pressed('cassette');
    if(clean && (input.touch.enabled || deckKey))cleanView(false);
    if(radio.deck.isOpen()) {
      if(deckKey || esc || input.gamepadEdge.has(1)) {radio.deck.close();return;}
    } else if(esc || (tab && input.gamepadEdge.has(1))) {
      if (tab)close();
      else if(r.stage==='roam'||r.stage==='song')open('pause');
      return;
    } else if(tab==='signs'){
      r.signs.controls();return;
    } else if(r.stage==='roam' && tab==='pause' && (input.gamepadEdge.has(2) || input.gamepadEdge.has(3))) {
      open(input.gamepadEdge.has(2)?'map':'journal');return;
    } else if(r.stage==='roam' && (!tab || tab==='pause') && input.pressed('KeyO')) {
      act('photo');return;
    } else if(r.stage==='roam' && !tab && !input.touch.enabled && input.pressed('KeyU')) {
      cleanView(!clean);
      return;
    } else if(r.stage==='roam' && deckKey) {
      if(tab)close();
      radio.deck.open();return;
    } else if(r.stage==='roam' && (input.pressed('map')||input.pressed('KeyB'))) {
      if(tab)close();else open(input.edge.has('KeyB')?'journal':'map');
      return;
    }
    if(tab || r.stage==='title' || radio.deck.isOpen()) {
      if(tab) {
        if(controllerHeader!==pad())menuBindings();
        const now=performance.now(),dt=Math.min(.075,(now-scrollTime)/1000);
        scrollTime=now;
        // Text-only sections, including the lower half of Controls and the
        // list of personal bests, have no buttons to scroll to with the D-pad.
        const stick=input.gamepad?.axes[3] || 0;
        if(Math.abs(stick)>.2) $('page').scrollTop+=Math.sign(stick)*(Math.abs(stick)-.2)*dt*820;
      }
      const el=document.activeElement,range=el?.type==='range';
      const edge=(code,pad)=>input.edge.has(code)||input.gamepadEdge.has(pad);
      const move=edge('ArrowRight',15)?1:edge('ArrowLeft',14)?-1:0;
      if (range && move) {
        el.value=Number(el.value)+move*5;el.dispatchEvent(new Event('input',{bubbles:true}));
      } else if(move)navigate(move);
      else if(edge('ArrowDown',13))navigate(1);
      else if(edge('ArrowUp',12))navigate(-1);
      if (input.gamepadEdge.has(0)||input.gamepadEdge.has(9)||input.edge.has('Space')) {
        if (el?.matches(buttons)) {
          // A manual scroll can leave focus behind. Reveal that item first
          // instead of activating an unseen action on the first press.
          if(tab && pad() && !visibleInPage(el))el.scrollIntoView({block:'nearest'});
          else el.click();
        }
        else if (r.stage==='title')$('begin').click();
      }
    }
  }
  function caseChanged() {
    if (guide.trackingCase || (night.run.lost===1 && !guide.pinned)) {
      guide.set(night.has('lost')?null:'lost');
      hint=r.lost.snapshot().clue;
    }
  }
  function update(dt,{a,g,m,selection,lane}) {
    const audioLocked=radio.music.wantPlaying && !radio.music.muted &&
      !navigator.userActivation?.hasBeenActive && radio.music.ctx?.state==='suspended';
    $('sound-unlock').hidden=!audioLocked;
    $('minimap').querySelector('b').hidden=pad() || input.touch.enabled;
    seconds+=dt; awardTime-=dt; dialogueTime-=dt; noticeTime-=dt; comboTime-=dt;
    if(awardTime<=0 && awards.length) {
      const {s,subtitle}=awards.shift();awardTime=awards.length>1?2.15:2.8;
      $('award').querySelector('span').textContent=`도장  /  ${s.ko}`;
      $('award').querySelector('b').textContent=s.name;
      $('award').querySelector('small').textContent=subtitle;
      $('award').hidden=false;
      if(!night.preferences.reduced && $('rally').hidden)$('award').animate([{transform:'scale(1.4) rotate(7deg)',opacity:0},{transform:'scale(.92) rotate(-5deg)',offset:.65},{transform:'rotate(-3deg)'}],{duration:260});
    }
    if(dialogueTime<=0 && lines.length) {
      const {id,line}=lines.shift();
      dialogueTime=Math.min(6.2,Math.max(3.25,1.55+line.length*(isKorean()?.085:.045)));
      key('face',sticker(id,true));text('dj',id==='moon'?t('DJ DAL  /  달','DJ 달  /  목포 야간 방송'):byId[id].name);text('line',line);
      radio.sound('dj');
    }
    $('show').hidden=dialogueTime<=0;$('award').hidden=awardTime<=0;
    $('combo').hidden=comboTime<=0;
    $('notice').hidden=noticeTime<=0;
    guide.update(dt,clean);
    const job=orders.delivery;
    const driving=player.isDriving,active=player.mode==='onFoot';
    const f=binding('F','B'),q=binding('Q','LS'),k=binding('K','Menu');
    const touch=input.touch.enabled && !pad();
    const {bus}=r;
    if(input.touch.root?.hasAttribute('data-passenger')!==bus.active)
      input.touch.root?.toggleAttribute('data-passenger',bus.active);
    text('chapter',chapter(night));
    text('book',`✦ ${night.count}/${STAMPS.length}   ·   ♫ ${night.singers}/6   ·   ${touch?t('Stamps','도장'):binding('B','View → Y')}`);
    if(bus.active){
      const moving=bus.phase==='ride', stop=moving?bus.next:bus.trip.stop;
      text('objective',moving?t('Next · ','다음 · ')+byId[stop.id].name:t('Last Octobus','낙지 막차'));
      text('details',moving?(bus.requested?t('Stop requested','하차 예약'):t('Route 08','08번 순환'))+' · '+Math.ceil(bus.remaining)+' m':
        bus.phase==='land'?t('Arriving · ','도착 · ')+byId[stop.id].name:t('Boarding · ','승차 · ')+byId[stop.id].name);
      text('speed',String(Math.round(bus.speed*3.6)));text('units','KM/H');
      $('trick').hidden=$('gear').hidden=$('pop').hidden=$('grab').hidden=$('interact').hidden=$('rally').hidden=true;
      $('powers').hidden=$('disembark').hidden=!moving;
      $('bell').hidden=!!bus.requested;
      $('bell').style.setProperty('--charge','0%');
      key('bell',chip(q,t('Request stop','하차 벨')));
      key('disembark',chip(binding('E','X'),t('Jump off','뛰어내리기')));
      text('teaching','');
      if(input.touch.root?.dataset.cue)input.touch.root.dataset.cue='';
      return;
    }
    const sing=canSing();
    const d=job.active?player.activePosition.distanceTo(job.target):Infinity;
    const tape=street.ghost, ghost=tape.race;
    const race=r.rally?.current, challenge=!tape.active && r.rally?.available(), flight=r.steam.active;
    $('rally').hidden=!race && !flight && !ghost;
    $('rally').classList.toggle('air',!!flight);
    $('rally').classList.toggle('ghost',!!ghost);
    if(ghost) {
      const {elapsed,dir,delta,cue,passed}=ghost;
      text('race-line',sideName(dir)+'  ·  '+passed+'/6   ·   '+elapsed.toFixed(1)+t(' s','초'));
      text('gap',elapsed>cue.length?t('Ghost finished','고스트 완주'):delta==null?
        t('Ghost · ','고스트 · ')+cue.length.toFixed(2)+t(' s','초'):t('Split · ','구간 · ')+splitText(delta));
      $('split').style.left=cue.marks[passed+1]*100/cue.length+'%';
      $('driver').style.left=ghost.progress*100+'%';
      $('rival').style.left=ghost.ghost*100+'%';
    }
    if(flight) {
      text('race-line',t('STEAMER EXPRESS','수증기 특급')+'  ·  '+flight.hits+'/5');
      const next=flight.gates.find(g=>g.result===null);
      const offset=next?next.offset-flight.lateral:0;
      const cue=offset>3?'▶':offset< -3?'◀':'◆';
      text('gap',next?cue+'  '+Math.ceil(next.metres-flight.progress)+' m':t('Landing…','착륙 중…'));
      $('driver').style.left=50+Math.max(-50,Math.min(50,flight.lateral*3))+'%';
      $('split').style.left=50+(next?.offset||0)*3+'%';
    }
    if(race) {
      const lead=race.distance-race.runner;
      text('race-line',`${t('GIMBAP','김밥 대결')}  /  ${race.split?'2':'1'}${t(' of 2','/2')}  ·  ${Math.max(0,Math.ceil(race.length-race.distance))} m`);
      text('gap',race.wrong>.5 && (race.distance< -5 || race.seconds>2)?t('Turn around','돌아서세요'):`${Math.abs(lead).toFixed(1)} m ${lead>0?t('ahead','앞섬'):t('behind','뒤처짐')}`);
      for (const [id,x] of [['split',race.mid],['driver',race.distance],['rival',race.runner]]) {
        $(id).style.left=Math.max(0,Math.min(100,x*100/race.length))+'%';
      }
    }
    let detail=flight ? `${byId[flight.end.id].name} · ${guide.remaining} m`
      : job.active ? `${t(job.order.dish.nameEn,job.order.dish.nameKo)} · ${guide.pinned||race||tape.active?Math.round(d):guide.remaining} m`
      : night.has('star')?t('Double bell range · explore the harbor','종소리 범위 두 배 · 자유 탐방')
      : night.ready?t('Outside Moon Hotteok · on foot','달밤 호떡 앞 · 걸어서 만나기')
      : !night.has('supper')?t('Open Orders in the pause menu','일시 정지 메뉴에서 주문 선택')
      : night.singers>=3?t('Open Stamps for clues','도장 수첩에서 힌트 보기'):t('Look for faces over the road','길 위에 떠 있는 얼굴을 찾으세요');
    let goal=flight?t('Ride the steam','수증기 타기'):objective(r);
    if(!flight && !race && tape.active) {
      goal=ghost?t('Race your ghost','고스트와 대결'):t('Start at the ring','고리에서 출발');
      detail=tape.target.name+' · '+guide.remaining+' m';
    }else if(!flight && !race && guide.trackingFish){
      const found=r.shoal.count;
      goal=found<5?t('The great bun escape','붕어빵 대탈출'):t('Reunite the family','가족 상봉');
      detail=found<5?t(`${found}/5 rescued · ${guide.remaining} m`,`${found}/5 구조 · ${guide.remaining} m`):
        t('Bungeoppang FM','붕어빵 라디오')+' · '+guide.remaining+' m';
    }else if(!flight && !race && r.sauna.inField && !(job.state==='delivering' && night.run.job!=='supper')){
      goal=t('Salt Sauna','소금찜질방');
      detail=r.sauna.count+'/3 · '+(r.sauna.count===3?t('Everybody’s cool','냉탕 입수 완료'):t('Roll eggs into the cold bath','달걀을 냉탕으로 굴리세요'));
    }
    if (job.state==='delivering' && night.run.job==='level') detail=`${t('Tray','쟁반')} ${Math.round(job.quality)}% · ${sharedText(job.foodStatus)}`;
    if (job.state==='delivering' && night.run.job==='express') detail=job.order.timer>0?`${t('Express','특급 배달')} · ${Math.ceil(job.order.timer)}${t(' s','초')}`:t('Late · still deliverable','시간 초과 · 배달은 가능해요');
    text('details',detail);text('objective',goal);
    $('trick').hidden=!touch;
    text('trick',driving?t('Drift','드리프트'):t('Dive','다이빙'));
    text('speed',flight?String(Math.round(player.velocity.length()*3.6)):driving?String(Math.round(physics.speedKmh)):player.isStunting?'!!':t('ON','도보'));
    text('units',driving||flight?'KM/H':t('FOOT',''));
    const towing=g.tow.source==='truck';
    $('gear').hidden=(!active && !(touch && driving && towing)) || !!flight;
    $('equip').hidden=$('use').hidden=!active;
    if(driving && towing)text('recall',t('Release tow','견인 해제'));
    $('powers').hidden=!!flight;
    $('disembark').hidden=true;
    $('bell').hidden=false;
    if(active) {
      text('equip',`${touch?'↻':binding('I','→')} · ${{tray:t('Tray','쟁반'),umbrella:t('Umbrella','우산'),tow:t('Reel','릴')}[g.selected]}`);
      text('use',`${touch?'':binding('J','LT')+' '}${g.selected==='tow'?(g.tow.nearHitch?t('Clip','연결'):g.tow.attached?t('Reel','감기'):t('Hook','걸기')):g.selected==='tray'?t('Place','놓기'):t('Glide','활공')}`);
      text('recall',touch?(g.selected==='tow'?t('Release','풀기'):t('Recall','회수')):binding('L','LB'));
    }
    $('pop').hidden=!night.unlocked;
    key('pop',chip(k,r.jump.ready?t('Hop again!','한 번 더!'):r.jump.cooldown>0?r.jump.cooldown.toFixed(1)+t(' s','초'):t('Pop!','뻥튀기!')));
    const pull=m.charged && m.gathered?t('Fling','날리기'):t('Hold','꾹 누르기');
    key('bell',chip(q,lane.ready?t('Bowl','굴리기'):m.cheese?t('Fling','날리기')+' ×'+m.cheese:m.held?`${pull} ${m.gathered}`:night.has('star')?t('Feast bell','잔치 종'):t('Supper bell','야식 종')));
    $('bell').style.setProperty('--charge',Math.round(m.charge*100)+'%');
    const cheese=m.held && m.gathered>0 && r.tiger.stage!=='beg';
    const rerack=lane.inBox && !lane.blocked && (lane.state==='result'||lane.state==='dirty');
    const item=flight||player.isStunting?null:cheese?t('Extra cheese','치즈 추가'):r.steam.available()?t('Ride the steam','수증기 타기'):challenge?t('Race Gimbap','김밥과 대결'):lane.inBox ? (rerack?t('Rerack','다시 세우기'):null) : sing?t('Sing for the moon','달에게 노래 불러 주기'):r.bus.available()?t('Ride the Last Octobus','낙지 막차 타기'):sharedText(selection?.action);
    $('interact').hidden=!item;
    if(item)text('interact',(touch?'':binding('E','X')+' · ')+item);
    $('grab').hidden=!active||(!player.heldProp && !a.nearToss && !g.tow.candidate);
    text('grab',(touch?'':binding('H','↓')+' · ')+(player.heldProp!=null?t('Throw','던지기'):t('Grab','집기')));
    // Teach only an action that can work at this distance. A parked
    // truck, its exit, and the door interaction all have different ranges.
    const stop=d<18 && driving;
    const approach=active && d<22 && !selection;
    const reboard=active && player.vehicleInReach && player.heldProp==null && !a.nearToss;
    const back=active && job.state==='delivering' && !reboard && !a.nearToss && player.heldProp==null;
    const tooFast=physics.speedKmh>10;
    let tip='',cue='';
    if (a.pouring)tip=`${t('Watering','물 주는 중')} · ${Math.min(100,Math.round(a.pourSeconds/1.15*100))}%`;
    else if (m.held)tip=m.charge<.12 || (m.gathered && !m.charged) ? t('Keep holding…','조금만 더 꾹…') :
      m.gathered ? `${t('Release to fling','놓아서 날리기')} · ${radio.effect.label} · ${radio.effect.hint}` : t('Move closer to the giant snacks','거대한 간식에 더 가까이 가세요');
    else if (street.near && !night.has(street.near.id))tip=`${q} · ${t('Ring for ','종 울리기 · ')}${byId[street.near.id].name}`;
    else if (stop) {
      if(tooFast)tip=touch?t('Pull the left stick down to brake','왼쪽 스틱을 내려 정차하세요'):
        binding('S','LT')+' · '+t('Brake by the shop','가게 옆에 정차하세요');
      else {
        tip=touch?t('Tap the door to step out','문 아이콘을 눌러 내리세요'):
          f+' · '+t('Step out at the shop','가게 앞에서 내리기');
        cue='interact';
      }
    }else if (approach){
      if(d>VALLEY_INTERACTION_REACH){
        tip=touch?t('Push the left stick up to walk to the shop','왼쪽 스틱을 위로 밀어 가게로 가세요'):
          binding('WASD',t('Left stick','왼쪽 스틱'))+' · '+t('Walk to the shop door','가게 문까지 걷기');
        cue='drive';
      }else tip=t('Turn toward the shop door','가게 문을 바라보세요');
    }
    else if (night.ready && nearMoon()<18 && !sing && !job.active)tip=t('Meet the moon on foot at the shop door','트럭에서 내려 가게 앞에서 달을 만나세요');
    else if (reboard){
      tip=touch?t('Tap the door to get back in','문 아이콘을 눌러 다시 타세요'):
        f+' · '+t('Get in the truck','트럭 타기');
      cue='interact';
    }else if(back && player.position.distanceTo(physics.meshPosition)<16){
      tip=t('Walk back to your truck','트럭으로 돌아가세요');
    }else if(active && player.position.distanceTo(physics.meshPosition)>15 && seconds%14<5){
      tip=touch?t('Tap reset to return to your truck','복귀 아이콘을 눌러 트럭으로 돌아가세요'):
        binding('R','Y')+' · '+t('Return to your truck','트럭으로 복귀');
      cue='reset';
    }
    else if (seconds<7 && !night.has('fling') && driving)tip=t(`Hold ${q} to gather snacks. Let go to fling them!`,`${q}를 길게 눌러 간식을 모으고 손을 떼서 날리세요!`);
    else if (!driving) {
      if(active && !touch)tip=sharedText(g.hint);
    } else if (g.tow.source==='truck')tip=t('Crate hitched · ','상자 연결됨 · ')+binding('L','LB')+t(' to release','로 풀기');
    else if (seconds<26 || physics.speedKmh<2)tip=`${binding('WASD','RT / LT')} ${t('drive','운전')} · ${f} ${t('step out','내리기')} · ${binding('Esc','View')} ${t('menu','메뉴')}`;
    if(touch && !a.pouring && !m.held && !stop && !approach && !reboard && !back && !cue) {
      if(street.near && !night.has(street.near.id))tip=t('Ring for ','종 울리기 · ')+byId[street.near.id].name;
      else tip=seconds<8 && !night.has('fling')?t('Hold the bell to gather snacks. Release to fling!','종을 길게 눌러 간식을 모으고 손을 떼서 날리세요!'):'';
    }
    const suggested=tip;
    if (guide.pinned && !m.held && !a.pouring && !player.isStunting && (!street.near || night.has(street.near.id)))tip=`◆ ${guide.pinned.name} · ${hint || t('Follow the pink marker','분홍색 표시를 따라가세요')}`;
    if (guide.pinned?.id==='bus' && !m.held && guide.remaining<35)
      tip=driving?(tooFast?t('Brake at the 08 stop','08번 정류장에 정차하세요'):
        touch?t('Tap the door to step out','문 아이콘을 눌러 내리세요'):f+' · '+t('Get out at the bus stop','정류장에서 내리기')):
        t('Stand on the 08 footprints','08번 발자국 위에 서세요');
    if(guide.trackingFish && !m.held && !player.isStunting && !a.pouring) {
      const n=r.shoal.count;
      tip=n===5?(street.near?.id==='fish'?(touch?'':q+' · ')+t('Ring to bring them home','종을 울려 가족을 만나요'):
        t('5/5 · Return to singer 2 · Bungeoppang FM','5/5 · 2번 가수 붕어빵 라디오로 복귀')):
        t('Drive through a ripple or ring nearby','물결을 지나거나 가까이서 종을 울리세요');
    }
    if(driving && ['mandu','cake'].includes(street.near?.id) && night.has(street.near.id))tip=t('Step out by the singer to ride the steam','가수 옆에서 내려 수증기를 타세요');
    if(r.sauna.inField && !guide.pinned && !m.gathered){
      const ring=touch?'':q+' · ';
      if(r.sauna.count===3)tip=r.sauna.canReplay?ring+t('Hold the bell to play again','종을 꾹 눌러 다시 도전'):t('Play again from the cold bath','냉탕에서 다시 도전할 수 있어요');
      else if(r.sauna.closestEgg())tip=ring+(m.charge>=.5?t('Release for the cold bath!','놓으면 냉탕으로!'):
        t('Tap to bump · Hold to aim at the bath','짧게 눌러 밀기 · 길게 눌러 냉탕 조준'));
      else tip=t('Bump an egg or ring the bell up close','달걀에 부딪히거나 가까이서 종을 울리세요');
    }
    if(active && g.selected==='tow' && g.tow.attached && !player.isStunting) {
      if (towing)tip=t('Crate hitched · get in the truck to tow it','연결 완료 · 트럭에 타고 출발하세요');
      else if(g.tow.nearHitch)tip=(touch?'':binding('J','LT')+' · ')+t('Clip the line to the rear hitch','트럭 뒤 고리에 줄을 거세요');
      else tip=t('Bring the line to the back of the truck','줄을 트럭 뒤로 가져가세요');
    }
    if(flight)tip=(touch?'':binding('A / D','LS')+' · ')+t('Steer through the scallion rings','대파 고리를 통과하세요');
    if(r.tiger.stage==='beg')tip=r.tiger.ready && Math.abs(r.tiger.side)<2.2
      ?t('Release now!  ·  Feed the tiger','지금 놓으세요!  ·  호랑이 밥 주기')
      :t('One rice cake, please!  ·  Wait for the middle','떡 하나만 주면 안 잡아먹지!  ·  가운데에서 놓으세요');
    if(race)tip=`${race.split?t('Finish at','결승점'):t('Pass','경유지')} ${byId[r.rally.target.id].name}  ·  ${guide.remaining} m`;
    if(tape.active && !m.held)tip=ghost?t('Beat the dashed ring back to the start','점선 고리보다 먼저 출발점으로 돌아가세요'):
      t('Follow the pink line to start your lap','분홍색 선을 따라 출발점으로 가세요');
    if(r.rear)tip=t('Rear view','후방 시점');
    if(m.cheese && !flight && !tape.active && !race)tip=t('Cheese pull','치즈 늘리기')+' · '+m.cheese+'/5 · '+
      (touch?t('Ring to fling','종을 울려 날리기'):q+' '+t('to fling','날리기'));
    if(lane.near && !lane.inBox && !m.held && !flight && player.heldProp==null &&
       (guide.pinned?.id==='bowl'||(!guide.pinned && !reboard && !approach && !night.has('bowling'))))tip=lane.hint;
    if(lane.inBox) {
      const aim=touch?t('Hold Bowl to aim · release to roll','굴리기를 꾹 눌러 조준하고 놓으세요'):
        t(`Hold ${q} to aim · release to bowl`,`${q} 길게 눌러 조준 · 놓으면 투구`);
      const status=lane.aiming?t('Release on turquoise!','민트색에 맞춰 손을 떼세요!'):
        lane.ready?aim:rerack?lane.result || t('Reset the pins','핀을 다시 세워 주세요'):lane.hint;
      tip=`${lane.score}/6 · ${status}`;
    }
    if(player.isStunting)tip=player.state==='recovering'||r.spill.waiting?t('Getting up…','일어나는 중…'):
      (touch?t('Tap Jump to get up','점프를 눌러 일어나세요'):binding('Space','A')+' · '+t('Get up','일어나기'));
    text('teaching',item && !cheese && !lane.inBox && r.tiger.stage!=='beg'?'':tip);
    const highlight=touch && !item && suggested===tip && !clean?cue:'';
    const root=input.touch.root;
    if(root && root.dataset.cue!==highlight)root.dataset.cue=highlight;
  }
  function karaoke(k) {
    // The pre-show invitation and delivery prompts expire on stage.
    clearBroadcast();
    if(clean)cleanView(false);
    $('play-hud').hidden=true;$('finale').hidden=false;
    $('menu').hidden=true;$('finale').inert=false;
    previousHit=-1;
    choir.start();
    $('music-bar').querySelectorAll('.note').forEach(el=>el.remove());
    k.notes.forEach((n,index)=>{
      const el=document.createElement('b');el.className='note';el.textContent=syllables[index];
      $('music-bar').append(el);n.el=el;
    });
    singLabel();
    perform(k);
  }
  function singLabel(){
    text('sing',night.preferences.assist?t('Auto timing','자동 연주'):input.touch.enabled && !pad()?t('Tap when the note hits the star','음표가 별에 닿으면 누르세요'):binding('Q','X / LS')+t(' · Ring when the note hits the star',' · 음표가 별에 닿으면 종을 울리세요'));
  }
  function perform(k) {
    choir.update(k);
    text('points',String(k.score));text('streak',`${k.hits} / 20   ·   ${k.streak}×`);
    let last;
    for(const n of k.notes) {
      n.el.hidden=!!n.result || n.at-k.time>2.5;
      if (!n.el.hidden) n.el.style.left=`${22 + (n.at-k.time)*32}%`;
      if (n.result) last=n;
    }
    if(k.hits!==previousHit || last?.result==='miss') {
      previousHit=k.hits;
      text('response',last?({perfect:t('대박! Perfect!','대박!'),good:t('좋아! Nice!','좋아!'),miss:t('Try the next note','다음 음표를 노려요!')})[last.result]:t('Moon Karaoke','달빛 노래방'));
    }
    const fired=last && Math.abs(k.time-last.at)<.54 && last.result!=='miss';
    $('target').classList.toggle('on-beat',!!fired);
    if(k.time>29)text('response','잘 먹었습니다!');
  }
  function ending() { $('finale').hidden=true;open('end'); }
  return {title,play,open,controls,notice,say,award,combo,update,karaoke,perform,ending,canSing,guide,caseChanged,get tab(){return tab;}};
}
