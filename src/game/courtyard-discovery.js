// Require an actual foot traversal through the interior, in either direction.
// No currency, saved state or reward from merely standing/warping near the cat.
export class CourtyardDiscovery {
  constructor(layout,onDiscover=()=>{}) {this.layout=layout;this.onDiscover=onDiscover;this.reset();}
  reset() {this.discovered=false;this.traversals=0;this.cancel();}
  cancel() {this.direction=0;this.stage=0;this.previous=null;}
  update(position,{onFoot=true,paused=false}={}) {
    if(paused)return;
    const p=Array.isArray(position)?position:[position.x,position.y,position.z],l=this.layout,b=l.discoveryBounds;
    if(!onFoot||p.some((v,i)=>v<b.min[i]||v>b.max[i])) {this.cancel();return;}
    if(this.previous&&Math.hypot(...p.map((v,i)=>v-this.previous[i]))>3) {this.cancel();this.previous=p.slice();return;}
    this.previous=p.slice();
    const near=c=>Math.hypot(p[0]-c[0],p[2]-c[2])<1.15&&Math.abs(p[1]-c[1])<.6;
    if(!this.direction) {
      if(near(l.checkpoints[0]))this.direction=1;
      else if(near(l.checkpoints[2]))this.direction=-1;
      this.stage=0;return;
    }
    if(this.stage===0&&near(l.checkpoints[1]))this.stage=1;
    const end=this.direction===1?l.checkpoints[2]:l.checkpoints[0];
    if(this.stage===1&&near(end)) {
      this.traversals++;const first=!this.discovered;this.discovered=true;
      this.direction=-this.direction;this.stage=0;
      if(first)this.onDiscover();
    }
  }
}
