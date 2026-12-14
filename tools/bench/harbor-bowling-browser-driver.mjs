import fs from 'node:fs';
import assert from 'node:assert/strict';

export async function runModes({ev,send,sleep,base}) {
  for(const [label,extra] of [['props off','&gameplay=stunt&props=off'],['gallery','&gameplay=stunt&props=gallery'],['normal profile','']]){
    await send('Page.navigate',{url:base+'?world=harbor&harbor=routes&intro=off&time=day&debug=1'+extra});
    let ready=false;
    for(let i=0;i<200;i++){ready=await ev('!!window.__seoul?.city&&document.querySelector("#loading")?.classList.contains("done")').catch(()=>false);if(ready)break;await sleep(100);}
    assert.ok(ready,`${label}: first frame ready`);
    const result=await ev('({bowling:!!__seoul.city.metadata.bowling,stand:__seoul.city.metadata.collision.some(p=>p.name==="Crate Club reset stand")})');
    assert.equal(result.bowling,false);assert.equal(result.stand,false,'no hidden stand collider when bowling props are disabled');
    console.log('PASS',label,JSON.stringify(result));
  }
}

export async function run({ev,send,sleep}) {
  const held=new Set(),report={teleports:'one initial courier setup; scripted camera/aim',nativeKeyboard:true};
  async function keys(codes){
    for(const code of [...held])if(!codes.includes(code)){await send('Input.dispatchKeyEvent',{type:'keyUp',code,key:code.slice(3).toLowerCase()});held.delete(code);}
    for(const code of codes)if(!held.has(code)){await send('Input.dispatchKeyEvent',{type:'rawKeyDown',code,key:code.slice(3).toLowerCase()});held.add(code);}
  }
  async function tap(code){await keys([code]);await sleep(120);await keys([]);await sleep(180);}
  const pose=()=>ev('({p:__seoul.player.position.toArray(),mode:__seoul.player.mode,state:__seoul.player.state,held:__seoul.player.heldProp,forward:__seoul.onFootCam.forward.toArray(),score:__seoul.harborBowling.game.score,throws:__seoul.harborBowling.game.throws,bowling:__seoul.harborBowling.game.state})');
  async function walk(target){
    for(let i=0;i<250;i++){
      const q=await pose(),dx=target[0]-q.p[0],dz=target[1]-q.p[2],d=Math.hypot(dx,dz);
      if(d<.16){await keys([]);await sleep(450);return true;}
      const f=q.forward,x=(-f[2]*dx+f[0]*dz)/d,y=(f[0]*dx+f[2]*dz)/d,c=[];
      if(Math.abs(x)>.28)c.push(x>0?'KeyD':'KeyA');if(Math.abs(y)>.28)c.push(y>0?'KeyW':'KeyS');
      await keys(c);await sleep(55);
    }
    await keys([]);console.log('Walk stopped',JSON.stringify({target,pose:await pose()}));return false;
  }
  async function aim(z=0){await ev(`__seoul.player.heading=Math.atan2(1,${z});__seoul.onFootCam.setHeading(__seoul.player.heading)`);await sleep(550);}
  const initial=await ev(`(()=>{
    const s=__seoul,b=s.harborBowling,l=b.layout;
    s.orders.freePlay();s.orders.hud.hideOffer();s.player._dropHeld();s.props.reset();
    s.player._setMode('onFoot');s.player.state='idle';s.player.position.set(l.crates[0].point[0]-1.2,l.groundY,l.crates[0].point[1]);
    s.player.velocity.set(0,0,0);s.player.heading=Math.PI/2;s.player.grounded=true;s.player.group.position.copy(s.player.position);s.onFootCam.setHeading(Math.PI/2);
    return {layout:l,save:JSON.stringify(Object.fromEntries(Object.entries(localStorage))),handles:b.game.crates,world:s.city.metadata.id,bodies:s.props.stats.bodies};
  })()`);
  assert.equal(initial.world,'harbor-routes');assert.equal(initial.bodies,14);await sleep(1000);
  await tap('KeyH');assert.equal((await pose()).held,initial.handles[0],'native H grabs the wooden crate');
  assert.ok(await walk([13.1,-22.25]),'walk the held crate to the launch line');await aim(.12);
  await tap('KeyH');assert.equal((await pose()).throws,1,'native throw starts shot');
  await sleep(2800);report.first=await pose();console.log('First native throw',JSON.stringify(report.first));
  assert.ok(report.first.score>0,'real browser collision knocks at least one fish crate');
  fs.mkdirSync('_work/harbor-review',{recursive:true});
  let shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('_work/harbor-review/bowling-first-throw.png',Buffer.from(shot.data,'base64'));
  await sleep(4800);
  const second=initial.layout.crates[1].point;
  assert.ok(await walk([second[0]-1.2,second[1]]),'retrieve the second crate on foot');await aim();await tap('KeyH');
  assert.equal((await pose()).held,initial.handles[1],'native H grabs second crate');
  assert.ok(await walk([13.1,-22.25]));await aim(.22);await tap('KeyH');await sleep(8100);
  report.second=await pose();console.log('Second native throw',JSON.stringify(report.second));
  assert.equal(report.second.throws,2);assert.equal(report.second.bowling,'result');assert.ok(report.second.score>=report.first.score);
  const result=await ev('({best:__seoul.harborBowling.game.best,rounds:__seoul.harborBowling.game.rounds,label:__seoul.harborBowling.game.result,visible:!document.querySelector("#harbor-bowling").hidden,text:document.querySelector("#harbor-bowling").textContent})');
  assert.ok(result.visible);assert.equal(result.rounds,1);report.result=result;
  shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('tools/blender/previews/harbor-bowling-game.png',Buffer.from(shot.data,'base64'));
  assert.ok(await walk([initial.layout.resetPoint[0]-1.35,initial.layout.resetPoint[1]]),'walk back to reset stand');
  await aim();await tap('KeyE');
  report.rerack=await ev('({score:__seoul.harborBowling.game.score,throws:__seoul.harborBowling.game.throws,best:__seoul.harborBowling.game.best,orders:__seoul.orders.state,pins:__seoul.harborBowling.game.pins.map(p=>__seoul.props.world.getPose(p.handle).position.toArray()),save:JSON.stringify(Object.fromEntries(Object.entries(localStorage)))})');
  assert.equal(report.rerack.score,0);assert.equal(report.rerack.throws,0);assert.equal(report.rerack.best,result.best);
  assert.equal(report.rerack.orders,'freePlay','E at stand does not accept a delivery');assert.equal(report.rerack.save,initial.save,'bowling writes no progression');
  await ev(`(()=>{const s=__seoul;window.__bowlingCameraUpdate=s.onFootCam.update;s.onFootCam.update=()=>{s.camera.position.set(6,9,-31);s.camera.lookAt(15,2.5,-21.5);s.camera.fov=52;s.camera.updateProjectionMatrix();};})()`);
  await sleep(300);shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('tools/blender/previews/harbor-bowling-court.png',Buffer.from(shot.data,'base64'));
  await ev('__seoul.onFootCam.update=window.__bowlingCameraUpdate;delete window.__bowlingCameraUpdate');
  // Pause and active delivery protect both the interaction and the score.
  report.gates=await ev(`(()=>{const s=__seoul,b=s.harborBowling;s.orders.paused=true;const paused=b.rerack();s.orders.paused=false;s.orders.offerNow();s.orders._accept();return {paused,delivery:b.rerack(),available:b.available(),state:s.orders.state};})()`);
  assert.equal(report.gates.paused,false);assert.equal(report.gates.delivery,false);assert.equal(report.gates.available,false);
  await ev('__seoul.orders.freePlay()');
  fs.writeFileSync('_work/harbor-review/bowling-report.json',JSON.stringify(report,null,2));
  console.log('PASS native keyboard grab/walk/two throws, physical scoring, E rerack, session best, pause/order gates and save isolation');
}
