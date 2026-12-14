// Resolve all impacts from this render frame into a single short effect.
// Do not sustain vibration or send commands to inactive controllers.
const presets={
  bell:[36,.06,.19],fling:[92,.37,.25],pop:[94,.46,.27],
  dish:[40,.17,.21],hit:[115,.57,.33],ring:[56,.09,.29],note:[28,.04,.18],
  land:[76,.39,.19],serve:[102,.22,.36],
};
function optional(action) {
  try {action()?.catch?.(()=>{});} catch { /* Pad lost focus or disconnected. */ }
}
export function createRumble(input,prefs) {
  let motor=null,device,until=0,pending=null;
  function pulse(name,scale=1) {
    if(!prefs.rumble || input.mode!=='gamepad')return;
    const [ms,low,high]=presets[name];
    const value=(low+high)*Math.min(1.3,Math.max(0,scale));
    if(value>0 && (!pending || value>pending.value))pending={ms,value,low:low*scale,high:high*scale};
  }
  function stop() {
    if(motor && until>performance.now())optional(()=>motor.reset?.());
    motor=pending=null;device=undefined;until=0;
  }
  function flush(paused) {
    const actuator=input.gamepad?.vibrationActuator;
    if(paused || input.mode!=='gamepad' || !prefs.rumble || !actuator?.playEffect) {stop();return;}
    const e=pending;
    pending=null;
    // Some browsers provide a new Gamepad snapshot on every poll.
    // Cancel an active effect only on an actual controller change.
    if(motor && device!==input.gamepad.index)stop();
    if(!e)return;
    const now=performance.now();
    if(until>now+12)return;
    motor=actuator;
    device=input.gamepad.index;
    until=now+e.ms;
    optional(()=>motor.playEffect('dual-rumble',{duration:e.ms,startDelay:0,
      strongMagnitude:Math.min(.72,e.low),weakMagnitude:Math.min(.52,e.high)}));
  }
  return {pulse,flush,stop};
}
