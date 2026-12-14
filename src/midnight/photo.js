import * as THREE from 'three';
import { t } from './language.js';
import { SINGERS, STAMPS } from './night.js';
import { portraitAngle } from './photo-angle.js';
import './photo.css';

const { clamp, radToDeg } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);
const two = n => String(n).padStart(2, '0');
const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
const cameraIcon = icon('M3 7h4l2-3h6l2 3h4v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0');
const cardIcon = icon('M2 5h20v14H2Z M2 16l6-6 4 4 3-2 7 6 M17 9h.1');
const resetIcon = icon('M3 11a9 9 0 1 1 2 7 M3 5v6h6');
const exitIcon = icon('M6 6l12 12M18 6 6 18');

// A transparent print layer doubles as the live preview. It only changes
// on resize or when the player switches the postcard border on.
function postcard(canvas, night) {
  const c = canvas.getContext('2d'), {width:w, height:h} = canvas;
  const size = Math.min(w,h), rim = Math.round(size*.022), footer = Math.round(size*.13);
  const paper = night.complete?'#ffe39b':'#fff1d3', ink = '#251939', vermilion = '#d64239', blue = '#185b70';
  c.clearRect(0,0,w,h);
  c.fillStyle = paper;
  c.fillRect(0,0,w,rim); c.fillRect(0,h-footer,w,footer);
  c.fillRect(0,0,rim,h); c.fillRect(w-rim,0,rim,h);
  // Two-colour airmail edge.
  c.save();
  c.beginPath(); c.rect(0,0,w,rim*.46); c.clip();
  c.transform(1,0,-.65,1,0,0);
  for (let i=0; i<w/rim+1; i++) {
    c.fillStyle = i%2 ? blue : vermilion;
    c.fillRect(i*rim,0,rim*.58,rim);
  }
  c.restore();
  c.save();
  c.translate(rim,h-footer); c.scale(footer,footer);
  const width = (w-2*rim)/footer;
  c.textBaseline = 'middle';
  const print = (text,x,y,px,color,limit) => {
    c.font = '900 '+px+'px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    c.fillStyle = color; c.fillText(text,x,y,limit);
  };
  const disk = (x,y,r,color) => {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=color; c.fill();
  };
  // A tiny local postmark and three waves, signed by the courier.
  c.save(); c.translate(.48,.51); c.rotate(-.14);
  disk(0,0,.394,vermilion); disk(0,0,.365,paper); disk(0,0,.337,vermilion);
  c.textAlign = 'center';
  print('목포',0,-.06,.24,paper,.53); print('야식 우편',0,.13,.10,paper,.48);
  c.restore();
  const small = width<10;
  print('오늘 밤도 목포에서',1.06,.4,.31,ink,Math.min(4,width-4.15));
  print(night.complete?'보름달 클럽  ·  보리와 달토끼 드림':'심야 배달  ·  보리 드림',1.08,.72,.176,blue,Math.min(3.7,width-4.15));
  c.lineWidth = .021; c.strokeStyle=blue;
  if (!small) for(let j=0;j<3;j++) {
    c.beginPath();
    for (let i=0;i<=128;i++) c.lineTo(width-4.85+i/80,.36+j*.13+Math.sin(i*Math.PI/32)*.055);
    c.stroke();
  }
  c.textAlign='right';
  print('도장 '+two(night.count)+' / '+STAMPS.length,width-.13,.39,.236,vermilion,2.3);
  SINGERS.forEach((s,i)=>{
    const x=width-.22-(SINGERS.length-1-i)*.338;
    disk(x,.7,.105,ink);
    disk(x,.7,.082,night.has(s.id)?s.color:paper);
  });
  c.restore();
}

export function createPhoto(r) {
  const { camera, renderer, world, player, input, night } = r;
  const root = document.createElement('section');
  root.id = 'midnight-photo'; root.tabIndex = -1; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true');
  const target = new THREE.Vector3(), direction = new THREE.Vector3(), origin = new THREE.Vector3();
  const pointers = new Map(), keys = new Set();
  const source = renderer.domElement;
  let saved, listeners, yaw, pitch, zoom, frame = false, border, mode, previous = 0, pending = false;
  let noteTime = 0, busy = false, device;
  const find = selector => root.querySelector(selector);
  const button = id => find('[data-shot="'+id+'"]');
  function zoomBy(delta) { zoom = clamp(zoom*Math.exp(delta),.34,3.6); }
  function shift(dx,dy) {
    yaw -= dx;
    pitch = clamp(pitch+dy,-.45,1.43);
  }
  function reset() {
    const seat=r.bus?.phase==='ride';
    yaw = player.playerPose.heading-(seat?.87:player.isDriving ? .74 : .3);
    pitch = seat?.27:player.isDriving ? .16 : .075;
    zoom = 1;
    const wide=seat || player.isDriving;
    yaw=portraitAngle(world,target,yaw,pitch,frameDistance(wide),wide);
  }
  function frameDistance(wide) {
    return (wide ? 10.7 : 3.7) / Math.sqrt(Math.min(1,camera.aspect)) / Math.pow(zoom,.65);
  }
  function aim() {
    const driving = player.isDriving || r.bus?.phase==='ride', aspect = Math.min(1,camera.aspect);
    const distance = frameDistance(driving);
    const min = driving ? 4.45 : 1.14, wanted=Math.max(min,distance);
    // Cast a small cross through the lens to avoid poking its corners
    // through the ground, walls or market roofs. Lift over tight corners.
    let range = 0;
    for(let angle=pitch;angle<1.55;angle+=.09) {
      direction.setFromSphericalCoords(1,Math.PI/2-angle,yaw);
      range=wanted;
      for (let i=0;i<5;i++) {
        origin.copy(target);
        if(i===1 || i===2) {
          const dx=i===1 ? .16 : -.16;
          origin.x+=Math.cos(yaw)*dx; origin.z-=Math.sin(yaw)*dx;
        } else if(i>=3) origin.y+=i===3 ? .16 : -.16;
        const hit=world.raycast(origin,direction,range+.19);
        if(hit) range=Math.min(range,Math.max(.2,hit.distance-.19));
      }
      if(range>=min) break;
    }
    if(range<min && saved.framed) return;
    saved.framed=true;
    camera.position.copy(target).addScaledVector(direction,range);
    camera.up.copy(up); camera.lookAt(target);
    camera.fov=clamp(radToDeg(2*Math.atan((driving ? .45 : .418)/Math.sqrt(aspect)/Math.pow(zoom,.35)
      *Math.min(1.55,wanted/range))),23,94);
    camera.zoom=1;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    r.cutaway?.(player,camera,.2);
  }
  function syncFrame() {
    border.hidden=!frame;
    button('frame').setAttribute('aria-pressed',String(frame));
    if(frame) {
      border.width=source.width; border.height=source.height;
      postcard(border,night);
    }
  }
  function say(message) {
    find('output').textContent=message;
    noteTime=2.4;
  }
  function action(id) {
    if(id==='close') return close();
    if(id==='frame') { frame=!frame; syncFrame(); }
    if(id==='reset') reset();
    if(id==='in' || id==='out') zoomBy(id==='in' ? .19 : -.19);
    if(id==='save' && !busy) pending=true;
  }
  function bind() {
    const {signal} = listeners = new AbortController();
    const on=(el,type,fn,extra)=>el.addEventListener(type,fn,{signal,...extra});
    on(root,'click',e=>{
      e.stopPropagation();
      const b=e.target.closest('[data-shot]');
      if(b) action(b.dataset.shot);
    });
    const gap=()=>{
      const [a,b]=pointers.values();
      return Math.max(8,Math.hypot(a.x-b.x,a.y-b.y));
    };
    on(root,'pointerdown',e=>{
      device=e.pointerType==='touch'?'touch':'keyboard';
      if (e.target.closest('button') || e.button!==0 || pointers.size>=2) return;
      root.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    });
    on(root,'pointermove',e=>{
      const p=pointers.get(e.pointerId);
      if(!p)return;
      const old=pointers.size===2?gap():0;
      const x=e.clientX-p.x,y=e.clientY-p.y;
      p.x=e.clientX; p.y=e.clientY;
      if(old) zoomBy(Math.log(gap()/old));
      else shift(4.2*x/innerWidth,2*y/innerHeight);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) on(root,type,e=>pointers.delete(e.pointerId));
    on(root,'wheel',e=>{
      e.preventDefault();
      device='keyboard';
      zoomBy(-clamp(e.deltaY*(e.deltaMode ? .04 : .0016),-.35,.35));
    },{passive:false});
    const shortcuts={Escape:'close',Space:'save',KeyR:'reset',KeyF:'frame'};
    on(window,'keydown',e=>{
      if(e.ctrlKey || e.metaKey || e.altKey) return;
      device='keyboard';
      if(e.code==='Tab') {
        const all=[...root.querySelectorAll('button')], index=all.indexOf(document.activeElement);
        all[(Math.max(index,e.shiftKey?0:-1)+(e.shiftKey?-1:1)+all.length)%all.length].focus();
      } else if(!shortcuts[e.code] && !/^(Key[WASD]|Arrow(Up|Down|Right|Left)|Equal|Minus|Numpad(Add|Subtract))$/.test(e.code)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      keys.add(e.code);
      if(!e.repeat && shortcuts[e.code]) action(shortcuts[e.code]);
    },{capture:true});
    on(window,'keyup',e=>keys.delete(e.code),{capture:true});
    on(window,'blur',()=>{keys.clear();pointers.clear();});
  }
  const padMask = () => input.gamepad?.buttons.reduce((mask,b,i)=>mask | ((b.pressed || b.value>.5) ? 1<<i : 0),0) ?? 0;
  function open() {
    if(saved) return;
    const hidden = ['menu','play-hud','music-ui'].map(id=>document.getElementById(id)).filter(Boolean);
    saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),up:camera.up.clone(),
      fov:camera.fov,zoom:camera.zoom,body:r.truck?.body?.visible,interior:r.interior?.group.visible,
      visible:hidden.filter(el=>!el.hidden)};
    for(const el of hidden) el.hidden=true;
    if(r.truck?.body) r.truck.body.visible=true;
    r.interior?.setVisible(false);
    root.setAttribute('aria-label',t('Photo mode','사진 모드'));
    root.innerHTML='<canvas aria-hidden="true"></canvas>'+
      '<header><b><i></i>'+t('MOKPO  /  CAMERA','목포  /  야간 사진관')+'</b><small></small></header>'+
      '<button data-shot="close">'+exitIcon+t('Back','돌아가기')+'</button>'+
      '<div class="photo-tools">'+
      '<button data-shot="reset" aria-label="'+t('Reset camera','카메라 초기화')+'">'+resetIcon+'</button>'+
      '<button data-shot="out" aria-label="'+t('Zoom out','축소')+'">−</button>'+
      '<span></span><button data-shot="in" aria-label="'+t('Zoom in','확대')+'">+</button>'+
      '<button data-shot="frame">'+cardIcon+t('Postcard','엽서')+'</button>'+
      '<button data-shot="save">'+cameraIcon+t('Save PNG','PNG 저장')+'</button></div>'+
      '<output role="status"></output>';
    document.body.append(root); root.focus({preventScroll:true});
    target.copy(player.activePosition);
    target.y+=player.isDriving ? -.55 : player.isStunting ? .55 : 1.02;
    // Include the tentacles and the passenger in the default portrait.
    if(r.bus?.phase==='ride')target.copy(r.bus.position).y+=2.14;
    mode=''; device=input.mode; previous=padMask(); noteTime=0;
    border=find('canvas');
    bind(); reset(); syncFrame(); update(0);
  }
  function close() {
    if(!saved) return;
    listeners.abort(); root.remove(); pointers.clear(); keys.clear(); pending=false;
    camera.position.copy(saved.position); camera.quaternion.copy(saved.quaternion); camera.up.copy(saved.up);
    camera.fov=saved.fov; camera.zoom=saved.zoom;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if(r.truck?.body) r.truck.body.visible=saved.body;
    r.interior?.setVisible(saved.interior);
    r.cutaway?.(player,camera,.2);
    for(const el of saved.visible) el.hidden=false;
    saved=null; border.width=border.height=0;
    r.returnFromPhoto();
  }
  function update(dt) {
    if(!saved || document.hidden) return;
    const buttons=padMask(), pressed=buttons & ~previous;
    previous=buttons;
    if(pressed&2 || pressed&256) return close();
    if(pressed&1) action('save');
    if(pressed&4) action('frame');
    if(pressed&8) action('reset');
    const pad=input.gamepad;
    const axis=i=>{const v=pad?.axes[i] || 0; return Math.sign(v)*Math.max(0,(Math.abs(v)-.16)/.84);};
    const down=(a,b)=>+(keys.has(a)||keys.has(b));
    shift((axis(2)+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'))*dt*2,
      (down('KeyW','ArrowUp')-down('KeyS','ArrowDown')-axis(3))*dt*1.45);
    zoomBy(dt*1.25*(down('Equal','NumpadAdd')-down('Minus','NumpadSubtract')+
      (pad?.buttons[7]?.value || 0)-(pad?.buttons[6]?.value || 0)));
    if(pressed || axis(2) || axis(3) || pad?.buttons[6]?.value>.1 || pad?.buttons[7]?.value>.1) device='gamepad';
    if(mode!==device) {
      mode=device;
      find('small').textContent=mode==='gamepad'?t('RS orbit · LT / RT zoom · X postcard · Y reset · A save · B back','RS 회전 · LT / RT 줌 · X 엽서 · Y 초기화 · A 저장 · B 뒤로'):
        mode==='touch'?t('Drag to orbit · Pinch to zoom','밀어서 회전 · 두 손가락으로 줌'):
        t('Drag or WASD · Scroll or ± · F postcard · R reset · Space save · Esc back','드래그 또는 WASD · 휠 또는 ± · F 엽서 · R 초기화 · Space 저장 · Esc 뒤로');
    }
    if(frame && (source.width!==border.width || source.height!==border.height)) syncFrame();
    const label=zoom.toFixed(1)+'×';
    if(find('span').textContent!==label) find('span').textContent=label;
    if(noteTime>0 && (noteTime-=dt)<=0) find('output').textContent='';
    aim();
  }
  function afterRender() {
    if(!saved || !pending) return;
    pending=false; busy=true;
    const image=document.createElement('canvas');
    const session=saved;
    function done(success) {
      busy=false;
      image.width=image.height=0;
      if(saved===session) say(success?t('PNG ready','PNG 저장 완료'):t('Could not save PNG','사진을 저장할 수 없어요'));
    }
    try {
      // Copy now, before WebGL releases its default drawing buffer.
      image.width=source.width; image.height=source.height;
      const c=image.getContext('2d');
      c.drawImage(source,0,0);
      if(frame) c.drawImage(border,0,0);
      const filename='Mokpo-'+(frame?'postcard-':'')+new Date().toISOString().replace(/[:.]/g,'-')+'.png';
      image.toBlob(blob=>{
        if(!blob) return done(false);
        const a=document.createElement('a');
        const url=URL.createObjectURL(blob);
        a.href=url; a.download=filename;
        document.body.append(a); a.click(); a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),15000);
        done(true);
      },'image/png');
    } catch { done(false); }
  }
  return {open, close, update, afterRender, get active(){ return !!saved; }};
}
