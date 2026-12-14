import assert from 'node:assert/strict';
import {encodeBackup,readBackup,restoreBackup,backupPage} from '../../src/midnight/backup.js';
import {Night,STAMPS,KEY} from '../../src/midnight/night.js';
import {RECIPES} from '../../src/midnight/recipes.js';
import {setKorean} from '../../src/midnight/language.js';

const source=new Night(null);
assert.throws(()=>encodeBackup(source));
assert.match(backupPage(source),/data-backup="export" disabled/);
assert.match(backupPage(source),/data-backup="import" disabled/);
setKorean(true);
assert.match(backupPage(source),/진행 기록 백업/);
setKorean(false);
source.start();
source.preferences.korean=true;
source.preferences.music=.05;
const roundtrip=()=>{
  const file=encodeBackup(source);
  assert.deepEqual(Object.keys(JSON.parse(file)).sort(),['format','run','version']);
  assert.deepEqual(readBackup(file).run,source.run);
  return file;
};
roundtrip();
assert.equal(source.canPaint('house'),true);
assert.equal(source.canPaint('milk'),false);
const locked=JSON.parse(roundtrip());
locked.run.paint='milk';
assert.throws(()=>readBackup(JSON.stringify(locked)));
assert.equal(new Night({getItem:()=>JSON.stringify(locked)}).run.paint,'house');
source.run.job='level';
source.run.carried=true;
source.run.quality=57.215;
source.run.lost=4;
roundtrip();
source.run.lost=5;
for(const id of Object.keys(RECIPES))source.sample(id);
for(const {id} of STAMPS)source.stamp(id);
source.record('sales',15);
source.record('express',111.22);
source.record('lead',6.25);
const legacy=JSON.parse(roundtrip());
delete legacy.run.stats.tiger;
delete legacy.run.shoal;
delete legacy.run.spa;
delete legacy.run.paint;
assert.deepEqual(readBackup(JSON.stringify(legacy)).run,source.run);
for (const id of ['milk','fish','mandu','kimchi','cake','roll','star']) {
  assert(source.canPaint(id));
  source.run.paint=id;
  roundtrip();
}
source.record('tiger',5);
source.run.shoal=27;
for(let i=0;i<=7;i++){source.run.spa=i;roundtrip();}
const data=roundtrip(), loaded=readBackup(data);
assert(loaded.complete);
// Existing profile files can be reformatted or reordered.
const {run,version,format}=JSON.parse(data);
assert.deepEqual(readBackup(JSON.stringify({run,version,format})).run,source.run);
const changes=[
  f=>f.format='different-game', f=>f.version=2, f=>f.preferences={muted:true},
  f=>f.run.started=false, f=>delete f.run.quality, f=>f.run.quality=-1, f=>f.run.quality='57',
  f=>f.run.stats.foo=7, f=>delete f.run.stats.sales, f=>f.run.stats.bowling=7,
  f=>f.run.stats.combo=3.5, f=>f.run.stats.airtime=-.1, f=>f.run.stats.express=151,
  f=>f.run.stats.tiger=13,f=>f.run.stats.tiger=1.5,
  f=>f.run.paint='constructor', f=>f.run.paint='glide', f=>f.run.paint=null, f=>f.run.paint=['milk'],
  f=>f.run.shoal=33,f=>f.run.shoal=-1,f=>f.run.shoal=2.5,f=>f.run.shoal='31',
  f=>f.run.spa=8,f=>f.run.spa=-1,f=>f.run.spa=3.5,f=>f.run.spa='7',
  f=>f.run.stats.score=1e9, f=>f.run.checkpoint='undefined',
  f=>f.run.job='express', f=>f.run.job='__proto__',f=>f.run.lost=3.25,
  f=>f.run.stamps.push('fish'), f=>f.run.stamps.push('<img>'),f=>f.run.stamps=[{}],
  f=>f.run.recipes.push('house'),f=>f.run.recipes=['constructor'], f=>f.run.recipes={},
];
for(const modify of changes){
  const value=JSON.parse(data);modify(value);
  assert.throws(()=>readBackup(JSON.stringify(value)),modify.toString());
}
for(const file of [null,'','null','[]','{}','{',' '.repeat(16384)+data,
  '{"__proto__":{"started":true},'+data.trim().slice(1)])
  assert.throws(()=>readBackup(file));
console.log('PASS versioned progress only, complete shift, partial tray, malformed backups');

for(const previous of [null,JSON.stringify({run:new Night(null).run,preferences:{wet:true}})]) {
  for(const mode of ['read','quota','corrupt','partial','verify','ok']){
    let saved=previous,writes=0,check=false;
    const store={
      getItem(key){
        assert.equal(key,KEY);
        if(check && (mode==='read'||mode==='verify' && writes===1))throw Error('Access denied');
        return saved;
      },
      setItem(key,value){
        assert.equal(key,KEY);writes++;
        if(mode==='quota')throw Error('Storage full');
        saved=mode==='corrupt' && writes===1?'{}':value;
        if(mode==='partial' && writes===1)throw Error('Storage interrupted');
      },
      removeItem(key){assert.equal(key,KEY);saved=null;},
    };
    const night=new Night(store);
    const before=structuredClone(night.run),prefs=structuredClone(night.preferences);
    check=true;
    if(mode==='ok'){
      restoreBackup(night,loaded);
      assert.deepEqual(night.run,loaded.run);
      assert.deepEqual(JSON.parse(saved),{run:loaded.run,preferences:prefs});
      assert.equal(writes,1);
    } else {
      assert.throws(()=>restoreBackup(night,loaded));
      assert.deepEqual(night.run,before);
      assert.equal(saved,previous,mode);
    }
    assert.deepEqual(night.preferences,prefs);
  }
}
console.log('PASS storage verification, rollback, fresh and existing profiles, local preferences');
