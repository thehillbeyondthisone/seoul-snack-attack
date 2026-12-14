import {Night, KEY, STAMPS, CHAPTERS} from './night.js';
import {t} from './language.js';

// The file contains no browser settings, tape selection or other storage.
const format='midnight-delivery', version=1, maxBytes=16*1024;
export function encodeBackup(night) {
  if(!night.run.started)throw Error('No shift');
  return JSON.stringify({format,version,run:night.run},null,2);
}

export function downloadBackup(night) {
  try {
    const blob=new Blob([encodeBackup(night)],{type:'application/json'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='midnight-delivery.json';
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    link.click();
    return t('Keep the JSON file to restore this shift later.','나중에 복원할 수 있도록 JSON 파일을 보관해 주세요.');
  } catch {
    return t('Couldn’t download the file. Check your browser settings.','파일을 저장하지 못했어요. 브라우저 설정을 확인해 주세요.');
  }
}

// Compare against the shape produced by the game's save reader. Reject
// missing keys, unknown fields, duplicates and anything it would coerce.
function matches(value,expected) {
  if(Array.isArray(expected))return Array.isArray(value) && value.length===expected.length &&
    expected.every((id,i)=>value[i]===id);
  if(expected===null || typeof expected!=='object')return value===expected;
  const keys=Object.keys(expected);
  return !!value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).length===keys.length && keys.every(k=>Object.hasOwn(value,k) && matches(value[k],expected[k]));
}
export function readBackup(text) {
  if(typeof text!=='string' || text.length>maxBytes)throw Error('Invalid file size');
  const data=JSON.parse(text);
  // Keep early v1 files working. A pre-sign-shop truck has its original
  // livery. Strict comparison still rejects locked and unknown designs.
  if(data?.run && typeof data.run==='object') {
    if(!Object.hasOwn(data.run,'shoal'))data.run.shoal=0;
    if(!Object.hasOwn(data.run,'spa'))data.run.spa=0;
    if(!Object.hasOwn(data.run,'paint'))data.run.paint='house';
  }
  if(data?.run?.stats && typeof data.run.stats==='object' && !Object.hasOwn(data.run.stats,'tiger'))
    data.run.stats.tiger=0;
  const incoming=new Night({getItem:()=>text});
  const {run}=incoming, s=run.stats;
  if(!run.started || !matches(data,{format,version,run}) ||
    ![s.combo,s.bowling,s.score,s.sales].every(Number.isInteger) || s.bowling>6 || s.express>150)
    throw Error('Invalid shift');
  return incoming;
}

// Keep the old run in memory until the single profile write is verified.
// On reload the game's pagehide handler saves whichever run is in memory.
export function restoreBackup(night,incoming) {
  const store=night.storage;
  const next=JSON.stringify({run:incoming.run,preferences:night.preferences});
  if(!night.checkSave())throw Error('Save unavailable');
  const prior=night.saveRaw;
  let written=false;
  try {
    store.setItem(KEY,next);
    written=true;
    if(store.getItem(KEY)!==next)throw Error('Save verification failed');
  } catch(error) {
    // Standard storage writes are atomic. Also handle a partial or
    // unreadable write from a nonstandard storage provider. Never undo
    // a concurrent shift, settings update or deletion during verification.
    let current;
    try { current=store.getItem(KEY); } catch { /* restore below */ }
    if(current!==prior && current!==next && current!==undefined) {
      let other;
      try { other=JSON.parse(current); } catch { /* incomplete write */ }
      if(current===null || other?.run || other?.preferences)night.markStale(current===null);
    }
    if(!night.stale && current!==prior && (written || current===next)) {
      if(prior===null)store.removeItem(KEY);
      else store.setItem(KEY,prior);
    }
    throw error;
  }
  night.saveRaw=next;
  night.run=incoming.run;
  night.canSave=true;
}

export function backupPage(night) {
  return `<section data-backup-panel aria-labelledby="backup-title">
    <h3 id="backup-title">${t('Progress backup','진행 기록 백업')}</h3>
    <div data-backup-actions>
      <p class="fine">${t('Move your shift to another browser with a JSON file. Settings stay on this device.',
        'JSON 파일로 다른 브라우저에 배달 기록을 옮겨 보세요. 설정은 이 기기에 남아요.')}</p>
      <div class="actions">
        <button type="button" data-backup="export" ${night.run.started?'':'disabled'}>${t('Save backup','파일로 저장')}</button>
        <button type="button" data-backup="import" ${night.storage?'':'disabled'}>${t('Load backup','파일 불러오기')}</button>
        <input type="file" accept=".json,application/json" data-backup-file hidden>
      </div>
    </div>
    <div data-backup-review hidden role="group" aria-labelledby="backup-prompt">
      <p id="backup-prompt"></p>
      <div class="goals" data-backup-summary></div>
      <p class="fine">${t('The game will reload with your current settings.','현재 설정을 유지한 채 게임을 다시 불러와요.')}</p>
      <div class="actions">
        <button type="button" data-backup="cancel">${t('Cancel','취소')}</button>
        <button type="button" data-backup="restore">${night.run.started?t('Replace my shift','기록 덮어쓰기'):t('Restore shift','기록 복원')}</button>
      </div>
    </div>
    <p role="status" class="fine" data-backup-status>${night.storage?'':t('Enable browser storage to load a backup.','백업을 불러오려면 브라우저 저장소를 허용해 주세요.')}</p>
  </section>`;
}

export function bindBackup(night,root) {
  const panel=root.querySelector('[data-backup-panel]');
  if(!panel)return;
  const find=selector=>panel.querySelector(selector);
  const button=id=>find('[data-backup='+id+']');
  const picker=find('[data-backup-file]'),status=find('[data-backup-status]');
  const actions=find('[data-backup-actions]'),review=find('[data-backup-review]');
  let incoming;
  const reveal=()=>{root.scrollTop=root.scrollHeight;};
  panel.addEventListener('keydown',e=>{
    if(e.repeat && e.key==='Enter')e.preventDefault();
  });
  const back=(message='')=>{
    incoming=null;
    review.hidden=true; actions.hidden=false;
    status.textContent=message;
    button('import').focus();
    reveal();
  };
  button('export').onclick=()=>{
    status.textContent=downloadBackup(night);
    reveal();
  };
  button('import').onclick=()=>{
    if(navigator.userActivation && !navigator.userActivation.isActive){
      back(t('Click Load backup or press Enter to choose a file.','파일 불러오기를 클릭하거나 Enter 키를 눌러 파일을 고르세요.'));
      return;
    }
    status.textContent='';
    picker.value='';
    picker.click();
  };
  picker.onchange=async()=>{
    const file=picker.files[0];
    if(!file)return;
    button('import').disabled=true;
    try {
      if(!file.size || file.size>maxBytes)throw Error('Invalid file size');
      incoming=readBackup(await file.text());
    } catch {
      incoming=null;
    } finally {
      button('import').disabled=false;
    }
    if(!panel.getClientRects().length)return;
    if(!incoming)return back(t('Choose a valid Midnight Delivery backup. Your progress hasn’t changed.',
      '심야 배달 백업 파일을 선택해 주세요. 기존 기록은 그대로예요.'));
    find('#backup-prompt').textContent=night.run.started?
      t(`Replace your current shift (${night.count}/${STAMPS.length} stamps) with this one?`,
        `현재 기록(도장 ${night.count}/${STAMPS.length})을 아래 기록으로 바꿀까요?`):
      t('Restore this shift?','이 기록을 복원할까요?');
    const sales=incoming.run.stats.sales;
    const summary=[CHAPTERS[incoming.chapter],
      t(`${incoming.count}/${STAMPS.length} stamps`,`도장 ${incoming.count}/${STAMPS.length}`),
      t(`${sales} delivered`,`배달 ${sales}건`)];
    find('[data-backup-summary]').replaceChildren(...summary.map(text=>{
      const chip=document.createElement('b');chip.textContent=text;return chip;
    }));
    actions.hidden=true;review.hidden=false;
    button('cancel').focus({preventScroll:true});
    reveal();
  };
  button('cancel').onclick=()=>back();
  button('restore').onclick=()=>{
    if(!incoming || review.hidden || !panel.getClientRects().length)return;
    try {
      restoreBackup(night,incoming);
    } catch {
      if(night.stale)return;
      back(t('Couldn’t save here. Check browser storage and try again.',
        '이 브라우저에 저장하지 못했어요. 저장 공간과 권한을 확인한 뒤 다시 시도해 주세요.'));
      return;
    }
    incoming=null;
    location.reload();
  };
}
