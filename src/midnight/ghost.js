import {t} from './language.js';
import {startTape,appendPose,readTape,writeTape,clearTapes,cueTape} from './lap-tape.js';
import {ghostTruck} from './ghost-truck.js';

export const sideName=dir=>dir>0?t('Side A','A면'):t('Side B','B면');
export const splitText=delta=>Math.abs(delta)<.005?t('Level','동점'):
  (Math.abs(delta).toFixed(2)+(delta<0?t(' s ahead','초 앞섬'):t(' s behind','초 뒤처짐')));

// The ordinary circuit owns the clock, valid gate order and the stamp. Make
// one local recording per direction, even when nobody has requested a race.
export function ghostCircuit(runtime,singers,circuit) {
  const {night,player,physics,world,radio,notice}=runtime;
  const {nearest,points}=world.index, n=points.length-1, count=singers.length;
  const positions=singers.map(s=>Math.round(n*s.station));
  const wrap=x=>(x+n)%n;
  const echo=ghostTruck(runtime);
  const best={};
  if(night.has('lap'))for(const dir of [-1,1])best[dir]=readTape(night.storage,dir);
  let record=null,armed=null,previous=-1,race=null,stored=true;

  function arm(dir) {
    if(!best[dir] || !player.isDriving)return;
    const {x,z}=physics.position,q=nearest(x,z);
    const distance=i=>wrap((positions[i]-q.index-q.t)*dir);
    const gate=singers.filter(s=>physics.position.distanceTo(s.point)>13)
      .sort((a,b)=>distance(a.index)-distance(b.index))[0];
    armed={gate,tape:best[dir],dir};
    previous=-1;
  }

  function stop() {
    armed=race=null;
    echo.frame(null);
  }

  function reset(fresh=false) {
    stop();
    record=null;
    previous=-1;
    if(fresh) {
      delete best[1];delete best[-1];
      clearTapes(night.storage);
      stored=true;
    }
  }

  function finish(time) {
    if(!record || time>360 || record.splits.length!==count)return;
    const dir=record.dir;
    if(best[dir] && best[dir].splits[count]<=time)return;
    record.splits.push(time);
    appendPose(record,time,physics,true);
    best[dir]=record;
    stored=writeTape(night.storage,record);
  }

  function begin(gate) {
    const {x,z}=physics.position,q=nearest(x,z);
    const forward=physics.velocity.x*Math.sin(q.heading)+physics.velocity.z*Math.cos(q.heading);
    if(forward*armed.dir<=0) {
      notice(t('Other way! Turn around and cross the ring.','반대 방향이에요! 돌아서 다시 통과하세요.'));
      return;
    }
    const cue=cueTape(armed.tape,gate);
    race={cue,elapsed:0,passed:0,start:gate,dir:cue.dir,delta:null,progress:0,ghost:0};
    circuit.reset();
    armed=null;
    radio.chime(5,.08);
  }

  function step(dt,gate) {
    if(!player.isDriving)reset();
    if(armed && gate===armed.gate.index && previous!==gate)begin(gate);
    previous=gate;
    const change=gate!==-1 && gate!==circuit.last;
    const lap=circuit.step(dt,gate,player.isDriving);
    const now=circuit.seconds;
    if(lap)finish(lap);
    if(change && circuit.gates===1)record=startTape(gate,physics);
    else if(record) {
      if(now>360)record=null;
      else {
        appendPose(record,now,physics,change);
        if(change) {
          record.splits.push(now);
          record.dir=circuit.dir;
        }
      }
    }
    const r=race;
    const comparing=!!r;
    if(r) {
      if(lap) {
        notice(t('Ghost lap · ','고스트 일주 · ')+lap.toFixed(2)+t(' s · ','초 · ')+splitText(lap-r.cue.length));
        radio.sound(lap<r.cue.length?'sell':'page');
        stop();
      } else if(change && (circuit.gates===1 && gate!==r.start || circuit.gates>1 && circuit.dir!==r.dir)) {
        notice(t('Ghost stopped · route changed','경로 변경 · 고스트 종료'));
        stop();
      } else {
        const {marks,length}=r.cue;
        r.elapsed=now;
        r.passed=circuit.gates-1;
        if(change && r.passed)r.delta=now-marks[r.passed];
        // The timeline and player dot both use the six exact split times.
        // Distance within the current stretch comes from the road index.
        const q=nearest(physics.position.x,physics.position.z);
        const i=circuit.last,j=(i+r.dir+count)%count;
        const segment=wrap((positions[j]-positions[i])*r.dir);
        const along=(q.index+q.t-positions[i])*r.dir+6; // radius 12 m, stations about 2 m
        const done=wrap(along+n/2)-n/2;
        const fraction=Math.max(0,Math.min(1,done/segment));
        r.progress=(marks[r.passed]+fraction*(marks[r.passed+1]-marks[r.passed]))/length;
        r.ghost=Math.min(1,now/length);
        echo.frame(r.cue,now);
      }
    }
    return {lap,comparing};
  }

  return {step,arm,stop,reset,best,echo,get race(){return race;},get stored(){return stored;},
    get active(){return !!armed || !!race;},
    get target() {
      if(armed)return armed.gate;
      if(!race)return null;
      return singers[(circuit.last+race.dir+count)%count];
    }};
}
