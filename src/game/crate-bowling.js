import { isBowlingLaunch } from './harbor-bowling-layout.js';

export const BOWLING_THROWS=2;
const upY=q=>1-2*(q.x*q.x+q.z*q.z);
export function bowlingPinDown(pose,home) {
  return !!pose&&(upY(pose.quaternion)<.62||Math.hypot(pose.position.x-home[0],pose.position.z-home[1])>.6);
}

// Session-only rules. Input starts a shot; only resulting physical poses score.
export class CrateBowling {
  constructor({layout,pins,crates,onResult=()=>{}}) {
    Object.assign(this,{layout,pins,crates,onResult});this.best=0;this.rounds=0;this.reset();
  }
  reset() {
    this.state='ready';this.throws=0;this.down=new Set();this.elapsed=0;this.still=0;
    this.result='';this.shotHandle=null;
  }
  get score(){return this.down.size;}
  tryThrow(handle,position,{getPose,allowed=true}={}) {
    if(!allowed||!this.crates.includes(handle)||!isBowlingLaunch(this.layout,position)||['result','dirty'].includes(this.state))return false;
    if(this.throws>=BOWLING_THROWS)return false;
    if(!this.throws&&this.pins.some(p=>bowlingPinDown(getPose(p.handle),p.home))){this.state='dirty';return false;}
    this.throws++;this.state='rolling';this.elapsed=0;this.still=0;this.shotHandle=handle;
    return true;
  }
  cancelShot() {
    if(this.state==='rolling')this.state='dirty';
    this.shotHandle=null;
  }
  step(dt,{getPose,heldHandle,paused=false,allowed=true}) {
    if(paused)return;
    if(!allowed){this.cancelShot();return;}
    if(this.state!=='rolling')return;
    this.elapsed+=dt;
    let moving=false;
    for(const pin of this.pins){
      const pose=getPose(pin.handle);
      // A carried pin is never a bowled pin.
      if(pin.handle!==heldHandle&&bowlingPinDown(pose,pin.home))this.down.add(pin.handle);
      if(pose&&(pose.speed>.35||pose.spin>.7))moving=true;
    }
    const projectile=getPose(this.shotHandle);
    if(projectile&&projectile.speed>.35)moving=true;
    this.still=!moving?this.still+dt:0;
    if(this.elapsed<1.1)return;
    if(this.score===this.pins.length||(this.still>.65||this.elapsed>=7)){
      if(this.score===this.pins.length||this.throws===BOWLING_THROWS){
        this.state='result';this.rounds++;this.best=Math.max(this.best,this.score);
        this.result=this.score===this.pins.length?(this.throws===1?'FRESH STRIKE!':'CLEAN SPARE!'):`${this.score} / ${this.pins.length} · THE FISH ARE JUDGING`;
        this.onResult({score:this.score,throws:this.throws,label:this.result,best:this.best});
      }else this.state='ready';
      this.shotHandle=null;
    }
  }
}
