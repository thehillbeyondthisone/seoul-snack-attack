import * as THREE from 'three';
import { byId } from './night.js';
import { t } from './language.js';
import { createSprintSigns } from './sprint-signs.js';

// Gimbap rolls toward the next two singers in the direction the truck is
// facing. The driver always owns the wheel, including at the starting line.
export function createRally({scene,world,player,night,street,racer,notice,say,radio}) {
  const {points,nearest}=world.index;
  const singers=street.singers, home=singers.find(s=>s.id==='roll');
  const signs=scene && typeof HTMLCanvasElement!=='undefined'?createSprintSigns({scene,world,home}):null;
  const n=points.length-1;
  const metres=[0], up=new THREE.Vector3(0,1,0);
  for(let i=1;i<=n;i++)metres.push(metres[i-1]+points[i].distanceTo(points[i-1]));
  const length=metres[n],wrap=d=>(d%length+length)%length;
  const at=q=>metres[q.index]+q.t*(metres[q.index+1]-metres[q.index]);
  const place=s=>metres[Math.round(n*s.station)];
  const tangent=points.slice(0,n).map((p,i)=>
    points[(i+1)%n].clone().sub(points[(i+n-1)%n]).setY(0).normalize());
  const pace=tangent.map((t,i)=>{
    const angle=tangent[(i+2)%n].angleTo(tangent[(i+n-2)%n]);
    return THREE.MathUtils.clamp(Math.sqrt(34/(angle+.001)),5.6,10.6);
  });
  const pos=new THREE.Vector3(), direction=new THREE.Vector3(), side=new THREE.Vector3();
  const pose={position:pos,heading:0,speed:0,beat:0,reduced:false};
  let race=null,wait=0,coast=null;
  const available=()=>!race && !street.ghost?.active && wait<=0 && player.isDriving && player.activePosition.distanceTo(home.point)<22;
  function start() {
    if(!available())return false;
    const {position,heading}=player.playerPose;
    const q=nearest(position.x,position.z);
    if(q.distance>9) {notice(t('Meet Gimbap on the road','도로 위에서 김밥을 만나세요'));return true;}
    const dir=Math.cos(heading-q.heading)>0?1:-1;
    const [gate,finish]=[1,2].map(i=>singers[(home.index+dir*i+singers.length)%singers.length]);
    const start=at(q), until=s=>wrap(dir*(place(s)-start));
    race={dir,gate,finish,start,mid:until(gate),length:until(finish),split:false,runner:3,speed:1.5,
      distance:0,seconds:0,last:start,wrong:0};
    coast=null;
    signs?.react('start',home,dir);
    say('roll',t(`Catch me if you can! Past ${gate.ko}, all the way to ${finish.ko}!`,
      `잡을 수 있으면 잡아 봐요! ${gate.ko} 지나서 ${finish.ko}까지!`));
    radio.sound('bell');
    return true;
  }
  function finish(win,message,crossed=false) {
    if(crossed){
      signs?.react('finish',race.finish,race.dir);
      // If we're side by side, let Gimbap roll clear of the finish line.
      // Outcomes and the next objective are immediate, even in a close race.
      if(racer.group && Math.abs(race.distance-race.runner)<22)coast={...race,age:0};
    } else signs?.reset();
    if(win){
      night.record('lead',Math.max(.01,race.length-race.runner));
      night.stamp('race');
      radio.sound('sell');
      say('roll',t('You got me! Take both end pieces. They’re the best part.', '졌어요! 제일 맛있는 꼬다리 두 개, 다 드릴게요.'));
    } else if(message) {
      radio.sound('page');
      if(crossed)say('roll',t('I won! One more? I’ve got enough rice for another lap.', '제가 이겼어요! 한 판 더 어때요? 밥은 넉넉히 지어 놨어요.'));
    }
    if(message)notice(message);
    wait=1;
    race=null;
    if(!coast)racer.hide();
  }
  function segment(d) {
    let lo=0, hi=n;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(metres[mid]<=d)lo=mid;else hi=mid;
    }
    return lo;
  }
  function update(dt,beat=0) {
    wait=Math.max(0,wait-dt);
    // The time trial uses the same singer. Keep its own start clear.
    if(!race && street.ghost?.active){coast=null;signs?.reset();racer.hide();return;}
    signs?.update(dt,player.activePosition,race,beat,night.preferences.reduced,player.isDriving);
    if(coast && (coast.age+=dt)>1.95)coast=null;
    if(!race && !coast && player.activePosition.distanceToSquared(home.point)>100*100) {
      racer.hide();return;
    }
    const r=race||coast, dir=r?.dir ?? 1;
    let atMetre=place(home);
    if(coast){
      r.speed*=Math.exp(-dt*.84);
      r.runner+=dt*r.speed;
      atMetre=wrap(r.start+dir*r.runner);
    } else if(r){
      if(!player.isDriving)return finish(false,t('Gimbap wins by walkover','트럭에서 내렸어요 · 김밥의 기권승!'));
      const p=player.activePosition, q=nearest(p.x,p.z);
      if(q.distance>12)return finish(false,t('Off the course · meet Gimbap to retry','코스 이탈 · 김밥에게 돌아가 재도전하세요'));
      const delta=wrap(at(q)-r.last+length/2)-length/2;
      if(Math.abs(delta)>Math.max(4,dt*58))return finish(false,t('Race interrupted','경주가 중단됐어요'));
      const previous=r.distance;
      r.distance+=delta*dir;
      r.last=at(q);r.seconds+=dt;
      r.wrong=delta*dir<-.03?r.wrong+dt:Math.max(0,r.wrong-dt);
      if(r.distance< -20 || r.wrong>2.5)return finish(false,t('Wrong way · meet Gimbap to retry','역주행 · 김밥에게 돌아가 재도전하세요'));
      if(!r.split && r.distance>=r.mid && q.distance<9) {
        r.split=true;
        signs?.react('split',r.gate,dir);
        radio.chime(6);radio.chime(7,.13);
        notice(t('Last stretch · ','마지막 구간 · ')+byId[r.finish.id].name);
      }
      if(r.distance>=r.mid+15 && !r.split)return finish(false,t('Missed the first singer','첫 번째 가수를 지나쳤어요'));
      const here=segment(wrap(r.start+dir*r.runner));
      const goal=Math.min(pace[here],pace[(here+dir*3+n)%n]+1.5);
      r.speed=THREE.MathUtils.damp(r.speed,goal,1.25,dt);
      const travel=r.speed*dt;
      // Compare both racers at the instant the truck crossed the line.
      // A slow frame can contain both crossings. Preserve the driver's tie.
      if(r.distance>=r.length && q.distance<9) {
        const fraction=previous<r.length?(r.length-previous)/(r.distance-previous):1;
        const rivalAtLine=r.runner+fraction*travel;
        if(rivalAtLine<=r.length+1e-8){
          r.runner=Math.min(r.length,rivalAtLine);
          r.seconds-=dt*(1-fraction);
          r.distance=r.length;
          const margin=r.length-r.runner, seconds=r.seconds.toFixed(2);
          const victory=margin<.05?t('By a sesame seed!','깨 한 톨 차이로 승리!'):
            t(`First by ${margin.toFixed(1)} m`,`${margin.toFixed(1)}m 차로 승리!`);
          return finish(true,victory+' · '+seconds+t(' s','초'),true);
        }
      }
      r.runner+=travel;
      if(r.runner>=r.length)return finish(false,t('Gimbap wins · meet at singer 6 for a rematch','김밥 승리! · 6번 가수에게 돌아가 재도전하세요'),true);
      atMetre=wrap(r.start+dir*r.runner);
    }
    const k=segment(atMetre), fraction=(atMetre-metres[k])/(metres[k+1]-metres[k]);
    direction.lerpVectors(tangent[k],tangent[(k+1)%n],fraction).normalize().multiplyScalar(dir);
    side.crossVectors(up,direction);
    pos.lerpVectors(points[k],points[k+1],fraction).addScaledVector(side,r?-2.8*dir:-3.3);
    if(r)pose.heading=Math.atan2(direction.x,direction.z);
    else {
      // Gimbap wears its face on the trailing side. Watch the approaching
      // courier from the shoulder whichever way they're travelling.
      const p=player.activePosition;
      const angle=Math.atan2(pos.x-p.x,pos.z-p.z);
      const change=Math.atan2(Math.sin(angle-pose.heading),Math.cos(angle-pose.heading));
      pose.heading+=change*(racer.group?.visible?1-Math.exp(-dt*6):1);
    }
    pose.speed=r?.speed ?? 0;pose.reduced=night.preferences.reduced;pose.beat=beat;
    pose.coast=coast?.age||0;
    racer.update(dt,pose);
  }
  return {start,update,available,reset(){
    if(race)finish(false);
    if(coast){coast=null;racer.hide();}
    signs?.reset();
  },
    get current(){return race;},get target(){return race ? (race.split?race.finish:race.gate):null;}};
}
