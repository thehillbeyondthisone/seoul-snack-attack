import {SIGNS,createSignPaint} from './sign-paint.js';
import {signStudio} from './sign-studio.js';
import {sticker} from './characters.js';
import {byId} from './night.js';
import {t} from './language.js';
import './sign-shop.css';

const lock='<svg viewBox="0 0 16 18" aria-hidden="true"><path d="M2 8h12v9H2z" fill="currentColor"/><path d="M4 10V6a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>';
export function createSignShop(r) {
  const {night,truck,input,radio}=r;
  const paint=createSignPaint(truck);
  const restore=()=>paint(night.run.paint);
  restore();
  let studio,choice,buttons,confirm,back;
  function open(page,leave) {
    page.innerHTML=`<div class="sign-spin">
      <div class="sign-logo"><b>목포 간판집</b><span>${t('SIGN SHOP','야식 배달 전문')}</span></div>
      <div class="sign-drag" aria-hidden="true"></div>
      <p>↔ &nbsp; ${input.touch.enabled?t('Drag to turn','밀어서 돌리기'):
        t('Drag, A / D or LB / RB to turn','드래그, A / D 또는 LB / RB로 돌리기')}</p>
      </div>
      <section class="sign-sheet">
        <div class="sign-title"><b>${t('Truck paint','트럭 도색')}</b>
        <span>${SIGNS.filter(s=>night.canPaint(s.id)).length} / ${SIGNS.length}</span></div>
        <div class="sign-grid">${SIGNS.map(s=>`<button type="button" data-paint="${s.id}" style="--body:${s.body};--skirt:${s.skirt};--roof:${s.roof}"
          aria-label="${t(s.call,s.name)}${night.canPaint(s.id)?'':t(' · Locked',' · 잠김')}">
          ${sticker(s.icon,s.id!=='house')}${night.canPaint(s.id)?'':'<i>'+lock+'</i>'}
          ${night.run.paint===s.id?'<strong>✓</strong>':''}</button>`).join('')}
        </div>
        <div class="sign-quote" aria-live="polite">
          <span></span><h2></h2><p></p>
        </div>
        <div class="sign-actions">
          <button data-shop="apply" class="primary">${t('Paint truck','도색하기')}</button>
          <button data-shop="back">${t('Back','뒤로')}</button>
        </div>
      </section>`;
    studio??=signStudio(r);
    studio.attach(page.querySelector('.sign-drag'));
    buttons=[...page.querySelectorAll('[data-paint]')];
    confirm=page.querySelector('[data-shop=apply]');
    back=page.querySelector('[data-shop=back]');
    const quote=page.querySelector('.sign-quote');
    choice=null;
    function preview(s) {
      if(choice===s)return;
      if(choice)radio.sound('page');
      choice=s;paint(s.id);
      const owned=night.canPaint(s.id),equipped=night.run.paint===s.id;
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(s.id===b.dataset.paint)));
      quote.querySelector('span').textContent=t(s.name,s.call.toUpperCase());
      quote.querySelector('h2').textContent=t(s.call,s.name);
      quote.querySelector('p').textContent=equipped?t('On your truck','현재 도색'):
        s.id==='house'?t('Bori’s original colors','보리의 첫 포차'):
        owned?t('Signed by ','간판 장인 · ')+(s.id==='star'?t('DJ Dal','디제이 달'):byId[s.id].name):
        s.id==='star'?t('Sing for DJ Dal at Moon Hotteok.','달밤 호떡에서 달님을 위해 노래하세요.'):
        t('Ring for singer '+Number(s.number)+' · '+byId[s.id].name,s.number+'번 가수 '+byId[s.id].ko+' 앞에서 종을 울리세요.');
      confirm.disabled=!owned||equipped;
      confirm.textContent=owned?t('Paint truck','도색하기'):t('Locked','잠김');
    }
    buttons.forEach((el,i)=>{
      el.onfocus=el.onclick=()=>preview(SIGNS[i]);
    });
    confirm.onclick=()=>{
      if(!night.canPaint(choice.id))return;
      night.run.paint=choice.id;night.save();
      radio.sound('stamp');leave();
    };
    back.onclick=leave;
    const current=buttons.findIndex(b=>b.dataset.paint===night.run.paint);
    preview(SIGNS[current]);buttons[current].focus({preventScroll:true});
  }
  function controls(){
    const edge=(key,num)=>input.edge.has(key)||input.gamepadEdge.has(num);
    const step=edge('ArrowRight',15)?1:edge('ArrowLeft',14)?-1:0;
    const row=edge('ArrowDown',13)?1:edge('ArrowUp',12)?-1:0;
    const focused=document.activeElement,i=buttons.indexOf(focused);
    let next;
    if(i>=0 && step)next=buttons[(i+step+8)%8];
    else if(i>=0 && row)next=buttons[i+row*4] || (confirm.disabled?back:confirm);
    else if(step)next=focused===back&&!confirm.disabled?confirm:back;
    else if(row)next=buttons[SIGNS.indexOf(choice)];
    if(next)next.focus();
    else if(input.gamepadEdge.has(0)||input.edge.has('Space')||input.gamepadEdge.has(9)){
      if(i>=0 && !confirm.disabled)confirm.focus();
      else if(focused===back||focused===confirm)focused.click();
    }
  }
  return {open,restore,controls,draw:dt=>studio.draw(dt),close(){
    restore();studio.detach();buttons=back=confirm=choice=null;
  }};
}
