import {strict as assert} from 'node:assert';
import {createRumble} from '../../src/midnight/rumble.js';

const events=[];
function pad(index) {
  return {index,vibrationActuator:{
    playEffect(kind,value){events.push({index,kind,value});return Promise.resolve();},
    reset(){events.push({index,kind:'reset'});}
  }};
}
const prefs={rumble:true},input={mode:'keyboard',gamepad:pad(0)};
const r=createRumble(input,prefs);
const pulse=(name,paused=false)=>{r.pulse(name);r.flush(paused);};
pulse('hit');input.mode='gamepad';pulse('hit',true);
prefs.rumble=false;pulse('hit');prefs.rumble=true;
assert.deepEqual(events,[]);
r.pulse('dish');r.pulse('hit');pulse('bell');
assert.deepEqual(events,[{index:0,kind:'dual-rumble',value:{duration:115,startDelay:0,strongMagnitude:.57,weakMagnitude:.33}}]);
input.gamepad=pad(0);pulse('bell');assert.equal(events.length,1);
input.gamepad=pad(1);pulse('serve');
assert.deepEqual(events.slice(1).map(e=>[e.index,e.kind]),[[0,'reset'],[1,'dual-rumble']]);
r.flush(true);r.flush(true);assert.deepEqual(events[3],{index:1,kind:'reset'});
assert.equal(events.length,4);
for (const value of [undefined,{}, {playEffect(){throw Error('detached');}},
  {playEffect(){return Promise.reject(Error('denied'));},reset(){throw Error('unplugged');}}]) {
  input.gamepad={index:0,vibrationActuator:value};
  pulse('fling');r.stop();
}
input.gamepad=null;pulse('pop');
assert.equal(events.length,4);
console.log('PASS vibration priority, controller identity, pause, disabled, unavailable, rejection and disconnect');
