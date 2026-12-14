import assert from 'node:assert/strict';
import {DT,marketFixture} from './midnight-market-fixture.mjs';
import {dressCourier} from '../../src/midnight/courier.js';
import {createFootRest} from '../../src/midnight/foot-rest.js';
import {createTumble} from '../../src/midnight/tumble.js';
import {createSpill} from '../../src/midnight/spill.js';

const f=await marketFixture(),{player:p,world,physics}=f,pts=world.index.points;
const spill=createSpill(p,createFootRest(p)),bori=await dressCourier(f),night={preferences:{reduced:false}};
const pose=createTumble({...f,bori,night});
function start(i,d){
  const forward=pts[i+1].clone().sub(pts[i-1]).setY(0).normalize().multiplyScalar(d);
  p._setMode('onFoot');
  p.position.copy(pts[i]);
  p.position.y=world.findGround(p.position.x,p.position.z).point.y;
  p.grounded=true;p.state='idle';p.velocity.setScalar(0);
  p.stuntTime=p.coyote=p.jumpBuffer=p.turnRate=0;
  p.heading=Math.atan2(forward.x,forward.z);
  spill.reset();pose(0);
  return forward;
}

let worst=0,runs=0;
for(let i=4;i<pts.length-1;i+=11)for(const d of [-1,1])for(const wet of [0,1]){
  physics.wetness=wet;
  const forward=start(i,d);
  let j=0,down=false;
  const input={moveAxes:()=>({x:0,y:1}),held:key=>key==='sprint',
    pressed:key=>key==='dive'&&j===0||key==='jump'&&j===12};
  for(;j<300;j++){
    spill.tick(DT,input,forward);
    if(p.state==='tumble')down=true;
    if(!p.isStunting)break;
  }
  assert(down && j<300 && !spill.waiting,'recover at '+[i,d,wet,j]);
  runs++;worst=Math.max(worst,j*DT);
}
console.log('PASS buffered get-up under sprint, both directions on wet and dry asphalt',runs,worst);

for(const reduced of [false,true])for(const hz of [30,60,120]){
  const forward=start(14,1);
  night.preferences.reduced=reduced;
  let turn=0,recovered=0;
  p.stuntCompleted=()=>recovered++;
  p.state='dive';p.grounded=false;
  p.velocity.copy(forward).multiplyScalar(14);p.velocity.y=2.6;
  const input={moveAxes:()=>({x:0,y:0}),held:()=>false,
    pressed:key=>key==='jump'&&j>=230&&j<320};
  let j=0;
  for(;j<360;j++){
    spill.tick(DT,input,forward);
    if(j%(120/hz)!==0)continue;
    p.updateVisual(1/hz);pose(1/hz);
    const {visual}=bori;
    turn=Math.max(turn,Math.abs(visual.rotation.y));
    assert(visual.position.y>=.15 && visual.position.y<=1.32);
    assert(visual.quaternion.toArray().every(Number.isFinite));
    if(j===225)assert.equal(p.state,'tumble','hand control back only on request');
  }
  assert.equal(recovered,1);
  assert(reduced?turn<.2:turn>6,'rotation follows speed and reduced motion');
  assert.equal(bori.visual.position.z,0);
  assert.equal(p.group.userData.rig.shadow.position.z,0);
}
console.log('PASS fast bailout, grounded wait, one recovery, stable poses at 30 / 60 / 120 Hz and reduced motion');
