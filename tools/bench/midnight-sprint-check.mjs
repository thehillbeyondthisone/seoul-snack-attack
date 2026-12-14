// Last-frame fixtures on the actual two finish lines. Both the truck and
// Gimbap cross in the same update, with their order varied within the frame.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeIndex} from '../../src/world/geodata-study.js';
import {createRally} from '../../src/midnight/rally.js';
import {Night,SINGERS} from '../../src/midnight/night.js';
import {stationPoints} from '../../src/midnight/neighborhood.js';

const world={index:routeIndex(JSON.parse(readFileSync('public/data/mokpo-study.json')).route)};
const {points}=world.index;
const sites=stationPoints(world);
const singers=SINGERS.map((s,index)=>({...s,point:sites[index],index}));
const index=s=>Math.round((points.length-1)*s.station);
const home=index(singers[5]);
function setup(dir){
  const delta=points[home+dir].clone().sub(points[home-dir]);
  const position=points[home].clone();
  const player={isDriving:true,activePosition:position,playerPose:{position,heading:Math.atan2(delta.x,delta.z)}};
  const night=new Night(null), notices=[], lines=[];
  const racer={group:{visible:false},hide(){this.group.visible=false;},update(dt,pose){
    assert.ok(Number.isFinite(pose.heading+pose.speed+pose.position.y));
    this.group.visible=true;this.coast=pose.coast;
  }};
  const ghost={active:true};
  const rally=createRally({world,player,night,racer,street:{singers,ghost},
    radio:{sound(){},chime(){}},notice:msg=>notices.push(msg),say:(id,line)=>lines.push(line)});
  assert.ok(!rally.available() && !rally.start(),'no sprint while ghost lap armed');
  rally.update(1/60);
  assert.ok(!racer.group.visible);
  ghost.active=false;
  assert.ok(rally.start());
  const r=rally.current, k=index(r.finish);
  function place(before,after){
    r.split=true;r.seconds=40;r.speed=10.6;
    r.distance=r.length-before;
    r.last=r.start+dir*r.distance;
    const next=points[k+dir*Math.sign(after)];
    position.copy(points[k]);
    if(after)position.lerp(next,Math.abs(after)/next.distanceTo(points[k]));
  }
  return {rally,r,night,racer,notices,lines,place};
}
let count=0;
for(const dir of [1,-1])for(const dt of [1/120,1/60,1/30,.075]){
  // Sample the rival's actual corner speed on the incoming segment.
  const probe=setup(dir);
  probe.place(1.5,-1);
  probe.r.runner=probe.r.length-.25;
  probe.rally.update(dt);
  const travel=probe.r.speed*dt;
  for(const [truck,roll] of [[.24,.75],[.5,.5],[.83,.12],[.48,.5]]){
    const {rally,r,night,racer,notices,lines,place}=setup(dir);
    place(dt*12*truck,dt*12*(1-truck));
    r.runner=r.length-travel*roll;
    rally.update(dt);
    assert.equal(rally.current,null);
    assert.equal(rally.target,null);
    const won=truck<=roll;
    assert.equal(night.has('race'),won,'first across the line');
    const lead=won?Math.max(.01,travel*(roll-truck)):0;
    assert.ok(Math.abs(lead-night.run.stats.lead)<1e-7,'recorded lead');
    if(won)assert.ok(Math.abs(40+dt*truck-r.seconds)<1e-7,'crossing time');
    if(won&&lead<.05)assert.match(notices.at(-1),/sesame seed/);
    if(!won)assert.match(notices.at(-1),/Gimbap wins/);
    assert.equal(lines.length,2,'friendly result');
    rally.update(dt);
    assert.ok(racer.group.visible && racer.coast>0,'clear the line');
    for(let i=0;i<2.1/dt;i++)rally.update(dt);
    assert.ok(!racer.group.visible,'end of celebration');
    count++;
  }
}
console.log('PASS',count,'close finishes, both directions at 120, 60, 30 FPS and 75ms cap');
