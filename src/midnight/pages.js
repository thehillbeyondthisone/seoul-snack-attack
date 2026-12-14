import {STAMPS,SINGERS,CHAPTERS,ORDERS} from './night.js';
import {sticker} from './characters.js';
import {RECIPES} from './recipes.js';
import {t,isKorean} from './language.js';
import {moonRabbit} from './moon-rabbit.js';
import {backupPage} from './backup.js';
import {sideName} from './ghost.js';
import {detours} from './detours.js';

const head = (k,title) => `<p class="kicker">${k}</p><h2>${title}</h2>`;
const act = (name,text,primary=false) => `<button data-action="${name}" class="${primary?'primary':''}">${text}</button>`;
const pin = (id,text) => `<button data-pin="${id}">${text}</button>`;
const list = rows => `<dl>${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const secs = value => value ? value.toFixed(2)+t(' s','초') : '—';
function ghostPage({street,player,rally}) {
  const tape=street?.ghost;
  if(!tape || !player.isDriving || rally?.current)return '';
  if(tape.active)return '<div class="actions">'+act('stopGhost',t('Stop ghost lap','고스트 일주 종료'))+'</div>';
  const sides=[1,-1].filter(d=>tape.best[d]);
  if(!sides.length)return '';
  return `<h3>${t('Race your ghost','내 고스트와 대결')}</h3><p>${t(
    'Cross the marked ring to race your fastest recording in that direction. Pass all six singers and return to the start.',
    '표시된 고리를 지나면 같은 방향으로 달린 가장 빠른 나와 대결해요. 가수 여섯 명을 차례로 지나 출발점으로 돌아오세요.')}</p>
    <div class="actions">${sides.map(dir=>act(dir===1?'sideA':'sideB',sideName(dir)+' · '+secs(tape.best[dir].splits.at(-1)))).join('')}</div>
    <p class="fine">${tape.stored?t('Recordings stay on this browser.','주행 기록은 이 브라우저에만 저장돼요.'):t('Recording available for this session only.','이번 접속 중에만 대결할 수 있어요.')}</p>`;
}
export const pages = {
  get pause() { return t('Shift','근무'); },
  get map() { return t('Map','지도'); },
  get orders() { return t('Orders','주문'); },
  get journal() { return t('Stamps','도장'); },
  get controls() { return t('Controls','조작법'); },
  get options() { return t('Options','설정'); },
  get credits() { return t('Credits','제작진'); },
};
export function chapter(night) {
  if(night.complete)return t('✦ Full moon club','✦ 보름달 클럽');
  return `0${night.chapter+1} / ${CHAPTERS[night.chapter]}`;
}
const keepsake=night=>`<div class="keepsake">${moonRabbit(true)}<div>
  <b>${t('Daltokki · Moon rabbit','달토끼 · 떡방앗간 출신')}</b>
  <p>${t('“I’ve been pounding rice cakes on the moon for a thousand years. Tonight I’m riding with you.”',
    '“달에서 천 년 동안 떡만 찧었어. 오늘 밤은 너랑 달릴래.”')}</p>
  <strong>${night.rabbit?t('Pop again in midair for a second jump.','뻥튀기 점프 중 한 번 더 눌러 뛰어 보세요.')
    :t('Invite her back in Options.','설정에서 다시 불러 주세요.')}</strong></div></div>`;
export function objective({night,orders}) {
  const job=orders.delivery;
  if (job?.active) {
    const collect=job.state==='toPickup';
    const door=job.site.id==='patchwork-pocha'?t('Patchwork Pocha','밤참 분식'):t('Moon Hotteok','달밤 호떡');
    return isKorean() ? door+(collect?'에서 음식 받기':'에 배달하기') : `${collect?'Collect at':'Deliver to'} ${door}`;
  }
  if (!night.has('supper')) return t('Choose a supper order','야식 주문 고르기');
  if (night.singers<3) return t('Ring for three singers','종을 울려 가수 세 명 깨우기');
  if (night.count<6) return t('Earn six stamps','도장 여섯 개 모으기');
  return night.has('star') ? t('Feast mode','잔치 모드') : t('Sing at Moon Hotteok','달밤 호떡에서 노래하기');
}
export function menuPage(tab,r,guide) {
  const {night,orders,karaoke} = r, p=night.preferences;
  const {stats}=night.run;
  const progress = isKorean() ? `도장 ${night.count}/${STAMPS.length} · 가수 ${night.singers}/6`
    : `${night.count}/${STAMPS.length} stamps · ${night.singers}/6 singers`;
  if (tab==='new') return head(t('START OVER','다시 시작'),t('New game?','새 게임을 시작할까요?'))+
    `<p>${t('This replaces your saved shift, records and discoveries. Your sound and display options stay.',
      '지금까지 저장한 배달 기록과 도장, 발견한 이야기들이 모두 사라져요. 소리와 화면 설정은 그대로예요.')}</p><div class="actions">`+
    act('close',t('Keep my shift','기존 기록 유지'),true)+act('replace',t('Replace my save','기록 덮어쓰기'))+'</div>';
  if (tab==='end') return `<div class="results">${sticker('moon',true)}
    ${head(t('잘 먹었습니다!  /  THANKS FOR DINNER','잘 먹었습니다!'),t('The moon is full.','배가 불러 보름달!'))}
    <p>${t('“You saved my supper. I’ll keep the light on for your ride home.”','“덕분에 야식 잘 먹었어. 집에 다 갈 때까지 불 켜 둘게.”')}</p>
    <strong>${karaoke.score.toLocaleString()}${t(' pts','점')} &nbsp; · &nbsp; ${t('','음표 ')}${karaoke.hits}/20${t(' notes','개 성공')}</strong>
    <p>${progress} &nbsp; · &nbsp; ${karaoke.assisted?t('Auto timing · Unranked','자동 연주 · 기록 제외'):t('Best concert ','최고 기록 ')+stats.score+t('','점')}</p>
    <div class="reward">${t('FEAST MODE &nbsp; / &nbsp; Your bell reaches twice as far. You jump higher. Stop by a feast and hold the bell a little longer to meet a hungry tiger.',
      '잔치 모드 &nbsp; / &nbsp; 종소리는 두 배 멀리, 점프는 더 높이! 간식 옆에 멈춰 종 버튼을 조금 더 길게 누르면 배고픈 호랑이가 찾아와요.')}</div>
    <div class="actions">${act('encore',t('Keep playing','계속 놀기'),true)}${act('replay',t('Sing again','한 곡 더'))}<button data-tab="credits">${pages.credits}</button></div></div>`;
  if (tab==='pause') {
    if (r.stage==='song') return head('달빛 노래방',t('Karaoke paused','노래 일시 정지'))+`<p>${t('','음표 ')}${karaoke.hits}${t(' notes','개 성공')} · ${karaoke.score}${t(' points','점')}</p>
      <div class="actions">${act('close',t('Resume concert','이어서 부르기'),true)}${act('leaveSong',t('Back to the street','거리로 돌아가기'))}</div>`;
    return head(chapter(night),objective(r))+`
      ${night.complete ? keepsake(night) : night.has('star')?
        `<p>${t('The kitchen is still open. Fill the stamp book to meet the rice cake maker from the moon.',
          '주방은 아직 열려 있어요. 도장 수첩을 다 채우면 달에서 떡을 찧는 친구가 찾아와요.')}</p><div class="goals"><b>${progress}</b></div>` :
      `<p>${t('DJ Dal is the moon. Deliver his supper, wake any three singers with the bell and collect six stamps in all. Then meet him at Moon Hotteok.',
        '하늘에 뜬 저 달이 바로 DJ 달이에요. 야식을 배달하고 종을 울려 가수 세 명을 깨우세요. 도장을 총 여섯 개 모으면 달밤 호떡에서 다 같이 노래해요.')}</p>
      <div class="goals"><b>${night.has('supper')?'✓':'○'} ${t('Supper','야식')}</b><b>${night.singers>=3?'✓':night.singers+'/3'} ${t('Singers','가수')}</b><b>${night.count>=6?'✓':night.count+'/6'} ${pages.journal}</b></div>`}
      <div class="actions">${act('close',t('Resume','계속하기'),true)}${act('deck',t('Tape deck','카세트'))}${act('photo',t('Photo mode','사진 모드'))}${act('signs',t('Sign shop','간판집'))}${r.input?.touch?.enabled?'':act('clean',t('Hide HUD','화면 표시 숨기기'))}${act('recover',t('Recover truck','트럭 복귀'))}${act('home',t('Title screen','첫 화면'))}</div>
      ${ghostPage(r)}
      <h3>${t('Personal bests','내 기록')}</h3>${list([
        [t('Biggest combo','최고 콤보'),stats.combo+'×'],
        [t('Truck airtime','트럭 체공 시간'),secs(stats.airtime)],
        [t('Night circuit','야간 일주'),secs(stats.lap)],
        [t('Express delivery','특급 배달'),secs(stats.express)],
        [t('Karaoke','노래방'),isKorean()?stats.score+'점':stats.score],
        [t('Orders delivered','배달 완료'),isKorean()?stats.sales+'건':stats.sales],
        [t('Crate Club','상자 볼링장'),stats.bowling+t('/6 pins','/6핀')],
        [t('Gimbap winning margin','김밥을 따돌린 거리'),stats.lead?stats.lead.toFixed(1)+' m':'—'],
        ...(night.has('star')?[[t('Tiger’s biggest bite','호랑이 한입 기록'),stats.tiger?t(stats.tiger+' served',stats.tiger+'그릇'):'—']]:[]),
      ])}
      <p class="fine">${night.canSave
        ? t('Autosaved on this browser. Continue starts at the last shop. Express attempts restart at pickup.',
          '이 브라우저에 자동으로 저장돼요. 이어 하기를 고르면 마지막 가게에서 시작해요. 특급 배달은 음식을 받는 곳에서 다시 시작해요.')
        : t('Storage unavailable. This shift lasts until you leave the game.','저장할 수 없어요. 게임을 나가면 이번 근무 기록이 사라져요.')}</p>`;
  }
  if (tab==='map') return head('목포  /  1.36 KM',t('The night route','심야 배달 지도'))+`
    <div class="map-layout"><canvas id="bigmap" width="660" height="660" aria-label="${t('Circuit, shops and singers','순환 도로, 가게와 가수 위치')}"></canvas>
    <div class="map-choices"><div class="map-route"><b class="map-stop"></b>
      ${t('Pick a map marker or take a detour.','지도에서 목적지를 고르거나 샛길로 새 볼까요?')}</div>
    <div class="places">${detours(r,guide)}
      <div class="map-stops">${guide.doors.map(d=>pin(d.id,d.name)).join('')}${pin('galchi',t('Silver Hairtail Market','은갈치 야시장'))}${!r.player.isDriving?pin('truck',t('Find my truck','내 트럭 찾기')):''}
      ${streetPins(night)}${pin('pots',t('Plant pots','깻잎 화분'))}${pin('crate',t('Crate court','상자 던지기'))}${pin('lookout',t('Harbor walk','항구 산책로'))}${pin('bowl',t('Crate Club','상자 볼링장'))}</div></div>
      ${act('clear',t('Follow objective','현재 목표로 안내'))}</div></div>`;
  if (tab==='orders') {
    const carrying=orders.delivery.state==='delivering';
    return head(t('분식  /  DEPARTMENT OF UNCLAIMED SNACKS','분식  /  분실 간식 관리국'),t('Order slips','주문표'))+
      `<p>${carrying
        ? t('You have food on board. Finish the trip or return the order before taking another.',
          '이미 음식을 받았어요. 새 주문을 받으려면 먼저 배달을 마치거나 음식을 반납하세요.')
        : t('Choose a ticket. Step out and use the marked shop door to collect or hand over the food.',
          '주문표를 고르고 표시된 가게로 가세요. 트럭에서 내려 가게 문 앞에서 음식을 받거나 건네세요.')}</p>
      <div class="tickets">${Object.entries(ORDERS).map(([id,[name,text]],i)=>{
        const locked=id==='return' && !night.has('supper');
        return `<button data-order="${id}" ${carrying||locked?'disabled':''}><b>0${i+1} / ${name} ${night.run.job===id?'✓':''}</b><span>${locked?t('Deliver supper to open the return route.','야식을 배달하면 돌아오는 길에도 주문을 받을 수 있어요.'):text}</span></button>`;
      }).join('')}</div>
      <div class="actions">${orders.delivery.active?act('clear',t('Follow order','배달 길 안내'),true):''}
      ${night.run.job==='express'?act('relax',t('Remove deadline','시간 제한 해제')):''}
      ${orders.delivery.active?act(carrying?'cancelCheck':'cancel',carrying?t('Return food','음식 반납'):t('Free roam','자유 주행')):act('close',t('Keep roaming','계속 돌아다니기'))}</div>`;
  }
  if (tab==='cancel') return head(t('BACK TO THE KITCHEN','주방으로 반송'),t('Return this order?','음식을 반납할까요?'))+
    `<p>${t('Your current trip ends. You can collect a fresh order at any time.','이번 배달은 여기서 끝나요. 새 주문은 언제든 받을 수 있어요.')}</p><div class="actions">${act('close',t('Keep driving','계속 배달하기'),true)}${act('cancel',t('Return food','음식 반납'))}</div>`;
  if (tab==='journal') return head(progress,t('My stamp book','내 도장 수첩'))+`
    ${night.complete?keepsake(night):`<p>${t('Pick a clue. If it has a location, we’ll pin it. Two stamps unlock the pop jump. Collect them all and someone on the moon gets a night off.',
      '장소가 있는 단서를 고르면 길을 안내해요. 도장 두 개면 뻥튀기 점프를 쓸 수 있어요. 다 모으면 달에서 일하던 친구가 하룻밤 휴가를 받아요.')}</p>`}
    ${[t('The midnight choir','심야 합창단'),t('Food fight','분식 대난투'),t('Harbor Olympics','항구 올림픽'),
      t('The night shift','야간 근무'),t('Around the corner','골목 한 바퀴')].map((group,i)=>`<h3>${group}</h3>
      <div class="stamps">${STAMPS.slice(i*6,i*6+6).map(s=>{
        const got=night.has(s.id), singer=SINGERS.find(a=>a.id===s.id);
        const progress=s.id==='sampler' && !got ? ' · '+night.run.recipes.length+'/4':'';
        const caption=isKorean() && s.name===s.ko?'':s.ko;
        return `<button data-stamp="${s.id}" class="${got?'earned':''}">
          <strong>${singer?sticker(s.id,got):''}<b><em>${got?'✓ ':''}${caption}</em>${s.name}${progress}</b></strong>
          <span>${s.id==='lost'?r.lost.snapshot().clue:got?s.reward:s.hint}</span></button>`;
      }).join('')}</div>`).join('')}
    <h3>${t('Bell styles','야식 종 효과')}</h3>${list(Object.entries(RECIPES).map(([id,s])=>[(night.run.recipes.includes(id)?'✓ ':'')+s.label,s.hint]))}
    <div class="actions">${act('deck',t('Choose a tape','테이프 고르기'),true)}</div>`;
  if (tab==='controls') return head(r.input?.touch.enabled?t('조작법  /  TOUCH','조작법  /  터치'):
    t('조작법  /  KEYBOARD · XBOX','조작법  /  키보드 · XBOX'),t('How to play','이렇게 놀아요'))+`
    ${r.input?.touch.enabled?list([
      [t('Left stick','왼쪽 스틱'),t('Up to move, down to brake or reverse','위로 전진, 아래로 제동 또는 후진')],
      [t('Right stick','오른쪽 스틱'),t('Steer or sidestep','조향 또는 옆으로 이동')],
      [t('Look around','둘러보기'),t('Swipe the street','거리를 손가락으로 밀기')],
      [t('Door icon','문 아이콘'),t('Get in or out of the truck','트럭 타기 또는 내리기')],
      [t('At the counter','가게 앞'),t('Tap Collect or Deliver','음식 받기 또는 음식 건네기')],
      [t('Curved arrow','둥근 화살표'),t('Return to the truck','트럭으로 복귀')],
      [t('Change music','음악 바꾸기'),t('Tap the cassette beside Pause','일시 정지 옆 카세트 누르기')],
      [t('Plan a route','경로 선택'),t('Tap the map, then a destination','지도를 누르고 목적지 선택')],
    ]):''}
    <p>${t('Stop beside a shop, leave your truck and face the door. Ring the bell on foot or behind the wheel. Hold for half a second to charge. Each tape has its own throwing style.',
      '가게 옆에 트럭을 세우고 내려서 문을 바라보세요. 걷거나 운전하면서 야식 종을 울릴 수 있어요. 0.5초 동안 꾹 눌러 힘을 모으세요. 테이프마다 음식을 날리는 방식이 달라요.')}</p>
    ${r.input?.touch.enabled?'<h3>'+t('Keyboard · Xbox','키보드 · Xbox')+'</h3>':''}
    ${list([
      [t('Drive / reverse','전진 / 후진'),'W S · RT / LT'],
      [t('Steer / walk','방향 조절 / 걷기'),t('WASD or arrows · Left stick','WASD 또는 방향키 · 왼쪽 스틱')],
      [t('Look around','둘러보기'),t('Click scene, move mouse · Right stick','화면 클릭 후 마우스 이동 · 오른쪽 스틱')],
      [t('Exit, enter or bail out','내리기 / 타기 / 뛰어내리기'),'F · B'],
      [t('Use / hand over','사용 / 건네기'),'E · X'],
      [t('Jump, get up or handbrake','점프 / 일어나기 / 주차 브레이크'),'Space · A'],
      [t('Tap bell / hold and fling','종 울리기 / 꾹 눌렀다 놓아 날리기'),t('Q · Left stick click','Q · 왼쪽 스틱 누르기')],
      [t('Extra cheese','치즈 추가'),t('Hold the bell near snacks and press Use (Q + E or L3 + X). Brush up to five snacks with the cheese. Ring again to fling them.',
        '간식 옆에서 종 버튼을 누른 채 사용 버튼을 누르세요(Q + E 또는 L3 + X). 치즈로 간식을 다섯 개까지 이어 붙이고 다시 종을 울려 날리세요.')],
      [t('Pop jump after two stamps','뻥튀기 점프 (도장 두 개)'),'K · Menu'],
      [t('Last Octobus · 08','낙지 막차 · 08번'),t('Stand on the footprints and press Use to board. Ring for the next stop or press Use again to jump off.',
        '정류장 발자국 위에서 사용 버튼을 누르면 막차가 와요. 하차 벨을 눌러 다음 정류장에서 내리거나 사용 버튼을 한 번 더 눌러 뛰어내리세요.')],
      ...(night.has('star')?[[t('Feed the tiger','호랑이 밥 주기'),t('Stop by snacks on an open road. Hold the bell until the tiger appears. Release when it’s centered.',
        '트인 길에서 간식 옆에 멈춰 호랑이가 나타날 때까지 종 버튼을 누르세요. 호랑이가 가운데 오면 손을 떼세요.')]]:[]),
      [t('Dive / sprint','몸 던지기 / 전력 질주'),'G / Shift · RT / RB'],
      [t('Grab or throw crate','상자 잡기 / 던지기'),t('H · D-pad down','H · 십자키 아래')],
      [t('Shove crate','상자 밀기'),t('Z · D-pad left','Z · 십자키 왼쪽')],
      [t('Tray / umbrella / tow reel','쟁반 / 우산 / 견인 릴'),t('1 2 3 · I or D-pad right to cycle','1 2 3 · I 또는 십자키 오른쪽으로 전환')],
      [t('Use or hold gear','장비 사용 / 길게 누르기'),'J · LT'],
      [t('Recall or release','회수 / 풀기'),'L · LB'],
      [t('Recover with truck','트럭과 함께 도로로 복귀'),'R · Y'],
      [t('Cockpit / chase angle','운전석 시점 / 추적 각도'),t('C / V · Right stick click / D-pad up','C / V · 오른쪽 스틱 누르기 / 십자키 위')],
      [t('Look back while driving','운전 중 뒤돌아보기'),t('Hold Shift or right stick click','Shift 또는 오른쪽 스틱 길게 누르기')],
      [t('Tape deck','카세트'),t('P · Open from pause','P · 일시 정지 메뉴에서 열기')],
      [t('Previous / next tape','이전 / 다음 테이프'),t('[ / ] · Driving only on pad, D-pad down / RB','[ / ] · 패드는 운전 중 십자키 아래 / RB')],
      [t('Play / pause tape','테이프 재생 / 일시 정지'),t('N · Select Play or Pause in the deck','N · 카세트에서 재생 또는 일시 정지 선택')],
      [t('Sing a note','노래방 음표 맞추기'),t('Q or E · X or left stick click','Q 또는 E · X 또는 왼쪽 스틱 누르기')],
      [t('Map / stamp book','지도 / 도장 수첩'),t('M / B · View then X / Y','M / B · View 후 X / Y')],
      [t('Photo mode','사진 모드'),t('O · Open from pause','O · 일시 정지 메뉴에서 열기')],
      [t('Hide / show HUD','화면 표시 숨기기 / 보기'),t('U · Pause to restore','U · 일시 정지하면 다시 표시')],
      [t('Pause / back','일시 정지 / 뒤로'),'Esc · View'],
      [t('Choose menu items','메뉴 선택'),t('Tab / Enter · D-pad / A','Tab / Enter · 십자키 / A')],
      [t('Scroll menus','메뉴 스크롤'),t('Mouse wheel · Right stick','마우스 휠 · 오른쪽 스틱')],
    ])}<h3>${t('Play with your food','음식으로 장난 좀 쳐 볼까요?')}</h3>
    <p>${t('Place a tray on a clear apron. Switch to your umbrella, walk onto the tray, then hold use to glide. At the crate, aim your reel, tap to hook it and hold to pull. Tap at the rear hitch to tow it away.',
      '가게 앞 빈터에 쟁반을 놓고 우산으로 바꿔 보세요. 쟁반을 밟고 튀어 오른 뒤 사용 버튼을 꾹 누르면 활공해요. 견인 릴을 상자에 겨누고 짧게 눌러 걸고, 길게 눌러 당기세요. 트럭 뒤 견인 고리에서 한 번 더 누르면 상자를 끌고 갈 수 있어요.')}</p>`;
  if (tab==='options') return head(t('설정  /  SAVED LOCALLY','이 브라우저에 저장됨'),pages.options)+`<div class="settings">
    ${[['music',t('Music','음악')],['effects',t('Sound effects','효과음')]].map(([key,label])=>`<label>${label} <input type="range" min="0" max="100" step="1" value="${Math.round(p[key]*100)}" data-pref="${key}"><output>${Math.round(p[key]*100)}%</output></label>`).join('')}
    <button data-action="language">${t('Language','언어')}<b lang="${t('ko','en')}">${t('한국어','English')}</b></button>
    <label>${t('Look sensitivity','시점 감도')} <input type="range" min="25" max="200" step="5" value="${Math.round(p.sensitivity*100)}" data-pref="sensitivity"><output>${Math.round(p.sensitivity*100)}%</output></label>
    ${[['muted',t('Mute all audio','모든 소리 끄기')],['low',t('Performance mode','성능 모드')],
      ['reduced',t('Reduce motion and flashes','움직임과 번쩍임 줄이기')],['directions',t('Road arrows','도로 안내 화살표')],
      ['wet',t('Rain & wet road handling','소나기와 빗길 주행')],['assist',t('Automatic karaoke timing','노래방 자동 연주')],
      ['rumble',t('Controller vibration','컨트롤러 진동')],
      ['center',t('Recenter chase camera while moving','주행 중 추적 시점 자동 복귀')],
      ['invert',t('Invert vertical look','시점 상하 반전')],
      ...night.has('star')?[['tiger',t('Hungry tiger in Feast mode','잔치 모드의 배고픈 호랑이')]]:[],
      ...r.shoal?.complete?[['fish',t('Flying fish on pop jumps','점프할 때 붕어빵도 함께 날기')]]:[],
      ...r.sauna?.complete?[['towel',t('Wear the rolled sauna towel','양머리 수건 쓰기')]]:[],
      ...night.complete?[['rabbit',t('Moon rabbit & second jump','달토끼와 이단 점프')]]:[]]
      .map(([key,label])=>`<button data-pref="${key}" aria-pressed="${p[key]}">${label}<b>${p[key]?t('ON','켜짐'):t('OFF','꺼짐')}</b></button>`).join('')}
    </div><p class="fine">${t('Performance mode uses a smaller render and turns off directional shadows. Karaoke assist plays the notes automatically.',
      '성능 모드는 해상도를 낮추고 햇빛에 생기는 그림자를 꺼요. 노래방 자동 연주를 켜면 박자에 맞춰 음표를 대신 연주해요.')}</p>
      ${r.stage==='title'?backupPage(night):''}`;
  return head(t('제작진  /  SEOUL SNACK ATTACK','제작진  /  서울 스낵 어택'),t('Midnight Delivery','심야 배달'))+`
    <p>${t('For the people who take the long way home. And the cooks still awake when they get there.',
      '일부러 먼 길로 돌아가는 사람들, 그리고 그들이 도착할 때까지 주방의 불을 지키는 사람들에게.')}</p>
    <h3>${t('Tonight’s voices','오늘 밤의 목소리')}</h3><div class="choir">${SINGERS.map(s=>sticker(s.id,true)).join('')}</div>
    <p>${t('DJ Dal and the midnight choir · Art, music, world and courier systems by the Seoul Snack Attack project. Built with Three.js, three-mesh-bvh and Blender.',
      'DJ 달과 심야 합창단 · 그림, 음악, 동네와 배달 시스템은 서울 스낵 어택 프로젝트에서 만들었어요. Three.js, three-mesh-bvh, Blender를 사용했어요.')}</p>
    <h3>${t('On the air','방송 선곡표')}</h3><p>${r.radio.music.tracks.map(track=>track.title).join(' · ')} · 달 한 입 (One Bite of the Moon)</p>
    <h3>${t('Location','무대가 된 곳')}</h3><p>${t('Fictional night market set in a game adaptation of Mokpo. © OpenStreetMap contributors · Overture Maps Foundation · Qian Shi et al. · Modified Copernicus WorldDEM-30 data.',
      '목포를 게임에 맞게 재구성한 가상의 야시장이에요. © OpenStreetMap contributors · Overture Maps Foundation · Qian Shi 외 · Copernicus WorldDEM-30 데이터를 수정해 사용했어요.')}</p>
    <a href="./data/mokpo-study.NOTICE.txt" target="_blank" rel="noopener">${t('Geodata sources and credits ↗','지도 자료 출처와 저작자 표시 ↗')}</a>
    <p class="fine">${t('Private edition · See included notices for asset credits.','개인 플레이용 · 제작 자료별 출처는 함께 제공된 고지문을 확인하세요.')}</p>${act('close',t('Back','뒤로'),true)}`;
}
function streetPins(night) {
  return SINGERS.map((s,i)=>pin(s.id,`<b style="background:${s.color}">${i+1}</b> ${s.ko} ${night.has(s.id)?'✓':''}`)).join('');
}
