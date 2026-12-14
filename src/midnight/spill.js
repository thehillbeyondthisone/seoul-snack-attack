import {Vector3} from 'three';

// A dive uses the native horizontal swept capsule. After it touches down,
// don't accelerate toward sprint speed while sliding on a delivery bag.
// Remember an early get-up press. Only the native clear-standing check
// can actually start that transition.
const still=Object.freeze({x:0,y:0}),down=new Vector3(0,-1,0);
export function createSpill(player,step) {
  const origin=new Vector3();
  let request=false,controls,contact=0;
  function reset(){request=false;contact=0;}
  function tick(dt,input,forward) {
    if(!player.isStunting || player.mode!=='onFoot') {
      reset();
      return step(dt,input,forward);
    }
    if(input.pressed('jump') && player.state!=='recovering')request=true;
    if(!controls || Object.getPrototypeOf(controls)!==input) {
      controls=Object.create(input);
      controls.moveAxes=()=>still;
      controls.pressed=key=>key==='jump'?request && contact>.12:input.pressed(key);
    }
    const v=player.velocity,priorY=v.y;
    step(dt,controls,forward);
    if(!player.isStunting)return reset();
    if(player.state==='recovering')request=false;

    // An uphill capsule can rest on its nose while its tail still hovers.
    // Maintain a short contact window for the one-tick seams between faces.
    if(player.grounded)contact+=dt;
    else if(contact>0 && v.y<1 && priorY>-1.8) {
      origin.copy(player.position);origin.y+=.05;
      if(!player.city.raycast(origin,down,.46))contact=0;
      else contact+=dt;
    } else contact=0;
    if(contact<=0)return;
    if(player.state==='dive'){
      // The solver's short ground snap can land a dive with zero penetration
      // and no impact event. It still has a real surface to slide along.
      player.state='tumble';player.stuntTime=0;
      player.tumbleImpact=Math.max(.25,Math.min(1,-priorY*.1));
    }
    const speed=Math.hypot(v.x,v.z);
    if(speed>0){
      const friction=player.state==='recovering'?14:player.phys.wetness>.5?4.7:6.5;
      const keep=Math.max(0,1-friction*dt/speed);
      v.x*=keep;v.z*=keep;
    }
  }
  return {tick,reset,get waiting(){return request;}};
}
