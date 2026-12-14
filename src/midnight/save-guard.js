import {KEY,STAMPS} from './night.js';
import {downloadBackup} from './backup.js';
import {sticker} from './characters.js';
import {t} from './language.js';
import './save-guard.css';

function showConflict(night,cleared) {
  const dialog=document.createElement('dialog');
  dialog.id='save-conflict';
  dialog.setAttribute('aria-labelledby','save-heading');
  dialog.setAttribute('aria-describedby','save-info');
  const started=night.run.started;
  const reason=cleared
    ? t('The save was cleared in another tab. Reload to return to the title screen.',
      '다른 탭에서 저장 기록을 지웠어요. 새로고침하면 시작 화면으로 돌아가요.')
    : t('Another tab saved a change. This tab is paused so it won’t overwrite the latest save.',
      '다른 탭에서 기록을 저장했어요. 최신 기록을 덮어쓰지 않도록 이 탭을 잠시 멈췄어요.');
  dialog.innerHTML=`
    <header>${sticker('moon',true)} ${t('DJ DAL  /  SHIFT PAUSED','DJ 달  /  근무 일시 정지')}</header>
    <section>
      <h2 id="save-heading" tabindex="-1" autofocus>${cleared?t('Save cleared','저장 기록이 삭제됐어요'):t('Save changed','저장 기록이 바뀌었어요')}</h2>
      <p id="save-info">${reason}${started?t(' Download a copy to keep this shift before reloading.',
        ' 이 탭의 배달 기록을 보관하려면 새로고침 전에 파일로 저장하세요.'):''}</p>
      ${started?`<p class="save-count">${t(`This tab · ${night.count}/${STAMPS.length} stamps`,`이 탭 · 도장 ${night.count}/${STAMPS.length}`)}</p>`:''}
      <footer>
        ${started?`<button type="button" data-save-copy>${t('Download copy','이 기록 파일로 저장')}</button>`:''}
        <button type="button" data-save-reload>${cleared?t('Reload title','시작 화면으로'):t('Reload latest save','최신 기록 불러오기')}</button>
      </footer>
      <p role="status"></p>
    </section>`;
  dialog.oncancel=e=>e.preventDefault();
  dialog.onclick=e=>e.stopPropagation();
  if(started)dialog.querySelector('[data-save-copy]').onclick=()=>{
    dialog.querySelector('[role=status]').textContent=downloadBackup(night);
  };
  dialog.querySelector('[data-save-reload]').onclick=()=>location.reload();
  document.body.append(dialog);
  dialog.showModal();
}

// This tab keeps its in-memory shift for export. Only an explicit reload
// can rejoin the game, even if another tab later restores the exact bytes.
export function installSaveGuard({night,radio,suspend}) {
  if(!night.storage)return;
  const silence=()=>{
    radio.music.pause();
    radio.song(null,true);
    const ctx=radio.music.ctx;
    if(ctx && ctx.state!=='closed')ctx.suspend().catch(()=>{});
  };
  night.onStale=cleared=>{
    // Finish the current action before freezing input and the audio graph.
    queueMicrotask(()=>{
      if(radio.deck.isOpen())radio.deck.close();
      suspend();
      silence();
      showConflict(night,cleared);
    });
  };
  // Register before photo mode's capture listeners. Native dialog buttons
  // keep their default keyboard and touch actions without waking the game.
  for(const type of ['keydown','keyup','pointerdown','touchstart']) {
    window.addEventListener(type,e=>{
      if(!night.stale)return;
      e.stopImmediatePropagation();
      if(e.repeat && (e.key==='Enter' || e.code==='Space'))e.preventDefault();
    },true);
  }
  window.addEventListener('storage',e=>{
    if(e.storageArea===night.storage && (e.key===KEY || e.key===null))night.checkSave();
  });
  window.addEventListener('pageshow',()=>night.checkSave());
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    night.checkSave();
    // The radio may have remembered a playing tape when the tab was hidden.
    if(night.stale)silence();
  });
  // Another tab may have saved while this tab loaded the market.
  if(night.stale)night.onStale(false);
  else night.checkSave();
}
