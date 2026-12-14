// Private headless browser. Starting-position teleports are QA, not driving proof.
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { driveHarborCircuit } from './harbor-route-driver.mjs';
const routes=process.env.HARBOR_ROUTES==='1';
const base=process.env.SNACK_TEST_URL||'http://127.0.0.1:5291/',port=10000+Math.floor(Math.random()*500);
const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--no-default-browser-check','--mute-audio',`--remote-debugging-port=${port}`,`--user-data-dir=${mkdtempSync(path.join(tmpdir(),'harbor-qa-'))}`,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;const errors=[];
try{
  let tabs;for(let i=0;i<50;i++){try{tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`,{signal:AbortSignal.timeout(1000)})).json();break;}catch{await sleep(200);}}
  assert.ok(tabs,'private Chrome launched');ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});let seq=0;const pending=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
  const send=(method,params={})=>new Promise((r,j)=>{const id=++seq,t=setTimeout(()=>j(new Error(method+' timeout')),30000);pending.set(id,m=>{clearTimeout(t);m.error?j(new Error(JSON.stringify(m.error))):r(m.result);});ws.send(JSON.stringify({id,method,params}));});
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  if(process.env.HARBOR_BOWLING_FLAGS){const {runModes}=await import('./harbor-bowling-browser-driver.mjs');await runModes({ev,send,sleep,base});assert.deepEqual(errors,[]);ws.close();browser.kill();process.exit(0);}
  await send('Page.navigate',{url:base+'?world=harbor'+(routes?'&harbor=routes':'')+'&gameplay=stunt&intro=off&time=day&rain='+ (process.env.HARBOR_KEYBOARD_STAGE?.startsWith('wet')?'heavy':'off') +'&debug=1'+(process.env.HARBOR_KEYBOARD_STAGE||process.env.HARBOR_BOWLING_CHECK?'':'&overview=1')});
  for(let i=0;i<450;i++){if(await ev("!!window.__seoul?.props && document.querySelector('#loading')?.classList.contains('done')").catch(()=>false))break;if(errors.length)throw new Error(errors.join('\n'));await sleep(200);}
  assert.ok(await ev("!!window.__seoul?.props && document.querySelector('#loading')?.classList.contains('done')"),'harbor first frame ready with movable props');
  if(process.env.HARBOR_BOWLING_CHECK){const {run}=await import('./harbor-bowling-browser-driver.mjs');await run({ev,send,sleep});assert.deepEqual(errors,[]);ws.close();browser.kill();process.exit(0);}
  if(process.env.HARBOR_RAMP_CHECK){const {run}=await import('./harbor-ramp-browser-driver.mjs');await run({ev,send,sleep});assert.deepEqual(errors,[]);ws.close();browser.kill();process.exit(0);}
  if(process.env.HARBOR_COURTYARD_CHECK){const {run}=await import('./harbor-courtyard-browser-driver.mjs');await run({ev,send,sleep,base});assert.deepEqual(errors,[]);ws.close();browser.kill();process.exit(0);}
  if(process.env.HARBOR_KEYBOARD_STAGE){const {run}=await import('./harbor-keyboard-driver.mjs');await run({ev,send,sleep,stage:process.env.HARBOR_KEYBOARD_STAGE});ws.close();browser.kill();process.exit(0);}
  const driveStart=await ev('__seoul.phys.position.toArray()');
  await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'w',code:'KeyW',windowsVirtualKeyCode:87});await sleep(1600);await send('Input.dispatchKeyEvent',{type:'keyUp',key:'w',code:'KeyW',windowsVirtualKeyCode:87});
  const keyboard=await ev(`({start:${JSON.stringify(driveStart)},end:__seoul.phys.position.toArray(),speed:__seoul.phys.speedKmh,contacts:__seoul.phys.groundedWheels})`);
  assert.ok(Math.hypot(keyboard.end[0]-driveStart[0],keyboard.end[2]-driveStart[2])>.3,'actual live keyboard driving');
  const inventory=await ev(`(()=>{const {city,props,camera}=__seoul;camera.position.set(-125,85,-150);camera.lookAt(0,3,0);return {world:city.metadata.id,buildings:city.stats.buildings,shops:city.pickupSites.length,courts:city.metadata.courts.length,props:props.stats,spawnY:city.findGround(-36,-80)?.point.y};})()`);
  assert.equal(inventory.shops,3);assert.equal(inventory.courts,2);assert.equal(inventory.props.placed,routes?15:6);
  await sleep(500);mkdirSync('_work/harbor-review',{recursive:true});const screenshot=await send('Page.captureScreenshot',{format:'png'});writeFileSync('tools/blender/previews/'+(routes?'harbor-routes':'harbor-study')+'.png',Buffer.from(screenshot.data,'base64'));
  const laps=[];
  if(routes){
    const network=await ev('({cycles:__seoul.city.roadGraph.edges.length-__seoul.city.roadGraph.nodes.length+1,world:__seoul.city.metadata.id,save:__seoul.orders.saveKey,tuning:__seoul.debug.settingsKey,controls:document.querySelector("#stunt-prototype-controls").textContent})');
    assert.equal(network.world,'harbor-routes');assert.equal(network.cycles,3);assert.ok(!network.controls.includes('Overdub: 30 seconds'));
    assert.equal(network.save,'snack-attack-harbor-routes-save-v1');assert.equal(network.tuning,'seoul-snack-attack-harbor-routes-debug-v1');
    await ev('fetch("assets/vehicles/pocha.json").then(r=>r.json()).then(s=>window.__harborTestSpec=s)');
    for(const lane of ['terrace-climb','market-cut'])for(const wet of [0,1])for(const direction of [-1,1]){
      const lap=await ev(`(${driveHarborCircuit.toString()})({physics:__seoul.phys,T:__seoul.THREE,coast:__seoul.city.metadata.roadNodes.slice(0,272).map(n=>[n.position[0],n.position[2],n.position[1]-.05]),lane:__seoul.city.metadata.lanes.find(l=>l.id==='${lane}'),spec:__harborTestSpec,wet:${wet},direction:${direction}})`);
      laps.push(lap);console.log('Complete-scene lap',JSON.stringify(lap));
      assert.ok(lap.complete&&lap.maxError<3&&lap.maxTilt<20&&lap.airSeconds<.2,'full collider route including both junctions');
    }
    await ev('__seoul.phys.wetness=0;__seoul.phys.place(__seoul.city.spawn.position,__seoul.city.spawn.heading)');
  }
  const delivery=await ev(`(()=>{const {orders,player,city,THREE:T}=__seoul,before=orders.save.deliveries,legs=[];const walkTo=id=>{const e=city.metadata.entrances.find(e=>e.id===id),lot=city.metadata.placements.find(p=>p.key===id);player._setMode('onFoot');player.state='idle';player.position.fromArray(e.position).addScaledVector(new T.Vector3(...e.front),.8).setY(lot.y+.28);player.group.position.copy(player.position);player.velocity.set(0,0,0);};for(let i=0;i<3;i++){orders.state='idle';orders.offerNow();orders._accept();const from=orders.order.rest.id,to=orders.order.dropoffAnchor.restaurantId;walkTo(orders.order.rest.pickupSite.buildingId);const pickupClear=orders._canInteract(orders.order.rest.point);orders.update(1/120,{pressed:k=>k==='accept'});const picked=orders.state==='delivering';if(picked){walkTo(orders.order.dropoffAnchor.id);orders.update(1/120,{pressed:k=>k==='accept'});}legs.push({from,to,pickupClear,picked,finished:orders.state==='result',distance:orders.order?.dist});orders.result.style.display='none';if(!picked)break;}return {legs,gain:orders.save.deliveries-before};})()`);
  const exits=await ev(`(()=>{const {phys,player,city,THREE:T}=__seoul,out=[];for(const [x,z,y] of [[-24,-70,0],[24,-70,0],[21,70,6]]){player._setMode('driving');phys.place(new T.Vector3(x,y+.85,z),Math.PI/2);for(let i=0;i<480;i++){phys.controls={throttle:0,brake:0,steer:0,handbrake:false};phys.step(1/120);}const exited=player.exitVehicle(),entered=exited&&player.beginEnterVehicle();for(let i=0;i<180&&player.mode==='entering';i++)player.updateFixed(1/120,{pressed:()=>false,moveAxes:()=>({x:0,y:0}),held:()=>false},new T.Vector3(1,0,0));out.push({x,z,exited,entered,mode:player.mode});}return out;})()`);
  const courts=await ev(`(()=>{const {player,props,city,THREE:T}=__seoul,out=[];const neutral={pressed:()=>false,moveAxes:()=>({x:0,y:0}),held:()=>false};for(const [ci,c] of city.metadata.courts.entries()){props.reset();for(let i=0;i<120;i++)props.world.step(1/120);player._setMode('onFoot');player.state='idle';const toy=city.metadata.playground.props[ci*3+1].point;player.position.set(toy[0]-1.3,c.y+.28,toy[1]);player.group.position.copy(player.position);player.velocity.set(0,0,0);const dir=new T.Vector3(1,0,0),candidate=props.findGrabCandidate(player.position,dir),grabbed=candidate&&props.grab(candidate.handle);if(grabbed)props.releaseHeld(dir.clone().setY(.25));const shoved=props.shove(player.position,dir,1.6);for(let i=0;i<90;i++)props.world.step(1/120);player.updateFixed(1/120,{...neutral,pressed:k=>k==='dive'},dir);for(let i=0;i<240;i++){player.updateFixed(1/120,neutral,dir);props.world.step(1/120);}player.velocity.set(0,0,0);player.position.set(c.x+4,c.y+.28,c.z+3);player.grounded=true;player.state='tumble';player.updateFixed(1/120,{...neutral,pressed:k=>k==='jump'},dir);for(let i=0;i<80;i++)player.updateFixed(1/120,neutral,dir);out.push({id:c.id,grabbed:!!grabbed,shoved,recovered:player.state==='idle'||player.state==='walk'});}return out;})()`);
  let clockOut=null;
  if(routes){
    const href=await ev('document.querySelector("#stunt-prototype-controls details a").href');
    assert.equal(new URL(href).searchParams.get('foot'),'playground');
    await send('Page.navigate',{url:href+'&debug=1'});
    for(let i=0;i<150;i++){if(await ev('!!document.querySelector("#courier-playground") && document.querySelector("#loading")?.classList.contains("done")').catch(()=>false))break;await sleep(100);}
    clockOut=await ev('({mode:__seoul.player.mode,world:__seoul.city.metadata.id,title:document.querySelector("#courier-playground .cp-eyebrow").textContent,back:document.querySelector("#courier-playground a").href})');
    assert.equal(clockOut.mode,'onFoot');assert.equal(clockOut.world,'harbor-routes');assert.equal(new URL(clockOut.back).searchParams.get('harbor'),'routes');
  }
  const report={inventory,keyboard,delivery,exits,courts,laps,clockOut,errors};writeFileSync('_work/harbor-review/'+(routes?'routes-report':'report')+'.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));assert.equal(delivery.gain,3,'three actual interaction-state completions');assert.ok(exits.every(e=>e.exited&&e.mode==='driving'),'all bay exits/reentries');assert.ok(courts.every(c=>c.grabbed&&c.shoved>0&&c.recovered),'court toys and recovery');assert.deepEqual(errors,[]);
  console.log('PASS live renderer, transformed shop interactions, three deliveries and bay exits/reentries; QA teleports used');
}finally{ws?.close();browser.kill();}
