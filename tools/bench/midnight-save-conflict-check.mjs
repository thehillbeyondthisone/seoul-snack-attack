// Same-turn storage races. No storage events are delivered to these tabs.
import assert from 'node:assert/strict';
import {Night,KEY} from '../../src/midnight/night.js';
import {encodeBackup,readBackup,restoreBackup} from '../../src/midnight/backup.js';

const makeStore=(raw=null)=>({
  raw,writes:0,
  getItem(key){
    assert.equal(key,KEY);
    if(this.blocked)throw Error('privacy');
    return this.raw;
  },
  setItem(key,value){
    assert.equal(key,KEY);
    if(this.full)throw Error('quota');
    this.raw=value;
    this.writes++;
  },
});
const source=new Night(null);
source.start();
source.stamp('fish');
source.run.paint='fish';
const incoming=readBackup(encodeBackup(source));

const unchanged=makeStore();
restoreBackup(new Night(unchanged),incoming);
new Night(unchanged).save();
assert.equal(unchanged.writes,1,'unchanged pagehide need not write at all');

for(const change of ['start','settings','restore','replace','delete','bytes']){
  const store=makeStore();
  if(change!=='start')restoreBackup(new Night(store),incoming);
  const older=new Night(store),later=new Night(store);
  const messages=[];
  older.onStale=cleared=>messages.push(cleared);
  const prior=store.raw;
  if(change==='start')later.start();
  if(change==='settings'){later.preferences.wet=true;later.save();}
  if(change==='restore') {
    later.stamp('view');
    restoreBackup(later,readBackup(encodeBackup(later)));
  }
  if(change==='replace')later.newGame();
  if(change==='delete')store.raw=null;
  if(change==='bytes')store.raw=' '+prior;
  const {raw,writes}=store;
  assert.notEqual(raw,prior);
  const shift=structuredClone(older.run);
  if(change==='settings')assert.throws(()=>restoreBackup(older,incoming));
  if(change==='delete')older.newGame();
  older.save();
  assert.equal(older.canSave,false);
  assert.equal(older.stale,true);
  assert.throws(()=>restoreBackup(older,incoming));
  assert.equal(store.raw,raw);
  assert.deepEqual(older.run,shift);
  if(shift.started)assert.deepEqual(readBackup(encodeBackup(older)).run,shift);
  store.raw=prior;
  older.save();
  assert.throws(()=>restoreBackup(older,incoming));
  assert.deepEqual(messages,[change==='delete']);
  assert.equal(store.writes,writes);
}
console.log('PASS same-turn save, restore, replacement and deletion races, raw comparison and permanent stale latch');

for(const other of [null,JSON.stringify({run:source.run,preferences:{wet:true}})]) {
  const store=makeStore(JSON.stringify({preferences:{low:true}}));
  const night=new Night(store);
  const write=store.setItem;
  store.setItem=function(...args){write.call(this,...args);this.raw=other;};
  assert.throws(()=>restoreBackup(night,incoming));
  assert.equal(night.stale,true);
  assert.equal(night.run.started,false);
  assert.equal(store.raw,other);
  assert.equal(store.writes,1,'restore rollback must leave a concurrent change alone');
}
{
  const store=makeStore('{"preferences":{}}');
  store.setItem=function(){this.blocked=true;this.writes++;throw Error('blocked');};
  assert.throws(()=>restoreBackup(new Night(store),incoming));
  assert.equal(store.writes,1,'never retry a failed write blindly when reads are blocked');
}

const legacy=JSON.stringify({run:{started:true,stamps:['fish']},preferences:{low:true}},null,2);
for(const raw of ['{broken',legacy,null]){
  const store=makeStore(raw),night=new Night(store);
  assert.equal(night.canSave,raw!=='{broken');
  store.blocked=true;
  night.start();
  assert.throws(()=>restoreBackup(night,incoming));
  assert.equal(store.writes,0);
  store.blocked=false;
  store.full=true;
  night.save();
  assert.equal(night.canSave,false);
  store.full=false;
  night.save();
  assert.equal(night.canSave,true);
  assert.equal(night.stale,false);
  assert.equal(night.has('fish'),raw===legacy);
  restoreBackup(night,incoming);
  night.stamp('view');
  const resume=new Night(store);
  assert.equal(resume.run.paint,'fish');
  assert.equal(resume.preferences.low,raw===legacy);
  assert(resume.has('view'));
}
for(const raw of [legacy,null]){
  const store=makeStore(raw);
  store.blocked=true;
  const night=new Night(store);
  night.start();
  assert.equal(night.canSave,false);
  store.blocked=false;
  night.save();
  assert.equal(night.stale,!!raw,'never replace an unseen profile on privacy recovery');
  assert.equal(store.writes,raw?0:1);
}
console.log('PASS competing writes during verification, privacy/quota recovery, legacy migration, paint and continued play');
