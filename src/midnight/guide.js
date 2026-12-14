import * as THREE from 'three';
import { byId } from './night.js';
import { roadPaint } from './arrows.js';
import { bendSigns } from './bends.js';
import { t } from './language.js';
import { drawChart,createRadarBase } from './chart.js';
import {FIELD,PLUNGE,TURN} from './sauna-site.js';

const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
// Prefer the shorter approach unless the player is already heading around
// the other side of the loop. Both road arcs reach both shop aprons.
export function createRoute(index) {
  const pts=index.points, n=pts.length-1;
  const lengths=[0];
  for(let i=1;i<=n;i++) lengths.push(lengths[i-1]+pts[i].distanceTo(pts[i-1]));
  const arc=q=>lengths[q.index]+q.t*(lengths[q.index+1]-lengths[q.index]);
  const total=lengths[n];
  const nearest=p=>{
    const q=index.nearest(p.x,p.z);
    return q.distance<48?q:index.nearest(p.x,p.z,true);
  };
  const offset=(p,q)=>-(p.x-q.x)*Math.cos(q.heading)+(p.z-q.z)*Math.sin(q.heading);
  const normal=pts.map((p,i)=>{
    const t=pts[(i+1)%n].clone().sub(pts[(i+n-1)%n]);
    return new THREE.Vector3(-t.z,0,t.x).normalize();
  });
  // Follow the same progressive merge as the loaded truck on both forecourts.
  let goal,station;
  return (start,end,heading)=>{
    const direct=distance(start,end);
    if(direct<34) return {distance:direct,path:[start,end],ahead:end};
    if(!goal?.equals(end)) {goal=end.clone();station=nearest(end);}
    const a=nearest(start), b=station;
    const forward=(arc(b)-arc(a)+total)%total;
    const reverse=total-forward;
    const along=Number.isFinite(heading)?Math.cos(heading-a.heading):0;
    const dir=Math.abs(forward-reverse)<total*.42 && Math.abs(along)>.48 ? Math.sign(along) : forward<reverse?1:-1;
    const path=[start];
    const enter=a.distance>3?offset(start,a):0;
    const leave=b.distance>3?THREE.MathUtils.clamp(offset(end,b),-10,10):0;
    const steps=(dir*(b.index-a.index)+n)%n;
    const index=dir===1?a.index:a.index+1;
    for(let j=1;j<=steps;j++) {
      const i=(index+dir*j+n)%n;
      const side=enter*Math.max(0,1-j/13)**2+leave*Math.max(0,1-(steps-j)/16)**2;
      path.push(side?pts[i].clone().addScaledVector(normal[i],side):pts[i]);
    }
    path.push(end);
    return {path,dir,index,distance:a.distance+b.distance+Math.min(dir>0?forward:reverse,total),
      ahead:path[Math.min(path.length-1, a.distance>7?8:14)]};
  };
}

// Keep the projected shop arrow clear of dialogue and the road controls.
// Cache screen-space obstacles when a HUD panel changes size or visibility.
// Driving updates only the desired point and never forces a layout read.
function markerPlacement(tag) {
  const hud=document.getElementById('play-hud'), icon=tag.querySelector('i');
  const panels=document.querySelectorAll('#docket,#show,#rally,#award,#combo,#corner,#cab,#context,#powers,#gear,#touch-controls .touch-stick,#touch-controls .touch-actions');
  let width=0,height=0,w=0,h=0,boxes=[],goal;
  const occupied=(x,y)=>boxes.some(b=>x>b.left && x<b.right && y>b.top && y<b.bottom);
  function paint() {
    if(!goal || !width || !w || tag.hidden)return;
    const gx=goal.x*width,gy=goal.y*height;
    const x=THREE.MathUtils.clamp(gx,w,width-w),y=THREE.MathUtils.clamp(gy-h,h,height-h);
    let tx=x,ty=y;
    if(occupied(x,y)){
      // The nearest free center is on a panel edge or at the intersection
      // of two edges. Expand each panel by the label's half-extents first.
      const xs=[x],ys=[y];
      for(const b of boxes){xs.push(b.left,b.right);ys.push(b.top,b.bottom);}
      let best=Infinity;
      for(const a of xs)for(const b of ys){
        if(a<w || a>width-w || b<h || b>height-h)continue;
        const d=(a-x)**2+(b-y)**2;
        if(d<best && !occupied(a,b)){tx=a;ty=b;best=d;}
      }
    }
    const side=goal.edge || Math.abs(tx-gx)>Math.abs(ty-gy);
    const arrow=side?((goal.edge?goal.x<.5:gx<tx)?'◀':'▶'):ty>gy?'▲':'▼';
    if(icon.textContent!==arrow){
      icon.textContent=arrow;
      tag.classList.toggle('below',arrow==='▲');
    }
    tag.style.left=tx+'px';tag.style.top=(ty+h)+'px';
  }
  const observer=new ResizeObserver(()=>{
    width=hud.clientWidth;height=hud.clientHeight;
    w=tag.offsetWidth/2;h=tag.offsetHeight/2;
    boxes=[];
    if(!w || !width)return;
    const origin=hud.getBoundingClientRect();
    for(const panel of panels){
      const r=panel.getBoundingClientRect();
      if(r.width && r.height)boxes.push({left:r.left-origin.left-w-6,right:r.right-origin.left+w+6,
        top:r.top-origin.top-h-6,bottom:r.bottom-origin.top+h+6});
    }
    paint();
  });
  for(const el of [hud,tag,...panels])observer.observe(el);
  return (x,y,edge)=>{goal={x,y,edge};paint();};
}

export function createGuide({world,street,player,physics,night,orders,camera,bowl,lost,scene,rally,steam,shoal,sauna,bus}) {
  const radar=document.getElementById('radar'), tag=document.getElementById('gps');
  const placeMarker=markerPlacement(tag), meters=tag.querySelector('span');
  const doors=world.entrances.map(e=>({asset:e.asset,id:e.asset==='patchwork-pocha'?'pocha':'moon',
    get name(){return e.asset==='patchwork-pocha'?t('Patchwork Pocha','밤참 분식'):t('Moon Hotteok','달밤 호떡');},point:new THREE.Vector3(...e.position)}));
  const {planters,toss,lookout}=world.activityLayout;
  const singers=street.singers.map(s=>({...s,get name(){return byId[s.id].name;}}));
  const sites=[...doors,...singers,{id:'crate',point:toss.home,get name(){return t('Crate court','상자 던지기');}},
    {id:'lookout',point:lookout.route[0],get name(){return t('Harbor walk','항구 산책로');}},
    {id:'bowl',point:bowl.start,get name(){return t('Crate Club','상자 볼링장');}},
    {id:'pots',point:planters[0].point,get name(){return t('Perilla pots','깻잎 화분');}}];
  const moon=doors.find(d=>d.id==='moon');
  const points=world.index.points, truck={id:'truck',point:new THREE.Vector3(),get name(){return t('Your truck','내 트럭');}};
  const bounds=new THREE.Box3().setFromPoints(points);
  const spa={id:'sauna',point:new THREE.Vector3(PLUNGE.x,3.2,PLUNGE.z),get name(){return t('Salt Sauna','소금찜질방');}};
  const turn=points[TURN.q];
  const galchi={id:'galchi',point:points[33],get name(){return t('Silver Hairtail Market','은갈치 야시장');}};
  sites.push(spa,galchi);
  bounds.expandByPoint(spa.point);
  // A singer and its bus stop are only 16–20 m apart. Use one list
  // shortcut instead of covering the six singer hit targets on the chart.
  // Once selected keep the stop fixed even as the player passes another.
  function nearestStop(pos){
    const stop=bus.route.stops.reduce((a,b)=>distance(a.drop,pos)<distance(b.drop,pos)?a:b);
    return {id:'bus',point:stop.drop,get name(){return t('Bus 08 · ','08번 · ')+byId[stop.id].name;}};
  }
  const flats={id:'shoal',point:new THREE.Vector3(-115,.04,550),get name(){return t('Tidal flats','갯벌');}};
  if(shoal) {
    sites.push(flats);
    for(const s of shoal.spots)bounds.expandByPoint(s.point);
  }
  const center=bounds.getCenter(new THREE.Vector3());
  const span=Math.max(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)+135;
  const radarBase=createRadarBase(world,center,span);
  const route=createRoute(world.index);
  const signs=bendSigns(world,scene);
  const arrows=roadPaint(world,scene,signs.approaches);
  let pin=null, elapsed=1, remaining=0, trackingCase=false, trackingFish=false, atSea=false;
  const rescued=singers.find(s=>s.id==='fish');
  function rescuePin(){
    if(shoal.complete)return null;
    if(shoal.count===5)return rescued;
    const spot=shoal.nearest();
    return {id:'shoal',point:spot.point,get name(){return flats.name;}};
  }
  function pathTo(pos,dest,heading){
    // West of the lanterns there is no road. Leave road paint at the bend,
    // including when rejoining after a soak or coming from the southern bay.
    const west=p=>p.x<TURN.x-11 && Math.abs(p.z-FIELD.z)<58;
    if(west(dest.point)){
      if(west(pos) || distance(pos,turn)<14 || distance(pos,dest.point)<34)
        return {path:[pos,dest.point],distance:distance(pos,dest.point),ahead:dest.point};
      const road=pathTo(pos,{point:turn},heading);
      road.path.push(dest.point);
      road.distance+=distance(turn,dest.point);
      return road;
    }
    if(west(pos)){
      const road=pathTo(turn,dest);
      return {path:[pos,...road.path],distance:distance(pos,turn)+road.distance,ahead:turn};
    }
    const beach=dest.id==='shoal';
    if(!beach && pos.z<493)return route(pos,dest.point,heading);
    // Keep street directions on real asphalt. The last section across
    // the mudflat uses the compass and radar instead of painted chevrons.
    if(beach) {
      if(pos.z>457 && pos.x<40 && pos.x>-275 || pos.z>490)
        return {path:[pos,dest.point],distance:distance(pos,dest.point),ahead:dest.point};
      const exit=points[dest.point.x< -145?67:10];
      const road=route(pos,exit,heading);
      road.path.push(dest.point);
      road.distance+=distance(exit,dest.point);
      return road;
    }
    const back=points[pos.x< -114?67:10];
    const road=route(back,dest.point);
    return {path:[pos,...road.path],ahead:back,distance:distance(pos,back)+road.distance};
  }
  function casePin() {
    const slip=lost.snapshot();
    if (slip.stage===3)return {id:'pier',point:lookout.view,get name(){return t('Harbor view','항구 전망대');}};
    return sites.find(s=>s.id===slip.target);
  }
  function target() {
    const job=orders.delivery;
    const position=player.activePosition;
    truck.point.copy(physics.meshPosition);
    if(bus?.active)return null;
    if (steam.active) return steam.active.end;
    if (rally?.target) return rally.target;
    if (street.ghost?.target) return street.ghost.target;
    if (pin) return pin;
    if (sauna?.inField && !(job?.state==='delivering' && night.run.job!=='supper'))return null;
    if (job?.active) return doors.find(d=>d.asset===job.site.id);
    if (night.ready && !night.has('star')) return moon;
    if (!night.has('supper') && !night.run.job) return doors.find(d=>d.id==='pocha');
    const unvisited=singers.filter(s=>!night.has(s.id));
    if (night.singers<3 && !player.isDriving && distance(truck.point,position)>8) return truck;
    return unvisited.sort((a,b)=>distance(a.point,position)-distance(b.point,position))[0] || null;
  }
  function draw(canvas, full=false,current=null,preview) {
    const c=canvas.getContext('2d'), width=canvas.width;
    const p=player.playerPose, active=target();
    const dest=preview?(preview==='truck'?truck:preview==='bus'?nearestStop(p.position):sites.find(s=>s.id===preview)):active;
    const markers=full?[]:null;
    let metres=0;
    const origin = full ? center : p.position;
    const flight=steam.active;
    const size = full ? span : flight ? 188 : player.isDriving ? 158 : 61;
    const scale = width/size;
    const view=camera.getWorldDirection(new THREE.Vector3());
    const heading=full ? 0 : Math.atan2(view.x,-view.z);
    const project = v=>{
      const x=(v.x-origin.x)*scale,z=(v.z-origin.z)*scale;
      return [width/2 + x*Math.cos(heading) + z*Math.sin(heading),width/2 + z*Math.cos(heading) - x*Math.sin(heading)];
    };
    function dot(pt,r,fill,line,w=3) {
      c.beginPath(); c.arc(...pt,r,0,Math.PI*2);
      if(fill) {c.fillStyle=fill;c.fill();}
      if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke();}
    }
    if(full)drawChart(c,{width,world,project,full});
    else radarBase(c,origin,heading,scale);
    c.beginPath();
    points.forEach((v,i)=>{const pt=project(v);if(!i)c.moveTo(...pt);else c.lineTo(...pt);});
    c.lineCap='round'; c.lineJoin='round';
    c.strokeStyle=full?'#9482a1':'#362143'; c.lineWidth=Math.max(15,10*scale); c.stroke();
    c.strokeStyle='#f4e7c8'; c.lineWidth=Math.max(9,8*scale); c.stroke();
    c.save();
    c.beginPath();c.moveTo(...project(turn));c.lineTo(...project(spa.point));
    c.setLineDash([5,8]);c.strokeStyle='#ffb2b7';c.lineWidth=full?5:8;c.stroke();
    c.restore();
    if(flight && !preview) {
      metres=flight.length-flight.progress;
      const gates=flight.gates.filter(g=>!g.result);
      c.beginPath(); c.moveTo(...project(p.position));
      for(const gate of gates)c.lineTo(...project(gate.point));
      c.lineTo(...project(flight.dest));
      c.strokeStyle='#fff9d8';c.lineWidth=full?5:4;c.stroke();
      for(const gate of gates)dot(project(gate.point),full?9:10,'#3a2646','#ffcf29',4);
    } else if(dest) {
      const line=current ?? pathTo(p.position,dest,p.driving?p.heading:null);
      metres=line.distance;
      c.beginPath();
      line.path.forEach((v,i)=>{const pt=project(v);if(!i)c.moveTo(...pt);else c.lineTo(...pt);});
      c.lineWidth=full?5:Math.max(5,scale*1.2);c.strokeStyle='#fd4480';c.stroke();
    }
    c.textAlign='center'; c.textBaseline='middle';
    for (const d of sites) {
      const pt=project(d.point), singer=d.index!=null;
      if(full && (singer || doors.includes(d) || d===flats || d===spa || d===galchi))markers.push({id:d.id,x:pt[0],y:pt[1]});
      if(d===galchi){
        dot(pt,full?18:13,'#342052','#7effe9',3);
        c.save();c.translate(...pt);if(!full)c.scale(.71,.71);
        c.fillStyle='#ff6884';c.fillRect(-12,-9,24,6);
        c.fillStyle='#fff4bb';
        for(const x of [-12,-4,4])c.fillRect(x,-9,4,6);
        c.fillRect(-10,-3,3,11);c.fillRect(7,-3,3,11);c.fillRect(-10,5,20,4);
        c.restore();
      } else if(d===spa){
        if(!full && sauna)for(const egg of sauna.eggs){
          if(!egg.cool)dot(project(egg.center),9,'#ffbf53','#623241',3);
        }
        dot(pt,full?18:15,'#a3295c','#ffbbcc',3);
        c.save();c.translate(...pt);
        c.beginPath();c.ellipse(0,5,10,4,0,0,Math.PI);
        for(const x of [-6,0,6]){
          c.moveTo(x,1);c.bezierCurveTo(x+4,-3,x-4,-4,x,-9);
        }
        c.strokeStyle='#fff9de';c.lineWidth=2.8;c.stroke();c.restore();
      } else if(d===flats){
        for(const s of shoal.spots){
          const pt=project(s.point);
          if(!shoal.rescued(s))dot(pt,full?7:13,'#ffb836','#ffefad',3);
        }
        if(full){
          dot(pt,18,'#116a89','#a6fff3',3);
          c.save();c.translate(...pt);c.fillStyle='#ffc347';
          c.beginPath();c.ellipse(-3,0,9,6,0,0,Math.PI*2);c.fill();
          c.beginPath();c.moveTo(4,0);c.lineTo(11,-6);c.lineTo(11,6);c.fill();
          dot([-7,-1],2,'#40243d');c.restore();
        }
      } else if (singer) {
        dot(pt,full?19:15,d.color,'#201931',4);
        c.fillStyle='#201931';c.font='900 23px Arial';
        c.fillText(night.has(d.id)?'✓':d.index+1,...pt);
      } else if (doors.includes(d)) {
        dot(pt,full?22:15,'#ff5c81','#fff0ce');
        if (full) {
          c.font='900 21px Arial'; c.lineWidth=6;c.strokeStyle='#211832';c.fillStyle='#fff0ce';
          const y=pt[1]+(d.id==='moon'?-46:48);
          c.strokeText(d.name,pt[0],y); c.fillText(d.name,pt[0],y);
        }
      } else if(!full) dot(pt,7,'#ffd356');
    }
    if(bus && (!full || dest?.id==='bus' || bus.active)){
      for(const stop of bus.route.stops){
        if(full && stop.drop!==dest?.point)continue;
        const pt=project(stop.drop);
        dot(pt,full?16:10,'#126963','#fff4d6',2);
        c.fillStyle='#fff4d6';c.font=full?'900 17px Arial':'900 12px Arial';
        c.fillText('08',...pt);
      }
      if(!bus.active && bus.wet>.05)dot(project(bus.position),8,'#ff7a62','#fff4d6',2);
    }
    const echo=street.ghost?.echo.mesh;
    if(echo?.visible)dot(project(echo.position),full?13:10,'#148487','#9afff1',4);
    if (!player.isDriving) dot(project(truck.point),12,'#c5a5ff','#fff0ce');
    if (dest) {
      const pt=project(dest.point);
      if (!full) {
        const dx=pt[0]-width/2,dy=pt[1]-width/2;
        const k=Math.min(1,(width/2-25)/Math.hypot(dx,dy));
        pt[0]=width/2+k*dx; pt[1]=width/2+k*dy;
      }
      dot(pt,full?29:19,null,'#ff5186',6);
      dot(pt,full?34:23,null,'#fff9dd',2);
    }
    c.save();
    c.translate(...project(p.position));c.rotate(Math.PI-p.heading-heading);
    c.beginPath();c.moveTo(0,-22);c.lineTo(16,16);c.lineTo(0,9);c.lineTo(-16,16);c.closePath();
    c.fillStyle='#42f3d8';c.fill();c.lineWidth=4;c.strokeStyle='#221739';c.stroke();
    c.restore();
    if(full)return {markers,dest,distance:metres};
  }
  function update(dt,clean=false) {
    const pos=player.activePosition;
    const showRoad=player.isDriving && night.preferences.directions && !clean;
    signs.update(player.playerPose,showRoad);
    if(shoal?.inlet && !atSea && !pin && !shoal.complete)trackingFish=true;
    atSea=!!shoal?.inlet;
    if(trackingFish){
      pin=rescuePin();
      if(!pin)trackingFish=false;
    }else if (trackingCase) pin=casePin();
    else if (!steam.active && pin && (pin.id==='bus'?bus.active || !!bus.available():
      distance(pos,pin.point)<3 || pin===spa && sauna?.inField)) pin=null;
    const dest=target();
    remaining=0;
    tag.hidden=!dest || !!steam.active;
    const line=dest && !steam.active?pathTo(pos,dest,player.isDriving?player.playerPose.heading:null):null;
    arrows.update(showRoad?line:null);
    if(clean){elapsed=1;return;}
    if (steam.active)remaining=Math.max(0,Math.round(steam.active.length-steam.active.progress));
    else if (dest) {
      remaining=Math.round(line.distance);
      const d=remaining;
      const q=line.ahead.clone();q.y+=q.equals(dest.point)?(dest.index!=null?8:2.9):1.1;
      q.applyMatrix4(camera.matrixWorldInverse);
      const behind=q.z>-.2;
      const sign=Math.sign(q.x)||1;
      q.applyMatrix4(camera.projectionMatrix);
      const edge=behind || Math.abs(q.x)>.82;
      const px=edge ? sign*.82 : q.x;
      const py=edge ? .04 : THREE.MathUtils.clamp(q.y,-.32,.53);
      tag.hidden=line.distance<=2 || (line.ahead!==dest.point && !edge && pos.z<493 && line.ahead!==turn);
      const label=`${d} m`;
      if(meters.textContent!==label)meters.textContent=label;
      if(!tag.hidden)placeMarker(.5+px*.5,.5-py*.5,edge);
    }
    elapsed+=dt;
    if (elapsed>1/25) {elapsed=0; draw(radar,false,line);}
  }
  return {moon,sites,doors,draw,update,target,truck,signs,get remaining(){return remaining;},
    get pinned(){return pin;},
    get trackingCase(){return trackingCase;},
    get trackingFish(){return trackingFish;},
    set(id) {
      trackingFish=!!(shoal && id==='shoal' && !shoal.complete);
      trackingCase=id==='lost' && !night.has('lost');
      if(trackingFish)return pin=rescuePin();
      if (trackingCase) return pin=casePin();
      const name=byId[id]?.target || id;
      if(name==='bus')return pin=nearestStop(player.activePosition);
      pin=name==='truck'?truck:sites.find(s=>s.id===name) || null;
      return pin;
    }};
}
