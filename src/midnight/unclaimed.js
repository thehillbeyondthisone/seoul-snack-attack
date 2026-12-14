// Department of Unclaimed Snacks • Case 404 • The fish that mailed itself.
// The souvenir is a story flag. No second parcel takes the courier's hands,
// replaces a paid order, changes a deadline or consumes an interaction.
import { byId } from './night.js';
import { t } from './language.js';

const slips = [
  {
    target:'crate',
    get title() {return t('Unclaimed mail', '주인 없는 소포');},
    get clue() {return t('Pick up the crate beside Patchwork Pocha.', '밤참 분식 옆 상자를 집으세요.');},
  },
  {
    target:'crate', sender:'moon',
    get title() {return t('Fragile postage', '취급 주의');},
    get clue() {return t('Throw the crate onto the gold circle by the pocha.', '밤참 분식 옆 금빛 원 안으로 상자를 던지세요.');},
    get line() {return t('Case 404. The label says “TO THE SEA. DO NOT GET WET.” Try the gold postal scale.',
      '사건 번호 404. 송장에 “바다로 보내 주세요. 물에 젖으면 안 돼요”라고 적혀 있네. 금빛 저울에 올려 볼까?');},
  },
  {
    target:'fish', sender:'moon',
    get title() {return t('Return address', '보낸 사람');},
    get clue() {return t('Leave the crate. Ring the bell at Bungeoppang FM.', `상자는 두고 ${byId.fish.name}에서 종을 울리세요.`);},
    get line() {return t('Postage paid in red bean paste. The return address is a radio frequency.',
      '우편 요금은 팥소로 냈대. 보낸 사람 주소가… 라디오 주파수잖아?');},
  },
  {
    target:'lookout', sender:'fish',
    get title() {return t('A breath of Mokpo', '목포 한 모금');},
    get clue() {return t('Jump and open your umbrella midway along the dotted harbor walk.',
      '점선으로 표시된 항구 산책로 한가운데서 점프한 뒤 우산을 펴세요.');},
    get line() {return t('I’ve been a fish my whole life. Never smelled the sea. Could you catch a little in your umbrella?',
      '평생 붕어로 살았는데 바다 냄새를 한 번도 못 맡아 봤어요. 우산에 조금만 담아다 줄래요?');},
  },
  {
    target:'fish', sender:'moon',
    get title() {return t('Air mail', '항공 우편');},
    get clue() {return t('Ring at Bungeoppang FM again to deliver the breeze.', `${byId.fish.name}에서 다시 종을 울려 바닷바람을 전하세요.`);},
    get line() {return t('One sea breeze, wrapped to go. Keep your thumb on it. No, the other thumb.',
      '바닷바람 하나 포장됐습니다! 새지 않게 엄지로 꾹 눌러. 아니, 반대쪽 엄지!');},
  },
  {
    target:null, sender:'fish',
    get title() {return t('Signed for', '배달 완료');},
    get clue() {return t('The bread fish finally got a breath of the sea.', '붕어빵이 드디어 바다 냄새를 맡았어요.');},
    get line() {return t('Salt. Kelp. A little diesel. So that’s home.', '소금 냄새. 다시마 냄새. 살짝 기름 냄새도… 이게 고향 냄새군요.');},
  },
].map((slip, stage) => Object.freeze(Object.assign(slip, {
  stage, active: stage > 0 && stage < 5, done: stage === 5,
})));

export function createUnclaimed({night, player, activities, gear, say, notice}) {
  const crate = activities.placements[0].handle;
  const pier = activities.layout.lookout.view;
  // Landings are session-local. A saved case can resume after a fresh boot,
  // but a landing which preceded the label must never count for this case.
  let baseline = activities.snapshot().landings;
  function snapshot() {
    const n = night.run.lost;
    if (night.has('lost')) return slips[5];
    return slips[Number.isInteger(n) && n >= 0 && n <= 4 ? n : 0];
  }
  function advance(stage) {
    const slip = slips[stage];
    night.run.lost = stage;
    if (slip.done) night.stamp('lost');
    else night.save();
    say(slip.sender, slip.line);
    notice('404 · ' + slip.title);
    return true;
  }
  function update() {
    if (activities.paused) return false;
    switch (snapshot().stage) {
      case 0:
        if (player.mode === 'onFoot' && player.heldProp === crate) {
          baseline = activities.snapshot().landings;
          return advance(1);
        }
        break;
      case 1:
        if (activities.snapshot().landings > baseline) return advance(2);
        break;
      case 3:
        if (player.mode === 'onFoot' && !player.grounded && !player.isStunting
          && gear.umbrella.open && player.position.distanceToSquared(pier) <= 8 ** 2) return advance(4);
        break;
    }
    return false;
  }
  // The neighborhood resolves range and singer identity on each real bell
  // discharge. A familiar voice can still answer a letter after its first stamp.
  function ring(id) {
    if (activities.paused || id !== 'fish') return false;
    const {stage} = snapshot();
    return (stage === 2 || stage === 4) && advance(stage + 1);
  }
  return {update, ring, snapshot};
}
