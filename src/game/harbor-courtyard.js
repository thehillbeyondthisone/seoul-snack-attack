import * as THREE from 'three';
import { CourtyardDiscovery } from './courtyard-discovery.js';

export class HarborCourtyard {
  constructor({city,player,orders,hud,audio}) {
    Object.assign(this,{city,player,orders,hud,audio});this.layout=city.metadata.courtyard;
    const root=city.tiles[0].root;
    const nodes=this.layout.animatedNodes;
    this.head=root.getObjectByName(nodes.head);this.tail=root.getObjectByName(nodes.tail);
    this.chime=root.getObjectByName(nodes.chime);this.heart=root.getObjectByName(nodes.heart);
    if(!this.head||!this.tail||!this.chime||!this.heart)throw new Error('Courtyard is missing its authored animated parts');
    this.rest=new Map([this.head,this.tail,this.chime,this.heart].filter(Boolean).map(o=>[o,{q:o.quaternion.clone(),p:o.position.clone(),s:o.scale.clone()}]));
    this.time=0;this.petTime=0;this.pets=0;
    this.tracker=new CourtyardDiscovery(this.layout,()=>{
      hud?.toast?.('고양이 샛길을 발견했습니다',"Cat’s Cut discovered · A little local knowledge.");audio?.event('courtyard-chime');
    });
    this.prompt=document.createElement('div');this.prompt.id='harbor-courtyard-prompt';this.prompt.hidden=true;
    this.prompt.style.cssText='position:fixed;bottom:24%;left:50%;transform:translateX(-50%);z-index:47;padding:10px 16px;background:#163b33ee;color:#f5e3ba;border:1px solid #c6b18c;border-radius:5px;font:600 13px Segoe UI;text-align:center;pointer-events:none';
    this.prompt.setAttribute('role','status');this.prompt.textContent='Chairman Mackerel · E / X: say hello';document.body.append(this.prompt);
  }
  reset() {this.tracker.cancel();this.petTime=0;this.prompt.hidden=true;}
  canPet() {
    const p=this.player.position,l=this.layout;
    if(this.player.mode!=='onFoot'||this.player.isStunting||this.player.heldProp!=null||this.orders.paused||!['idle','offered','freePlay'].includes(this.orders.state)||this.petTime>0)return false;
    const target=new THREE.Vector3(...l.cat),from=p.clone().add(new THREE.Vector3(0,1.1,0));
    if(Math.hypot(p.x-l.petPoint[0],p.z-l.petPoint[2])>1.15||Math.abs(p.y-l.origin[1])>.5)return false;
    const dir=target.sub(from),d=dir.length();return !this.city.raycast(from,dir.normalize(),Math.max(0,d-.35));
  }
  pet() {
    if(!this.canPet())return false;
    this.petTime=2.6;this.pets++;this.audio?.event('courtyard-purr');
    this.hud?.toast?.('통행료를 받았습니다',"One pat. Passage approved.");return true;
  }
  update(dt,input,paused=false) {
    this.prompt.hidden=paused||!this.canPet();if(paused)return;
    this.time+=dt;this.petTime=Math.max(0,this.petTime-dt);
    this.tracker.update(this.player.position,{onFoot:this.player.mode==='onFoot'});
    if(!this.prompt.hidden&&input.pressed('accept'))this.pet();
    const l=this.layout,p=this.player.position,near=this.player.mode==='onFoot'&&Math.hypot(p.x-l.cat[0],p.z-l.cat[2])<4;
    const greeting=this.petTime>0?Math.sin((2.6-this.petTime)*5)*.18:0;
    const rotate=(o,axis,angle)=>{if(!o)return;o.quaternion.copy(this.rest.get(o).q).multiply(new THREE.Quaternion().setFromAxisAngle(axis,angle));};
    rotate(this.head,new THREE.Vector3(0,1,0),near?.22+greeting:Math.sin(this.time*.7)*.025);
    rotate(this.tail,new THREE.Vector3(1,0,0),Math.sin(this.time*(this.petTime>0?7:1.4))*(this.petTime>0?.22:.035));
    rotate(this.chime,new THREE.Vector3(0,0,1),Math.sin(this.time*1.7)*.06+greeting*.5);
    if(this.heart) {
      this.heart.visible=this.petTime>0;
      if(this.heart.visible){const t=1-this.petTime/2.6,r=this.rest.get(this.heart);this.heart.position.copy(r.p).add(new THREE.Vector3(0,.8*t,0));this.heart.scale.copy(r.s).multiplyScalar(Math.sin(Math.PI*t)*1.5);}
    }
  }
}
