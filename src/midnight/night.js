import { RECIPES } from './recipes.js';
import { t } from './language.js';

// The journal is a collection of things the player actually did. DJ Dal only
// needs one supper, three singers and six stamps in all. No fixed running order.
export const SINGERS = [
  ['milk', '바나나 우유', 'The milk union', 'The bottles have voted. You’re their mother now.', 0.095, '#ffe461'],
  ['fish', '붕어빵', 'Bungeoppang FM', 'I asked for a sea view. They put me in a paper bag.', 0.24, '#ff9f47'],
  ['mandu', '만두', 'Mandu in hiding', 'I’ve been lying low since the steamer incident.', 0.335, '#a3efcf'],
  ['kimchi', '김치', 'The kimchi incident', 'Five more minutes in that jar and I’d have my own postcode.', 0.60, '#ff756d'],
  ['cake', '떡볶이', 'The red hotline', 'Spicy? I can still feel two of my teeth.', 0.745, '#ff91bd'],
  ['roll', '김밥', 'Gimbap on tour', 'No brakes. No corners. Just roll me down to the port.', 0.86, '#98caff'],
].map(([id, ko, name, line, station, color]) => ({id, ko, name, line, station, color}));

const clues = {
  milk:'Ring at the southern bend. Five bottles are waiting for a ride.',
  fish:'Ring on the west road. Follow the smell of red bean paste.',
  mandu:'Ring by the dumpling just southwest of Moon Hotteok.',
  kimchi:'Ring by the jars on the north ridge. Stand well back.',
  cake:'Ring below the northeast hairpin. Ask for extra sauce.',
  roll:'Ring above the pocha on the east road. Catch it before it rolls.',
};
const entries = [
  ...SINGERS.map(({id, ko, name, line}) => [id, name, ko, clues[id], line, id]),
  ['fling', 'Family size', '곱빼기', 'Hold the bell by three snacks. Let go.', 'Table for three. On the roof.'],
  ['strike', 'Drive-through', '돌진', 'Drive the pocha truck into a giant snack.', 'They did ask for fast food.'],
  ['chain', 'Second helping', '하나 더', 'Send a snack flying into a different snack.', 'Someone’s going to need a bigger plate.'],
  ['six', 'Buffet on wheels', '무한리필', 'Set six different snacks in motion in one combo.', 'The whole menu has left the building.'],
  ['bail', 'Special delivery', '긴급 배송', 'Jump out of a moving truck above 10 km/h. Get back up.', 'One courier. Slightly dented.'],
  ['leap', 'Puffed rice', '뻥튀기', 'Use your pop jump in the truck. Land on the wheels.', 'The suspension would like a word.'],
  ['water', 'Perilla parents', '깻잎', 'Stand still to water both pots outside the pocha.', 'Two very small fans are rooting for you.', 'pots'],
  ['toss', 'Harbor Olympics', '명중', 'Throw the crate onto the gold circle beside the pocha.', 'Gold medal in putting things down.', 'crate'],
  ['spring', 'Table service', '밥상', 'Place your tray on flat ground. Step onto it.', 'One serving of sky.'],
  ['glide', 'Flying delivery', '날아라', 'Jump or bounce, switch to the umbrella and glide.', 'The seagulls have filed a complaint.'],
  ['tow', 'Side dish', '반찬', 'Hook the crate, clip it to the back of the truck and drive.', 'Your passenger has no seat belt.', 'crate'],
  ['view', 'A little salt air', '바닷바람', 'Walk the dotted path outside Moon Hotteok, end to end.', 'The one place where the radio falls quiet.', 'lookout'],
  ['supper', 'Late-night snack', '야식', 'Bring an order from the pocha to Moon Hotteok.', 'The moon has asked for a microphone.', 'order'],
  ['express', 'Hurry hurry', '빨리빨리', 'Finish the express order before the timer runs out.', 'Still steaming. So are the tyres.', 'order'],
  ['level', 'Steady hands', '살살', 'Deliver the soondae tray at 60% condition or better.', 'Even the mustard stood perfectly still.', 'order'],
  ['return', 'Change of address', '답례', 'Take a box of honey hotteok back to the pocha.', 'For once, the moon picked up the bill.', 'order'],
  ['lap', 'Both sides of the tape', '한 바퀴', 'Pass all six singers in sequence in the truck. Return to the first.', 'The long way home is the best way.'],
  ['star', 'Moon karaoke', '달빛 노래방', 'Give the moon a concert outside Moon Hotteok.', 'Even the tide stayed up for the encore.', 'moon'],
  ['lost', 'Case 404', '분실물', 'Pick up the crate beside Patchwork Pocha.', 'The bread fish finally got a breath of the sea.', 'crate'],
  ['bowling', 'Crate club', '볼링', 'Knock down at least three pins in a round by Moon Hotteok.', 'The pins have requested a transfer.', 'bowl'],
  ['sampler', 'DJ’s sampler', '골라 먹는 재미', 'Fling food with all four bell styles. Swap tapes in the deck.', 'One turntable. Four serving suggestions.'],
  ['race', 'Ready, set, roll!', '김밥 대결', 'Challenge Gimbap from the truck at singer 6. Beat it to the second singer ahead.', 'Turns out the wheel was invented here.', 'roll'],
  ['steam', 'Steamer express', '김이 모락모락', 'Ring at singer 3 or 5. Step out and ride the steam across the hill.', 'Faster than delivery. Slower than takeout.', 'mandu'],
  ['cloud', 'Scallion slalom', '대파 활강', 'Fly through all five rings in a single umbrella ride.', 'A perfectly seasoned landing.', 'cake'],
];
// Keep the short Korean badge (ko) alongside the longer journal title.
// The shop names match the signs painted on the two storefronts.
const koreanEntries = {
  milk: ['바나나 우유 노조', '남쪽 굽잇길에서 종을 울리세요. 우유 다섯 병이 차를 기다려요.', '만장일치로 가결됐습니다! 오늘부터 기사님이 우리 엄마예요.'],
  fish: ['붕어빵 라디오', '서쪽 길에서 팥소 냄새를 따라가 종을 울리세요.', '바다 보이는 방을 달랬더니 종이봉투에 구멍을 뚫어 줬어요.'],
  mandu: ['잠적한 만두', '달밤 호떡에서 남서쪽으로 조금만 가면 만두가 보여요. 옆에서 종을 울리세요.', '찜통 사건 뒤로는 숨죽이고 살아요. 김 샐까 봐요.'],
  kimchi: ['항아리 대소동', '북쪽 고갯마루 장독대에서 종을 울리세요. 너무 가까이 가진 마세요!', '5분만 더 있었으면 전입 신고할 뻔했어요. 목포시 장독대 1번지!'],
  cake: ['매운맛 상담소', '북동쪽 급커브 아래에서 종을 울리세요. 양념은 넉넉히!', '맵냐고요? 어금니 두 개는 아직 감각이 있어요.'],
  roll: ['김밥 순회공연', '동쪽 길, 밤참 분식 위쪽에서 종을 울리세요. 김밥이 굴러가기 전에요!', '브레이크도 커브도 사양할게요. 항구까지 쭉 굴려 줘요!'],
  fling: ['한꺼번에 세 그릇', '종 버튼을 꾹 누르고 간식이 세 개 이상 모이면 손을 떼세요.', '세 분이시죠? 지붕 위로 모실게요.'],
  strike: ['트럭째 포장', '포차 트럭으로 거대한 간식을 들이받으세요.', '빨리 달라고 하셨잖아요.'],
  chain: ['간식 연쇄 충돌', '간식 하나를 날려 다른 간식에 맞히세요.', '더 큰 접시가 필요하겠는데요.'],
  six: ['달리는 뷔페', '간식 여섯 개를 연달아 날려 6콤보를 달성하세요.', '메뉴판이 통째로 가출했어요.'],
  bail: ['몸으로 배달', '시속 10킬로미터가 넘으면 트럭에서 뛰어내렸다가 다시 일어나세요.', '배달 기사 한 명 도착! 살짝 찌그러졌어요.'],
  leap: ['트럭도 뻥!', '트럭을 타고 뻥튀기 점프를 한 뒤 바퀴로 착지하세요.', '트럭 스프링이 면담을 요청했어요.'],
  water: ['깻잎 키우기', '밤참 분식 앞 화분 두 개에 물을 주세요. 물을 줄 땐 움직이지 마세요.', '팬이 두 포기나 생겼어요.'],
  toss: ['항구 올림픽', '밤참 분식 옆 금빛 원 안으로 상자를 던지세요.', '상자 내려놓기 부문 금메달!'],
  spring: ['하늘 한 상', '평평한 곳에 쟁반을 놓고 올라서세요.', '하늘 한 접시 나왔습니다.'],
  glide: ['하늘을 나는 배달부', '우산을 고른 뒤 점프하거나 쟁반을 밟으세요. 공중에서 우산을 펴면 활공해요.', '갈매기들이 영업 방해로 신고했어요.'],
  tow: ['딸려 오는 반찬', '상자에 줄을 걸고 트럭 뒤 견인 고리에 연결한 다음 출발하세요.', '손님, 안전띠를… 아, 상자시구나.'],
  view: ['짭조름한 산책', '달밤 호떡 앞 점선을 따라 끝에서 끝까지 걸으세요.', '여기서만큼은 라디오도 숨을 죽여요.'],
  supper: ['달님의 밤참', '밤참 분식에서 음식을 받아 달밤 호떡으로 배달하세요.', '달님이 벌써 마이크를 찾으시네요.'],
  express: ['식기 전에 도착!', '특급 주문을 고르세요. 컵떡볶이를 받은 뒤 150초 안에 배달하면 돼요.', '떡볶이도 타이어도 김이 모락모락.'],
  level: ['흔들림 없는 배달', '쟁반 상태를 60% 이상으로 유지해 순대를 배달하세요.', '소금 한 톨도 멀미를 안 했대요.'],
  return: ['꿀호떡 답례품', '꿀호떡 한 상자를 밤참 분식으로 가져가세요.', '오늘은 웬일로 달님이 쏘셨네요.'],
  lap: ['테이프 양면 완주', '트럭을 타고 한 방향으로 달리세요. 가수 여섯 명을 지나 첫 가수에게 돌아오면 완주!', '역시 집에 갈 땐 돌아가야 제맛이죠.'],
  star: ['달을 위한 한 곡', '달밤 호떡 앞에서 달님을 위한 공연을 여세요.', '밀물도 앙코르를 다 듣고 돌아갔어요.'],
  lost: ['분실물 사건 404호', '밤참 분식 옆에서 상자를 집어 드세요.', '붕어빵이 드디어 바다 냄새를 맡았어요.'],
  bowling: ['상자 볼링단', '달밤 호떡 옆 볼링장에서 한 판에 핀을 세 개 이상 쓰러뜨리세요.', '볼링 핀들이 단체로 전근을 신청했어요.'],
  sampler: ['디제이 시식회', '테이프를 바꿔 가며 네 가지 종 효과로 한 번씩 간식을 날리세요.', '카세트 하나에 네 가지 맛!'],
  race: ['준비, 땅, 데굴!', '트럭에서 6번 가수 김밥에게 도전하세요. 출발 후 두 번째 가수에게 먼저 도착하면 승리!', '바퀴를 처음 발명한 건 김밥이었군요.'],
  steam: ['김이 모락모락', '3번이나 5번 가수 옆에서 종을 울리세요. 걸어서 다가가 수증기를 타고 언덕을 넘으세요.', '김 빠지기 전에 도착했어요.'],
  cloud: ['대파 활강', '우산으로 활공하며 대파 고리 다섯 개를 한 번에 통과하세요.', '착지까지 간이 딱 맞네요.'],
};
export const STAMPS = entries.map(([id, name, ko, hint, reward, target]) => {
  const [title, clue, line] = koreanEntries[id];
  return {id, get name() { return t(name, title); }, ko,
    get hint() { return t(hint, clue); }, get reward() { return t(reward, line); }, target};
});
export const byId = Object.fromEntries(STAMPS.map(s => [s.id, s]));
export const KEY = 'snack-attack-midnight-v1';
export const SONG_LENGTH = 30;
// A menu can retain a reference to an order while the language changes.
function translatedList(...pairs) {
  const items = [];
  for (const [en, ko] of pairs) {
    Object.defineProperty(items, items.length, {enumerable: true, get: () => t(en, ko)});
  }
  return items;
}
export const ORDERS = {
  supper: translatedList(['Moon supper', '달님의 야식'], ['Deliver spicy tteokbokki. Take the scenic route.', '매콤한 떡볶이를 배달하세요. 경치도 좀 즐기면서요.']),
  express: translatedList(['Express cup', '컵떡볶이 특급 배달'], ['Beat 150 seconds. The clock starts at pickup.', '음식을 받는 순간부터 딱 150초! 식기 전에 배달하세요.']),
  level: translatedList(['Soondae on a tray', '순대 한 쟁반'], ['Hold it level. Even a spilled tray can finish.', '쟁반을 수평으로 유지하세요. 흘려도 배달은 끝낼 수 있어요.']),
  return: translatedList(['Honey for home', '돌아가는 길엔 꿀호떡'], ['Carry honey hotteok from the hill to the harbor.', '언덕 위에서 항구까지 꿀호떡을 배달하세요.']),
};
export const CHAPTERS = translatedList(
  ['First shift', '첫 야간 근무'], ['Something’s fermenting', '뭔가 익어 가는 밤'],
  ['Neighborhood menace', '동네 말썽꾼'], ['After hours', '영업 끝난 뒤'],
  ['Feed the moon', '달님, 밥 드세요!'], ['Encore', '앙코르']);
const range = (value, fallback, max) => Number.isFinite(value) && value >= 0 && value <= max ? value : fallback;
const fresh = () => ({started: false, stamps: [], recipes:[], paint:'house', checkpoint: 'mokpo-pickup', job: 'supper', carried: false, quality: 100, lost: 0, shoal:0, spa:0,
  stats: {combo: 0, lap: 0, express: 0, score: 0, sales: 0, airtime: 0, bowling: 0, lead:0, tiger:0}});
const own = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);

export class Night {
  constructor(storage, onChange = () => {}, reduced = false, performanceDefault = false) {
    this.storage = storage;
    this.onChange = onChange;
    this.canSave = !!storage;
    // Keep the exact bytes, including a corrupt or pre-migration save. A
    // normalized re-encoding can differ even when nobody else has saved.
    this.saveRaw = null;
    this.stale = false;
    let data = {};
    try {
      this.saveRaw = storage?.getItem(KEY) ?? null;
      data = JSON.parse(this.saveRaw) || {};
    }
    catch { this.canSave = false; }
    this.run = fresh();
    const {run, stats} = {run: data.run, stats: data.run?.stats};
    if (run?.started === true && Array.isArray(run.stamps)) {
      this.run.started = true;
      if(Array.isArray(run.recipes)) this.run.recipes=[...new Set(run.recipes.filter(k=>own(RECIPES,k)))];
      this.run.stamps = [...new Set(run.stamps.filter(id => own(byId, id)))];
      if (this.canPaint(run.paint)) this.run.paint=run.paint;
      this.run.lost = this.has('lost') ? 5 : Number.isInteger(run.lost) ? range(run.lost,0,4) : 0;
      this.run.shoal=Number.isInteger(run.shoal)?range(run.shoal,0,32):0;
      if(Number.isInteger(run.spa) && run.spa>=0 && run.spa<=7)this.run.spa=run.spa;
      for (const k in this.run.stats) this.run.stats[k] = range(stats?.[k], 0, 1e8);
      if(!Number.isInteger(this.run.stats.tiger) || this.run.stats.tiger>12)this.run.stats.tiger=0;
      if (run.checkpoint === 'mokpo-upper') this.run.checkpoint = run.checkpoint;
      if (run.job === null || own(ORDERS, run.job)) this.run.job = run.job;
      this.run.carried = !!this.run.job && this.run.job !== 'express' && run.carried === true;
      this.run.quality = this.run.carried ? range(run.quality, 100, 100) : 100;
    }
    const p = data.preferences || {};
    this.preferences = {
      music: range(p.music, .46, 1), effects: range(p.effects, .7, 1),
      reduced: typeof p.reduced === 'boolean' ? p.reduced : reduced,
      low: typeof p.low === 'boolean' ? p.low : performanceDefault,
      wet: !!p.wet, muted: !!p.muted, angle: Math.floor(range(p.angle, 1, 2)),
      sensitivity: Math.max(.25,range(p.sensitivity,1,2)), invert: !!p.invert, center:p.center!==false,
      assist: !!p.assist, directions:p.directions!==false, korean:p.korean===true, rabbit:p.rabbit!==false,
      rumble:typeof p.rumble==='boolean'?p.rumble:!reduced,
      tiger:p.tiger!==false,
      fish:p.fish!==false,
      towel:p.towel!==false,
    };
  }
  markStale(cleared) {
    if (this.stale) return;
    this.stale = true;
    this.canSave = false;
    this.onStale?.(cleared);
  }
  // The storage event can arrive after a click, a queued save or pagehide.
  // Never write if we could not read, or if another tab changed the slot.
  checkSave() {
    if (this.stale || !this.storage) return false;
    let raw;
    try { raw = this.storage.getItem(KEY) ?? null; }
    catch { this.canSave = false; return false; }
    if (raw !== this.saveRaw) this.markStale(raw === null);
    return !this.stale;
  }
  save() {
    if (this.stale || !this.storage) return;
    try {
      const raw = JSON.stringify({run: this.run, preferences: this.preferences});
      if (!this.checkSave()) return;
      // Most pagehide saves are unchanged. Don't issue a redundant write
      // that could race an active tab during navigation.
      if (raw !== this.saveRaw) this.storage.setItem(KEY, raw);
      this.saveRaw = raw;
      this.canSave = true;
    } catch { this.canSave = false; }
  }
  start() { this.run.started = true; this.save(); }
  newGame() {
    this.checkSave();
    if (this.stale) return;
    this.run = fresh();
    this.start();
  }
  has(id) { return this.run.stamps.includes(id); }
  canPaint(id) { return id==='house' || (this.has(id) && (id==='star' || SINGERS.some(s=>s.id===id))); }
  sample(style) {
    if(!own(RECIPES,style) || this.run.recipes.includes(style)) return;
    this.run.recipes.push(style);
    if(this.run.recipes.length===Object.keys(RECIPES).length)this.stamp('sampler');
    else this.save();
  }
  get count() { return this.run.stamps.length; }
  get complete() { return this.count===STAMPS.length; }
  get rabbit() { return this.complete && this.preferences.rabbit; }
  get singers() { return SINGERS.filter(s => this.has(s.id)).length; }
  get unlocked() { return this.count >= 2; }
  get ready() { return this.has('supper') && this.singers >= 3 && this.count >= 6; }
  get chapter() {
    if (this.has('star')) return 5;
    if (this.ready) return 4;
    if (this.singers >= 3 || this.has('supper')) return 3;
    if (this.unlocked) return 2;
    return this.run.carried || this.count ? 1 : 0;
  }
  stamp(id) {
    if (!own(byId, id) || this.has(id)) return false;
    const chapter = this.chapter;
    this.run.stamps.push(id);
    this.save();
    this.onChange(byId[id], this.chapter !== chapter);
    return true;
  }
  record(key, value) {
    if (!own(this.run.stats, key) || !Number.isFinite(value) || value <= 0) return;
    const old = this.run.stats[key];
    if (old && (['express','lap'].includes(key) ? old <= value : old >= value)) return;
    this.run.stats[key] = value;
    this.save();
  }
  sold(job, result) {
    this.run.stats.sales++;
    this.run.carried = false;
    this.run.quality = 100;
    this.run.checkpoint = job === 'return' ? 'mokpo-pickup' : 'mokpo-upper';
    this.run.job = null;
    if (job === 'return') this.stamp('return');
    else this.stamp('supper');
    if (job === 'express' && result.timedResultEligible && result.elapsed <= 150) {
      this.record('express', result.elapsed);
      this.stamp('express');
    }
    if (job === 'level' && result.condition >= .6) this.stamp('level');
    this.save();
  }
}

// Pass any singer to start. Turning around or skipping a gate starts a new
// attempt. A recovery or abandoned truck invalidates the current lap.
export class Circuit {
  constructor() { this.reset(); }
  reset() { this.last = -1; this.gates = this.dir = this.seconds = 0; }
  step(dt, gate, driving) {
    if (!driving) { this.reset(); return; }
    if (this.gates) this.seconds += dt;
    if (gate < 0 || gate === this.last) return;
    const n = SINGERS.length;
    const step = (gate - this.last + n) % n;
    const dir = step === 1 ? 1 : step === n - 1 ? -1 : 0;
    if (!this.gates || !dir || (this.dir && this.dir !== dir)) {
      this.gates = 1;
      this.dir = this.seconds = 0;
    } else {
      this.dir = dir;
      this.gates++;
    }
    this.last = gate;
    if (this.gates <= n) return;
    const time = this.seconds;
    this.gates = 1;
    this.seconds = 0;
    return time;
  }
}

// A five-note call and response. Time runs on the same paused transport as
// gameplay. Input is scored once per cue, even if a key auto-repeats.
export const MELODY = [0,2,1,0,4, 2,3,4,3,2, 1,0,2,4,3, 4,3,2,1,0];
export class Karaoke {
  constructor() {
    this.time = 0; this.hits = 0; this.streak = 0; this.score = 0; this.cooldown = 0; this.assisted=false;
    this.notes = MELODY.map((note, i) => ({note, at: 3 + i * 1.2 + Math.floor(i / 5) * .8}));
  }
  update(dt) {
    this.time += dt; this.cooldown = Math.max(0, this.cooldown - dt);
    for (const n of this.notes) if (n.result == null && n.at < this.time - .38) {
      n.result = 'miss'; this.streak = 0;
    }
    return this.time >= SONG_LENGTH;
  }
  ring(assist = false) {
    if (this.cooldown > 0) return null;
    this.cooldown = .22;
    const n = this.notes.find(n => n.result == null && Math.abs(n.at - this.time) <= .38);
    if (!n) return null;
    this.streak++; this.hits++;
    this.assisted ||= assist;
    n.result = Math.abs(n.at - this.time) <= .15 || assist ? 'perfect' : 'good';
    this.score += (n.result === 'perfect' ? 100 : 60) + 5 * Math.min(10, this.streak - 1);
    return n;
  }
}
