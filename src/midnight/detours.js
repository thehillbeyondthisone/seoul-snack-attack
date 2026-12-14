import {t} from './language.js';
import './detours.css';

// Two-colour stock, printed over with the same plum ink as the map.
// Keep the artwork independent of font and emoji support.
const splash='<path d="M6 63q8 6 15 0t15 0t15 0t15 0t15 0t13 0" fill="none" stroke="#fff9df" stroke-width="5"/>';
const reflect=art=>art+'<g transform="translate(100) scale(-1 1)">'+art+'</g>';
const drawings={
  shoal:`<path d="M8 28Q1 22 5 18Q9 16 12 26M17 20Q11 10 17 9Q20 10 20 18" fill="#fff9df" stroke="none"/>
    <g transform="rotate(9 49 36)">
      <path fill="#ee742e" d="M29 23Q33 3 61 12L55 23M31 48L51 66L61 48"/>
      <path fill="#ffb433" d="M64 36Q83 15 96 14L90 35L96 56Q81 53 64 36Z"/>
      <path fill="#ffd56b" d="M9 37C11 14 49 3 77 36C61 60 21 71 9 37Z"/>
      <path fill="#ffab2d" stroke="none" d="M12 41Q50 55 72 34L74 36Q42 75 12 41Z"/>
      <path fill="none" stroke="#bc4e20" d="M38 21Q56 37 38 53M49 26q10 5 2 10q9 4-1 10M60 32q7 4 0 9M83 32l4-6M83 39l4 6"/>
      <path d="M10 39q8 4 12-1" fill="none"/>
      <circle cx="27" cy="31" r="6"/><circle cx="25" cy="29" r="2.5" fill="white" stroke="none"/>
      <ellipse cx="31" cy="42" rx="6" ry="4" fill="#fc6450" stroke="none"/>
    </g>`+splash,
  bus:`<path d="M17 40Q21 14 49 14T83 40" fill="#ff625f"/>
    ${reflect(`<path d="M24 57Q5 58 6 41Q8 34 14 38" stroke-width="14" fill="none"/>
      <path d="M24 57Q5 58 6 41Q8 34 14 38" stroke-width="8" stroke="#ff625f" fill="none"/>
      <path d="M7 46h.1M11 53h.1" stroke="#fff2d5" stroke-width="4"/>`)}
    <rect x="18" y="25" width="64" height="42" rx="11" fill="#03b7a0"/>
    <rect x="22" y="29" width="56" height="22" rx="8" fill="#374975" stroke="#fff0bf" stroke-width="2"/>
    ${reflect(`<path d="M27 38L45 36Q37 55 27 38" fill="white" stroke-width="2.5"/>
      <circle cx="36" cy="40" r="2"/><circle cx="27" cy="58" r="4" fill="#ffdf58" stroke-width="2"/>`)}
    <ellipse cx="50" cy="55" rx="10" ry="9" fill="#ff7b69"/>
    <ellipse cx="50" cy="55" rx="4" ry="3"/>
    <g transform="rotate(-8 50 15)">
      <path d="M34 21C9 2 90 1 65 21Z" fill="#fff8e2"/>
      <path d="M34 18h32v6H34Z" fill="#ffcc3e"/><ellipse cx="50" cy="25" rx="18" ry="2"/>
      <circle cx="50" cy="16" r="6" fill="#ffcc3e" stroke-width="2"/>
    </g>`,
  sauna:`<path d="M47 13Q27 12 23 46Q23 68 50 68T77 46Q73 11 47 13Z" fill="#ffb761"/>
    <path d="M20 29Q20 5 50 6T80 29Q44 22 20 29" fill="#ffc0ce"/>
    <path d="M33 17Q50 12 68 17" fill="none" stroke="#fff2d5"/>
    ${reflect(`<circle cx="21" cy="25" r="15" fill="#ff96b3"/>
      <path d="M20 26q4-5 6 0q-1 10-11 4q-8-8 3-14q11-5 16 8" fill="none" stroke="#a32453" stroke-width="3"/>
      <ellipse cx="40" cy="40" rx="3" ry="5"/><circle cx="39" cy="38" r="1.8" stroke="none" fill="white"/>
      <ellipse cx="32" cy="48" rx="6" ry="4" stroke="none" fill="#ff5c4f"/>
      <path d="M12 54l6 2M16 45l3 4" stroke="#fff8e2" stroke-width="4"/>`)}
    <path d="M45 48q5 6 10 0" fill="none"/>`+splash,
};

export function detours({shoal,sauna},guide) {
  const current=guide.trackingFish?'shoal':guide.pinned?.id;
  function ticket(id,name,call,number) {
    return `<button type="button" class="detour" data-pin="${id}"${current===id?' aria-current="location"':''}>
      <span class="stub"><span>${number}</span>
        <svg viewBox="0 0 100 74" fill="currentColor" stroke="currentColor" stroke-width="3.6"
          stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${drawings[id]}</svg>
      </span>
      <strong>${name}</strong><small>${call}</small></button>`;
  }
  const buns=shoal?.complete?t('Ride the tide','갯벌 한 바퀴'):shoal?.count===5?t('Meet singer 2','2번 가수 만나기'):t('Rescue buns','붕어빵 구조');
  return `<div class="detours" role="group" aria-label="${t('Detours','샛길 여행')}">
    ${ticket('shoal',t('Tidal flats','갯벌'),buns,shoal?.complete?'✓':(shoal?.count||0)+'/5')}
    ${ticket('bus',t('Last Octobus','낙지 막차'),t('Find a stop','정류장 찾기'),'08')}
    ${ticket('sauna',t('Salt Sauna','소금찜질방'),sauna?.complete?t('Play again','다시 도전'):t('Chill the eggs','달걀 식히기'),sauna?.complete?'✓':(sauna?.count||0)+'/3')}
  </div>`;
}
