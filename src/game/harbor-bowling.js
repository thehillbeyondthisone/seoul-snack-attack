import * as THREE from 'three';
import { CrateBowling, BOWLING_THROWS } from './crate-bowling.js';

export class HarborBowling {
  constructor({scene,city,player,props,orders,audio}) {
    Object.assign(this,{scene,city,player,props,orders,audio});this.layout=city.metadata.bowling;
    const byId=new Map(props.placements.map(p=>[p.id,p]));
    const pins=this.layout.pins.map(p=>({handle:byId.get(p.id)?.handle,home:p.point}));
    const crates=this.layout.crates.map(p=>byId.get(p.id)?.handle);
    if([...pins.map(p=>p.handle),...crates].some(h=>h==null))throw new Error('Crate Club requires all eight native bodies');
    this.handles=[...pins.map(p=>p.handle),...crates];
    this.game=new CrateBowling({layout:this.layout,pins,crates,onResult:()=>audio?.event('accept')});
    const previous=player.onPlayAction;
    player.onPlayAction=(type,data={})=>{
      previous?.(type,data);
      if(type==='throw')this.game.tryThrow(data.handle,player.position,{getPose:h=>props.world.getPose(h),allowed:this.available()});
      if(type==='reset'||type==='vehicle')this.game.cancelShot();
    };
    this.unlisten=props.onReset(()=>this.game.reset());
    this.paint=new THREE.Group();this.paint.name='Crate Club court paint';scene.add(this.paint);
    const material=new THREE.MeshBasicMaterial({color:0x3fd2e6,transparent:true,opacity:.75,depthWrite:false});
    const y=this.layout.groundY+.012,[x,z]=this.layout.center;
    const stripe=(cx,cz,w,d)=>{
      const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),material);
      mesh.position.set(cx,y,cz);mesh.renderOrder=3;this.paint.add(mesh);
    };
    for(const side of [-1,1])stripe(x+1.5,z+side*2.5,11,.055);
    stripe(this.layout.foulX,z,.09,5);
    for(const pin of this.layout.pins){
      const mark=new THREE.Mesh(new THREE.RingGeometry(.24,.27,24).rotateX(-Math.PI/2),material);
      mark.position.set(pin.point[0],y,pin.point[1]);mark.renderOrder=3;this.paint.add(mark);
    }
    const arrow=new THREE.Shape();arrow.moveTo(-.45,-.25);arrow.lineTo(.35,-.25);arrow.lineTo(.35,-.55);arrow.lineTo(.95,0);arrow.lineTo(.35,.55);arrow.lineTo(.35,.25);arrow.lineTo(-.45,.25);arrow.closePath();
    const cue=new THREE.Mesh(new THREE.ShapeGeometry(arrow).rotateX(-Math.PI/2),material);
    cue.position.set(x+.1,y,z);cue.renderOrder=3;this.paint.add(cue);
    const style=document.createElement('style');style.textContent=`
      #harbor-bowling[hidden]{display:none!important}
      #harbor-bowling{position:fixed;right:18px;bottom:105px;z-index:48;box-sizing:border-box;width:278px;max-width:calc(100vw - 32px);padding:14px 16px;background:#10251ff2;color:#fff2db;border:1px solid #8ab6a388;border-top:3px solid #ffd873;font:12px/1.45 'Segoe UI',sans-serif}
      #harbor-bowling .hb-place{color:#b4ccc0;font-size:10px;letter-spacing:.1em}
      #harbor-bowling h2{font-size:19px;margin:3px 0 7px}
      #harbor-bowling output{display:block;font-size:18px;font-weight:700;color:#ffd873}
      #harbor-bowling p{margin:7px 0}
      #harbor-bowling button{background:#29463b;border:1px solid #b8cdbb;color:#fff2db;padding:7px 10px;font:600 12px 'Segoe UI';cursor:pointer}
      #harbor-bowling button:disabled{opacity:.55;cursor:default}
      #harbor-bowling .hb-best{color:#b4ccc0;font-size:11px}
      @media(max-width:700px){#harbor-bowling{right:10px;bottom:170px;width:246px;padding:10px 12px}}
    `;document.head.append(style);
    this.panel=document.createElement('aside');this.panel.id='harbor-bowling';this.panel.hidden=true;
    this.panel.setAttribute('aria-label','Harbor crate bowling');
    this.panel.innerHTML='<div class="hb-place">QUAY SERVICE COURT · 상자 볼링</div><h2>Naru Crate Club</h2><output data-score aria-live="polite"></output><div data-throws></div><p data-state></p><p>H / D-pad down: grab, then throw.<br>Face the fish crates from behind the cyan line.</p><button type="button" data-rerack>Rerack · E / X at stand</button><p class="hb-best" data-best></p>';
    document.body.append(this.panel);
    this.panel.querySelector('button').addEventListener('click',()=>this.rerack());
  }
  available() {
    return !this.orders.paused&&this.player.mode==='onFoot'&&['idle','offered','freePlay'].includes(this.orders.state);
  }
  nearStand() {
    const p=this.player.position,l=this.layout;
    return this.player.mode==='onFoot'&&Math.hypot(p.x-l.resetPoint[0],p.z-l.resetPoint[1])<=2
      &&Math.abs(p.y-l.groundY)<1&&!this.player.isStunting;
  }
  rerack() {
    if(!this.available()||!this.nearStand())return false;
    if(this.handles.includes(this.player.heldProp))this.player._dropHeld();
    this.props.resetHandles(this.handles);this.game.reset();return true;
  }
  beforePhysics() {
    // Ordinary props sleep until approached. A flying crate must meet all six
    // pins even when the courier is beyond their small proximity-wake radius.
    if(this.available()&&this.game.state==='rolling')for(const pin of this.game.pins)this.props.world.wake(pin.handle);
  }
  step(dt) {
    this.game.step(dt,{getPose:h=>this.props.world.getPose(h),heldHandle:this.player.heldProp,allowed:this.available()});
  }
  update(dt,input,paused) {
    const p=this.player.activePosition,l=this.layout;
    this.panel.hidden=paused||this.player.mode!=='onFoot'||Math.hypot(p.x-l.center[0],p.z-l.center[1])>15||Math.abs(p.y-l.groundY)>2;
    if(paused)return;
    const ready=this.available()&&this.nearStand();
    if(ready&&input.pressed('accept'))this.rerack();
    const game=this.game,available=this.available();
    const score=`${game.score} / 6 CRATES`;
    const remaining=Math.max(0,BOWLING_THROWS-game.throws);
    const throws=`${remaining} ${remaining===1?'THROW':'THROWS'} LEFT`;
    const state=!available?'Finish your delivery, then come bowl.':game.state==='result'?game.result
      :game.state==='dirty'?'Rack disturbed. Rerack at the gold button.'
      :game.state==='rolling'?'Cargo in motion…'
      :game.throws?'One more throw. Pick up either wooden crate.':'Two wooden crates. Six fish crates. Go make a mess.';
    for(const [selector,text] of [['[data-score]',score],['[data-throws]',throws],['[data-state]',state],['[data-best]',`SESSION BEST ${game.best} / 6 · ${game.rounds} ROUNDS`]]){
      const node=this.panel.querySelector(selector);if(node.textContent!==text)node.textContent=text;
    }
    this.panel.querySelector('button').disabled=!ready;
  }
}
