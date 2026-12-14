// These routines run in the browser. A virtual standard pad is the only
// thing they write to. Coordinates come from the live courtyards and road.
export function installPilot() {
  const pad={mapping:'standard',index:0,connected:true,id:'Night shift',
    axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async (test,task,ms=25000)=>{
    const start=performance.now();
    while(!test()){
      if(performance.now()-start>ms)throw Error('Timed out at '+task);
      await frame();
    }
  };
  const button=(i,value)=>{pad.buttons[i]={value:+value,pressed:value>.99};};
  const tap=async i=>{
    button(i,1);await frame();await frame();
    button(i,0);await frame();await frame();
  };
  const axis=n=>Math.abs(n)<.001?0:Math.sign(n)*(.16+.84*Math.min(1,Math.abs(n)));
  const stick=(x=0,y=0)=>{pad.axes[0]=axis(x);pad.axes[1]=axis(-y);};
  const steer=(dir,strength=1)=>{
    const {camera}=window.__midnight.runtime;
    const f=camera.getWorldDirection(dir.clone()).setY(0).normalize();
    stick((dir.z*f.x-dir.x*f.z)*strength,dir.dot(f)*strength);
  };
  const walk=async (target,radius=.09,settle=true)=>{
    const {player:p}=window.__midnight.runtime;
    let best=Infinity,moved=performance.now();
    try {
      for(;;){
        const delta=target.clone().sub(p.position).setY(0),gap=delta.length();
        if(gap<radius)break;
        if(gap<best-.025){best=gap;moved=performance.now();}
        if(performance.now()-moved>4500)throw Error('Footpath blocked approaching '+target.toArray()+' from '+p.position.toArray());
        steer(delta.normalize(),settle?Math.min(1,Math.max(.17,gap*.95)):1);
        await frame();
      }
    }finally{stick();}
    if(settle)await wait(()=>Math.hypot(p.velocity.x,p.velocity.z)<.21,'stop walking');
  };
  function courtyard(id){
    const {world,player}=window.__midnight.runtime;
    const {center,heading:h,side}=world.districts.find(d=>d.id===id);
    const vector=(x,z)=>player.position.clone().set(x,0,z);
    const along=vector(Math.sin(h),Math.cos(h));
    const out=vector(-Math.cos(h)*side,Math.sin(h)*side);
    const origin=vector(center[0],center[2]);
    return {out,along,origin,at:(a,b)=>origin.clone().addScaledVector(along,a).addScaledVector(out,b)};
  }
  const exit=async()=>{
    const {player}=window.__midnight.runtime;
    if(player.isDriving)await tap(1);
    await wait(()=>player.mode==='onFoot' && player.grounded,'step out of pocha');
  };
  const board=async()=>{
    const {physics,player}=window.__midnight.runtime;
    await walk(physics.meshPosition.clone(),3.7);
    await tap(1);
    await wait(()=>player.isDriving,'return to pocha');
  };
  const requireStamp=id=>{
    if(!window.__midnight.runtime.night.has(id))throw Error('Missing stamp '+id);
  };
  const log=(message,...facts)=>console.log('BOOK',message,JSON.stringify(facts));
  window.pilot={wait,frame,button,tap,stick,steer,walk,courtyard,exit,board,requireStamp,log};
}

export async function harbor() {
  const {player:p,world,activities,gear,physics,night}=window.__midnight.runtime;
  const {wait,button,tap,walk,courtyard,steer,stick,exit,board,requireStamp}=window.pilot;
  const {toss,planters}=world.activityLayout;
  const {at,out,along,origin}=courtyard('mokpo-pickup');
  const distance=a=>a.approach.clone().sub(origin).dot(along);
  const crate=()=>activities.world.getPose(activities.placements[0].handle);
  await exit();
  // Use the pavement between the parked truck and the pocha.
  for(const pot of [...planters].sort((a,b)=>distance(a)-distance(b))){
    const a=distance(pot);
    await walk(at(a,13.15),.26,false);
    await walk(pot.approach.clone().lerp(pot.point,.18));
    await tap(2);
    await wait(()=>activities.snapshot().watered.includes(pot.id),'water '+pot.id);
    await walk(at(a,12.75),.24,false);
  }
  requireStamp('water');
  await walk(at(10.2,13.15),.28,false);
  await walk(toss.launch);
  await tap(13);
  if(p.heldProp==null){
    // A long render frame can leave the courier at the back of the shoe
    // prints, just outside the 1.8 m grab range. Step toward the actual
    // crate and aim along the lane for a second press.
    await walk(toss.launch.clone().addScaledVector(toss.direction,.24),.06);
    if(p.heldProp==null)await tap(13);
  }
  await wait(()=>p.heldProp!=null && crate().speed<.12,'pick up crate');
  await tap(13);
  await wait(()=>activities.snapshot().landings>0,'land the gold circle');
  requireStamp('toss');
  if(night.run.lost!==2)throw Error('Case 404 label not posted');
  await walk(toss.resetPoint,.35);
  await tap(2);
  await wait(()=>activities.snapshot().resets===1,'return crate');
  await walk(at(12.35,19.8));
  await tap(6);
  await wait(()=>gear.tray.snapshot().active,'set down the tray');
  await tap(15);
  button(6,1);steer(out);
  await wait(()=>night.has('spring') && p.grounded,'bounce and glide');
  button(6,0);stick();
  requireStamp('glide');
  await tap(15);await tap(15);await tap(4); // pack up the tray
  await tap(15);await tap(15); // tow reel
  await walk(at(12.35,18.2));
  await walk(at(10.2,18.2));
  await walk(toss.launch);
  await tap(6);
  await wait(()=>gear.tow.snapshot().source==='courier','hook crate');
  await walk(at(10.2,12.9),.22,false);
  await walk(at(-3.6,12.78));
  await tap(6);
  await wait(()=>gear.tow.snapshot().source==='truck','clip to hitch');
  await board();
  const before=crate().position.clone();
  button(7,1);
  await wait(()=>physics.speedKmh>5 && crate().position.distanceTo(before)>.5,'towing');
  button(7,0);
  requireStamp('tow');
  await tap(4);
  if(gear.tow.snapshot().attached)throw Error('Tow line still connected');
}

export async function stunts(){
  const {wait,button,tap}=window.pilot;
  const {player:p,physics,night}=window.__midnight.runtime;
  button(7,1);
  await wait(()=>physics.speedKmh>22,'reach jumping speed');
  button(7,0);
  await tap(9);
  await wait(()=>night.has('leap'),'land on the wheels');
  button(7,1);
  await wait(()=>physics.speedKmh>22,'reach bailout speed');
  button(7,0);
  await tap(1);
  await wait(()=>p.isStunting && p.grounded && Math.hypot(p.velocity.x,p.velocity.z)<2,'finish tumbling');
  await tap(0);
  await wait(()=>night.has('bail'),'stand up');
}

export async function promenade(){
  const {wait,tap,walk,courtyard,button,exit,requireStamp}=window.pilot;
  const {world,player,night,bowl,gear}=window.__midnight.runtime;
  const {at}=courtyard('mokpo-upper');
  const {lookout}=world.activityLayout;
  await exit();
  await walk(at(5.2,21.7),.3,false);
  await walk(at(5.2,14.5),.3,false);
  for(const stop of [...lookout.route].reverse())await walk(stop,.42,false);
  requireStamp('view');
  for(const stop of lookout.route.slice(1,10))await walk(stop,.42,false);
  await walk(lookout.view);
  for(let i=0;i<3 && !gear.umbrella.equipped;i++)await tap(15);
  button(6,1);await tap(0);
  await wait(()=>night.run.lost===4,'take a breath of Mokpo');
  button(6,0);
  await wait(()=>player.grounded,'return to the lookout');
  await walk(at(9.2,13));
  await walk(bowl.start,.42);
  for(let n=0;n<2;n++){
    await wait(()=>bowl.snapshot().ready,'bowling ready');
    button(10,1);
    await wait(()=>bowl.snapshot().aiming && bowl.snapshot().aim===0,'line up with head pin');
    button(10,0);
    await wait(()=>bowl.snapshot().throws>n && bowl.snapshot().state!=='rolling','pins fall');
    if(bowl.snapshot().state==='result')break;
  }
  await wait(()=>night.has('bowling'),'earn Crate Club');
}

export async function handoff(){
  const {wait,walk,tap,exit}=window.pilot;
  const {physics:p,player,orders:{delivery}}=window.__midnight.runtime;
  const collecting=delivery.state==='toPickup',door=delivery.target;
  await exit();
  const start=p.meshPosition.clone();
  const along=start.clone().set(0,0,1).applyQuaternion(p.quaternion).setY(0).normalize();
  const side=start.clone().set(1,0,0).applyQuaternion(p.quaternion).setY(0).normalize();
  const a=Math.sign(player.position.clone().sub(start).dot(side));
  const b=Math.sign(door.clone().sub(start).dot(side));
  if(a!==b)for(const sign of [a,b])
    await walk(start.clone().addScaledVector(along,4).addScaledVector(side,sign*2.6),.45,false);
  await walk(door,1.7);
  await wait(()=>delivery.snapshot().canInteract,'shop door interaction');
  await tap(2);
  await wait(()=>delivery.state===(collecting?'delivering':'result'),'food handoff');
}

// Follow the centerline with an analog gamepad. The extra circuit on the
// return trip passes Gimbap, the fish and the lap's start before parking.
export async function drive({to,extra=false}){
  const {runtime:r}=window.__midnight;
  const {world,physics:p,night,street,orders}=r;
  const {button,frame,stick,courtyard,log}=window.pilot;
  const points=world.index.points,n=points.length-1;
  const mandu=street.singers.find(s=>s.id==='mandu');
  const stop=to==='steam'?points[Math.round(n*mandu.station)-4]:courtyard(to).at(0,10);
  const from=p.meshPosition.clone(),a=world.index.nearest(from.x,from.z),b=world.index.nearest(stop.x,stop.z);
  const steps=(b.index-a.index+n)%n+(extra?n:0);
  const offset=(pos,q)=>-(pos.x-q.x)*Math.cos(q.heading)+(pos.z-q.z)*Math.sin(q.heading);
  const lane=Array.from({length:steps+1},(_,j)=>{
    const i=(a.index+j)%n;
    const side=offset(from,a)*Math.max(0,1-j/13)**2+offset(stop,b)*Math.max(0,1-(steps-j)/16)**2;
    const tan=points[(i+1)%n].clone().sub(points[(i-1+n)%n]).setY(0).normalize();
    return points[i].clone().addScaledVector(tan.set(-tan.z,0,tan.x),side);
  });
  const lengths=[0];
  for(let i=1;i<=steps;i++)lengths.push(lengths[i-1]+lane[i].distanceTo(lane[i-1]));
  const pace=lane.map((pt,i)=>{
    if(i<4 || i+4>steps)return 4;
    const u=pt.clone().sub(lane[i-4]).setY(0),v=lane[i+4].clone().sub(pt).setY(0);
    return Math.min(48/3.6,Math.sqrt(3.2*u.length()/Math.max(.001,u.angleTo(v))));
  });
  const clamp=x=>Math.max(-1,Math.min(x,1));
  let near=0,total=0,previous=0,moved=performance.now(),fired=false;
  const last=p.position.clone();
  try {
    while(true){
      const pos=p.position,delta=pos.distanceTo(last);
      if(delta>3)throw Error('Unexpected truck relocation');
      last.copy(pos);total+=delta;
      let best=Infinity,k=near;
      for(let i=Math.max(0,near-2);i<=Math.min(steps,near+6);i++){
        const dist=Math.hypot(lane[i].x-pos.x,lane[i].z-pos.z);
        if(dist<best){best=dist;k=i;}
      }
      if(k>near)moved=performance.now();
      if(best>7 || performance.now()-moved>7500)throw Error('Left route near '+near+' / '+steps);
      near=k;
      const speed=Math.hypot(p.velocity.x,p.velocity.z),remain=lengths[steps]-lengths[near];
      if(remain<2.2 && speed<.65)break;
      const look=4.7+speed*.61;
      let target=near;
      while(target<steps && lengths[target]-lengths[near]<look)target++;
      const dir=lane[target].clone().sub(pos).applyQuaternion(p.quaternion.clone().invert());
      const turn=Math.atan2(6.4*Math.sin(Math.atan2(dir.x,dir.z)),look);
      const lock=p.params.steerLockLow+(p.params.steerLockHigh-p.params.steerLockLow)*Math.min(1,speed/p.params.steerSpeedRef);
      const s=clamp(-turn/lock);
      stick(Math.sign(s)*Math.abs(s)**.8,0);
      let targetSpeed=Math.min((near<27||remain<52?11:extra?48:34)/3.6,Math.sqrt(2.2*Math.max(0,remain-1)));
      for(let i=near;i<steps && lengths[i]-lengths[near]<45;i++){
        const distance=Math.max(0,lengths[i]-lengths[near]-speed*.5);
        targetSpeed=Math.min(targetSpeed,Math.sqrt(pace[i]**2+2*2.6*distance));
      }
      const error=targetSpeed-speed;
      button(7,Math.max(0,clamp(.17+.8*error)));
      button(6,Math.max(0,clamp(-error*.78)));
      const singer=street.near?.id;
      const call=singer && (!night.has(singer) || singer==='fish' && [2,4].includes(night.run.lost));
      fired=!!call&&!fired;
      button(10,fired);
      button(2,extra && !night.has('race') && r.rally.available());
      if(total-previous>250){
        log(to,Math.round(total)+' m',night.count+' stamps',night.run.lost,orders.delivery.quality);
        previous=total;
      }
      await frame();
    }
  }finally{
    stick();
    for(const i of [2,6,7,10])button(i,0);
  }
  log('parked',to,total,orders.delivery.quality);
  return total;
}

export async function steamTrip(){
  const {wait,tap,exit,frame,stick,board,log}=window.pilot;
  const {steam,night}=window.__midnight.runtime;
  await exit();
  for(const site of ['mandu','cake']){
    await wait(()=>steam.available()?.id===site,'steam launch at '+site);
    await tap(2);
    await wait(()=>steam.active,'umbrella opens');
    const f=steam.active;
    while(steam.active){
      const goal=f.gates.find(g=>g.result===null)?.offset??0;
      const delta=goal-f.lateral;
      stick(Math.max(-1,Math.min(1,delta*.46)),.45);
      await frame();
    }
    stick();log(site+' flight',f.hits,f.elapsed);
    if(!night.has('steam'))throw Error('Flight interrupted');
  }
  if(!night.has('cloud'))throw Error('Incomplete scallion slalom');
  await board();
}

export async function concert(){
  const {frame,button,tap,wait}=window.pilot;
  const {runtime:r,hud}=window.__midnight;
  await wait(()=>hud.canSing(),'DJ Dal invitation');
  await tap(2);
  await wait(()=>r.stage==='song','karaoke downbeat');
  while(r.stage==='song'){
    button(10,r.karaoke.notes.some(n=>!n.result && n.at<=r.karaoke.time+.045));
    await frame();
  }
  button(10,0);
  if(r.stage!=='end' || r.karaoke.hits!==20 || r.karaoke.assisted)throw Error('Manual karaoke failed');
}
