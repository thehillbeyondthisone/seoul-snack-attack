import {sticker} from './characters.js';
import {SINGERS} from './night.js';
import {t,isKorean} from './language.js';

// Four phrases, one syllable per note. A space is a word boundary, never a
// rest. Use the same clock as the music and scoring, even after tab switches.
const lines=[
  ['달아 입 벌려','Open wide, Moon!'],
  ['떡볶이 간다','Here comes the tteokbokki!'],
  ['별은 깨소금','A sprinkle of sesame stars'],
  ['한입에 꿀꺽','Down in one gulp!'],
];
export const syllables=lines.flatMap(([words])=>[...words.replaceAll(' ','')]);

export function createChoir(night) {
  const stage=document.getElementById('chorus');
  const words=document.getElementById('words'), gloss=document.getElementById('gloss');
  let line=-1,players=[], letters=[],lang;
  function start() {
    const cast=SINGERS.filter(s=>night.has(s.id));
    stage.querySelectorAll('.vocalist').forEach(el=>el.remove());
    players=cast.map((s,i)=>{
      const singer=document.createElement('span');
      singer.className='vocalist';
      singer.innerHTML=sticker(s.id,false)+sticker(s.id,true);
      stage.querySelector(i%2?'.right':'.left').append(singer);
      return singer;
    });
    line=-1;
  }
  function update(k) {
    const i=Math.min(3,Math.floor(Math.max(0,k.time-1.75)/6.8));
    if(line!==i || lang!==isKorean()) {
      line=i;lang=isKorean();
      words.replaceChildren();
      letters=[];
      for(const word of lines[i][0].split(' ')) {
        const unit=document.createElement('span');
        for(const syllable of word) {
          const el=document.createElement('b');
          el.textContent=syllable;
          unit.append(el);letters.push(el);
        }
        words.append(unit);
      }
      gloss.textContent=t(lines[i][1], '달 한 입  ·  DJ 달과 심야 합창단');
    }
    const first=i*5;
    const start=k.notes[first].at;
    const beat=Math.max(0,Math.min(4,Math.floor((k.time-start+.15)/1.2)));
    const now=first+beat;
    for(let j=0;j<5;j++) {
      const n=k.notes[first+j], state=n.result || (j===beat?'next':'');
      if(letters[j].className!==state)letters[j].className=state;
    }
    const lead=now%players.length;
    const hit=k.notes[now].result;
    const pulse=night.preferences.reduced?0:Math.exp(-6*Math.abs(k.time-k.notes[now].at));
    for(let j=0;j<players.length;j++) {
      const el=players[j], solo=j===lead;
      el.classList.toggle('singing',solo || (beat===4 && hit==='perfect'));
      if(night.preferences.reduced)el.style.transform='none';
      else {
        const bounce=4*Math.sin(k.time*5.236+j*.85) - pulse*(solo?17:6);
        el.style.transform=`translateY(${bounce}px) rotate(${(j%2?1:-1)*(5+9*pulse)}deg) scale(${solo?1.16:1})`;
      }
    }
  }
  return {start,update};
}
