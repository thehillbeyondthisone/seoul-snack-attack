// Uses the real courier controller; one initial setup and continuous input.
export function walkHarborCourtyard({player,city,T,layout,reverse=false,sprint=false,onStep}) {
  const route=layout.route.map(p=>new T.Vector3(...p));if(reverse)route.reverse();
  player._setMode('onFoot');player.state='idle';player.velocity.set(0,0,0);
  player.position.copy(route[0]);player.position.y=city.findGround(player.position.x,player.position.z)?.point.y??route[0].y;
  player.group.position.copy(player.position);player.grounded=true;
  const dt=1/120,neutral={pressed:()=>false,moveAxes:()=>({x:0,y:0}),held:()=>false};
  for(let i=0;i<120;i++)player.updateFixed(dt,neutral,new T.Vector3(0,0,1));
  let seconds=0,travel=0,maxCorrection=0,last=player.position.clone(),maxSpeed=0;
  for(let j=1;j<route.length;j++){
    const target=route[j];let reached=false;
    for(let i=0;i<12*120;i++){
      const dir=target.clone().sub(player.position).setY(0),d=dir.length();
      if(d<.22){reached=true;break;}
      player.updateFixed(dt,{...neutral,moveAxes:()=>({x:0,y:1}),held:k=>sprint&&k==='sprint'},dir.normalize());
      const moved=player.position.distanceTo(last);travel+=moved;maxCorrection=Math.max(maxCorrection,moved);last.copy(player.position);seconds+=dt;maxSpeed=Math.max(maxSpeed,Math.hypot(player.velocity.x,player.velocity.z));
      onStep?.(player,dt);
    }
    if(!reached)return {complete:false,reverse,sprint,stuckAt:j,position:player.position.toArray(),target:target.toArray(),seconds,travel};
  }
  for(let i=0;i<120;i++){player.updateFixed(dt,neutral,new T.Vector3(0,0,1));onStep?.(player,dt);}
  return {complete:true,reverse,sprint,seconds:+seconds.toFixed(2),metres:+travel.toFixed(2),maxStep:+maxCorrection.toFixed(3),maxSpeed:+maxSpeed.toFixed(2),final:player.position.toArray(),grounded:player.grounded};
}
