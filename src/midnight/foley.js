import { mulberry32 } from '../core/rng.js';

const rate=24000, tau=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x); return x*x*(3-2*x);};
const sin=Math.sin, exp=Math.exp;
const decay=(t,len)=>t<0 ? 0 : Math.min(1,1700*t)*exp(-t/len);
const bell=(t,center,width)=>exp(-(((t-center)/width)**2));

// A short pressure pulse. The trapped pocket gets smaller as it vents,
// so its resonance rises quickly before dying away.
function bubble(t,f,sweep,len) {
  if(t<0 || t>len*6)return 0;
  const phase=f*(t+sweep*(t-.012*(1-exp(-t/.012))));
  return sin(tau*phase)*decay(t,len);
}

// One-shot recordings synthesized in memory, once per AudioContext. Each
// sample is mono with clean endpoints. Playback rate and stereo position
// vary at the source rather than costing a permanent bank of audio nodes.
function soundBank(ctx) {
  const buffers=new Map();
  function render(name,length,voice) {
    const buffer=ctx.createBuffer(1,Math.round(length*rate),rate);
    const out=buffer.getChannelData(0), rand=mulberry32(out.length+91);
    let low=0, mid=0, bright=0, peak=.001;
    for(let i=0;i<out.length;i++) {
      const t=i/rate, n=rand()*2-1;
      low+=(n-low)*.052;
      mid+=(n-mid)*.26;
      bright+=(n-bright)*.7;
      const fade=Math.min(1,t*1250,(out.length-i-1)/(rate*.018));
      out[i]=fade*voice(t,low,mid-low,bright-mid,n-bright,rand);
      peak=Math.max(peak,Math.abs(out[i]));
    }
    for(let i=0;i<out.length;i++) out[i]/=peak;
    buffers.set(name,buffer);
    return buffer;
  }
  return name=>{
    if(buffers.has(name)) return buffers.get(name);
    if(name==='step' || name==='grit' || name==='wet') {
      const grit=name==='grit', wet=name==='wet';
      let crack=0;
      return render(name,.157,(t,l,m,h,air,r)=>{
        // Rubber heel, toe then a tiny scuff. The second transient moves
        // up in pitch on wet ground and breaks into grit off the asphalt.
        if(r()<.008) crack=r();
        crack*=.96;
        const thud=sin(tau*t*(109+130*exp(-t*49)))+.48*sin(1367*t);
        const heel=(.78*thud+l*1.23+m*.91+h*.28)*decay(t,.019);
        const toe=(.5*thud+.24*sin(2292*t)+m*.74+h*.44)*decay(t-.037,.013);
        const scrape=(m*.28+h*.16+air*.08)*bell(t,.05,.024);
        const grains=crack*(m+h+air)*bell(t,.071,.055);
        const rubber=sin(tau*t*(562+t*1740)+.53*sin(t*181))*bell(t,.062,.012);
        return heel+toe+scrape+(grit ? grains*1.16 : wet ? (h*.47+air*.27+grains*.37)*bell(t,.066,.038) : .081*rubber);
      });
    }
    if(name==='land' || name==='tumble') {
      const roll=name==='tumble';
      return render(name,roll ? .51 : .32,(t,l,m,h)=>{
        const hit=decay(t,.05)+.56*decay(t-.066,.032)+(roll ? .46*decay(t-.175,.053) : 0);
        const padded=.52*sin(tau*t*(72+67*exp(-t*31)))+1.8*l+m*1.4+h*.24;
        const cloth=(.83*m+.4*h)*bell(t,.093,roll ? .117 : .044);
        // The food case rattles when Bori rolls over a shoulder.
        const clink=(sin(5840*t)+.43*sin(9100*t))*(decay(t-.12,.015)+.6*decay(t-.214,.021));
        return padded*hit+cloth+(roll ? .39*clink : 0);
      });
    }
    if(name==='canopy') return render(name,.54,(t,l,m,h,air)=>{
      const silk=(1.3*m+2*l)*bell(t,.132,.074)+(h+.54*air)*bell(t,.193,.052);
      const spring=(.65*sin(tau*t*(395+55*t))+.52*sin(4540*t))*decay(t,.026);
      const snap=(sin(721*t)+2*m+2*l)*decay(t-.165,.045);
      return silk+spring+snap;
    });
    if(name==='cup' || name==='peel') {
      // Wet rubber peeling off the road, then a short hollow pop and
      // a smaller second sucker. Vary the spacing as well as the size.
      const small=name==='peel';
      return render(name,small?.171:.214,(t,l,m,h)=>{
        const u=t-(small?.022:.033);
        const pull=(1.25*l+.54*m+.18*h)*bell(u,-.009,.013);
        const body=bubble(u,small?324:187,.78,small?.009:.014);
        const lip=bubble(u-.003,small?655:453,.6,.006);
        const release=(.68*l+1.16*m+.54*h)*decay(u,.018);
        const bead=bubble(u-(small?.056:.031),small?871:546,.36,.008);
        const runoff=(.89*l+.86*m+.32*h)*bell(u,.049,.041);
        return pull+.68*body+.26*lip+release+.18*bead+.46*runoff;
      });
    }
    if(name==='swell' || name==='spray'){
      // A pair of independent sheets of water, not a duplicated mono
      // splash. One leads with the bow wave, the other trails into foam.
      const bow=name==='swell';
      let gap=bow?.07:.138,age=1,size=0,hz=0;
      return render(name,bow?.742:.887,(t,l,m,h,air,r)=>{
        if(t>=gap){
          age=0;size=.2+.8*r();hz=(bow?254:534)*(1+r()*1.8);
          gap+=.019+r()*(.032+t*.13);
        }
        age+=1/rate;
        const wash=(bow?l*1.7+.76*m:.79*l+.88*m+.4*h)*bell(t,bow?.139:.205,.105);
        const foam=(.79*m+.72*h+.22*air)*bell(t,bow?.21:.339,.156);
        const drops=size*(.58*bubble(age,hz,.42,.011)+(m+h)*decay(age,.009));
        return smooth(t/.08)*(wash+foam*.62+drops*smooth((.79-t)/.36));
      });
    }
    if(name==='shower' || name==='drum') {
      // A diffuse hiss outdoors, with isolated hits on the metal truck
      // roof or canopy. Alternate stereo positions and overlap the tails.
      const shelter=name==='drum';
      let ring=0,age=0,drop=0;
      return render(name,shelter?2.96:3.12,(t,l,m,h,air,r)=>{
        if(r()<.002) {ring=(shelter?440:910)*(1+r()*1.25);age=0;drop=.15+r()*.84;}
        age+=1/rate;
        const ping=(sin(tau*ring*age)+.49*sin(tau*ring*2.3*age)+m*3.2)*drop*decay(age,shelter?.018:.009);
        const mist=shelter?l*.95+m*.22:l*.66+m*.43+h*.19+air*.1;
        return (mist+ping*(shelter?.58:.22))*sin(Math.PI*t/(shelter?2.96:3.12));
      });
    }
    if(name==='pan') {
      // Droplets hitting a hot griddle, in small irregular clusters.
      let bubble=0;
      return render(name,2.24,(t,l,m,h,air,r)=>{
        const fry=.3+bell(t,.46,.21)+.54*bell(t,1.37,.39);
        if(r()<.0033*fry) bubble=.22+r()*.78;
        bubble*=.978;
        const oil=(.11*m+.35*h+.47*air)*fry+(m+h+air)*bubble*1.86;
        const spatula=.38*(sin(7111*t)+.58*sin(10949*t)+.44*sin(17368*t))*
          (.58*decay(t-1.526,.039)+decay(t-1.65,.081));
        return (oil+spatula)*smooth(t/.23)*smooth((2.24-t)/.53);
      });
    }
    if(name==='horn') {
      // A slow brass swell with two slightly beating pipes.
      let phase=0;
      return render(name,2.85,(t,l,m)=>{
        phase+=tau/rate*(123.5-3.2*exp(-t*6)-.52*t+.1*sin(13*t));
        const a=sin(phase)+.43*sin(phase*2.006)+.28*sin(phase*3)+.09*sin(phase*5.001);
        const b=.68*sin(phase*1.494)+.27*sin(phase*2.979);
        return (a+b+.12*l+.04*m)*smooth(t/.37)*exp(-Math.max(0,t-1.18)*2.55);
      });
    }
    if(name==='gull') {
      let phase=0;
      return render(name,1.16,(t,l,m,h)=>{
        const u=t<.594 ? t : (t-.594)*1.39;
        const bend=737+325*bell(u,.115,.105)-174*u+15*sin(119*u);
        phase+=tau/rate*(t<.594 ? 1 : 1.09)*(bend+13*m);
        const call=sin(phase)+.65*sin(phase*2)+.28*sin(phase*3)+.26*m+.21*h;
        return call*(.62+.18*sin(163*t))*smooth(u/.064)*smooth((.5-u)/.356)*(t<.594 ? 1 : .68);
      });
    }
    return render(name,1.29,t=>{
      // Two groups of chirps. Slight upward bend on each wing stroke.
      const u=t%.65, v=u%.051;
      const env=bell(v,.025,.011)*smooth((.229-u)/.11);
      return (sin(tau*v*(3660+2200*v))+.15*sin(tau*v*7302))*env;
    });
  };
}

// The same shoulder offsets as octo-art. Let the two leading cups carry
// the rhythm and occasionally hear the curl behind them release too.
const strokes=[
  {phase:0,side:1,z:1.79,weight:1},
  {phase:1.28+1.64,side:-1,z:.625,weight:.9},
  {phase:1.64,side:-1,z:1.79,weight:.48},
  {phase:3*1.28+Math.PI,side:1,z:-1.79,weight:.53},
];

export function createFoley({world,physics,player,gear,camera,bus}) {
  const doors=world.entrances;
  const harbor=doors.find(d=>d.districtId==='mokpo-pickup').position;
  const hill=doors.find(d=>d.districtId==='mokpo-upper').position;
  const random=mulberry32(8181), sounding=new Set();
  let context, output, sample, disposed=false, live=false;
  let phase=0, air=0, fall=0, cooldown=0, open=false, roll=false;
  let pan=.34, gull=2.7, horn=14.5, insects=1.64;
  let rain=0,side=1;
  const sea=mulberry32(380811);
  let tide,submerged=false,rest=0;
  function quiet() {
    if(!live) return;
    live=false;
    tide=undefined;rest=0;
    rain=0;
    for(const voice of sounding) {
      const now=context.currentTime, gain=voice.level.gain;
      gain.setValueAtTime(gain.value,now);
      gain.linearRampToValueAtTime(0,now+.009);
      voice.source.stop(now+.011);
    }
    sounding.clear();
  }
  function sound(name,gain,side=0,pitch=1) {
    if(gain<.001 || sounding.size>=7) return;
    const source=context.createBufferSource(), level=context.createGain();
    const stereo=context.createStereoPanner?.();
    source.buffer=sample(name);
    source.playbackRate.value=pitch;
    level.gain.value=gain;
    source.connect(level);
    if(stereo) {
      stereo.pan.value=side;
      level.connect(stereo).connect(output);
    } else level.connect(output);
    const voice={source,level};
    sounding.add(voice);
    source.onended=()=>{
      source.disconnect(); level.disconnect(); stereo?.disconnect();
      sounding.delete(voice);
    };
    source.start();
  }
  function bori(dt) {
    if(player.isDriving || bus?.active) {open=roll=false; air=fall=0; return;}
    const speed=Math.hypot(player.velocity.x,player.velocity.z);
    const canopy=gear?.umbrella?.open ?? false;
    const tumble=player.state==='tumble';
    if(canopy && !open) sound('canopy',.132,-.06,.95+.1*random());
    open=canopy;
    cooldown=Math.max(0,cooldown-dt);
    if(tumble && !roll) {
      sound('tumble',.163,.11*(player.tumbleSide || 1),.91+.16*random());
      cooldown=.38;
    }
    roll=tumble;
    if(player.grounded) {
      if(air>.11 && fall>1.6 && cooldown<=0) {
        sound('land',.071+.108*smooth(fall/10),0,.93+random()*.14);
        cooldown=.17;
      }
      air=fall=0;
    } else {
      air+=dt;
      fall=Math.max(fall,-player.velocity.y);
    }
    // Follow the courier rig's leg phase, including the slower idle cycle.
    const previous=Math.floor(phase/Math.PI);
    phase+=dt*Math.min(15.4,Math.max(4.8,speed*3.4));
    if(previous===Math.floor(phase/Math.PI) || !player.grounded || player.isStunting || speed<.75 || cooldown>0) return;
    const side=previous%2 ? .098 : -.098;
    const hard=world.surfaceAt(player.position).id==='asphalt';
    const material=!hard ? 'grit' : physics.wetness>.5 ? 'wet' : 'step';
    sound(material,.049+.045*smooth(speed/5.8),side,.95+side*.3+random()*.13);
  }
  function octopus(dt) {
    const last=tide;
    tide=bus.tide;
    if(last===undefined || tide<last)submerged=bus.wet<.34;
    if(bus.wet<.18)submerged=true;
    const surface=submerged && bus.wet>=.4;
    if(surface)submerged=false;
    rest=Math.max(0,rest-dt);
    // Follow the actual waterline, even when the driver and the coach
    // dip underground. Never accumulate missed strokes outside earshot.
    const p=player.isDriving?physics.position:player.position;
    const {position:q,forward}=bus.pose;
    const x=q.x-p.x,z=q.z-p.z,y=q.y-p.y;
    const d2=x*x+z*z+y*y;
    if(d2>=32*32 || sounding.size>=6)return;
    const volume=smooth((32-Math.sqrt(d2))/26)*(player.isDriving?.78:1);
    const right=camera.matrixWorld.elements;
    function panAt(side,along) {
      const dx=x+forward.x*along+forward.z*side,dz=z+forward.z*along-forward.x*side;
      return .85*(dx*right[0]+dz*right[2])/Math.max(2.1,Math.hypot(dx,dz));
    }
    if(surface){
      sound('swell',volume*.093,panAt(1.4,1.78),.89+.18*sea());
      if(sounding.size<6)sound('spray',volume*.061,panAt(-1.4,-1.7),.94+.16*sea());
      rest=.25;
    }
    if(rest>0 || bus.wet<.6 || bus.speed<.9 || last===undefined || tide<=last || tide-last>1)return;
    const speed=clamp(bus.speed/11.5);
    for(const arm of strokes){
      if(Math.floor((last+arm.phase)/tau)===Math.floor((tide+arm.phase)/tau))continue;
      if(arm.weight<.6 && sea()>.47)continue;
      const gain=volume*arm.weight*smooth((bus.wet-.6)/.4)*(.023+.035*speed);
      const pitch=.76+.22*speed+.24*sea();
      sound(sea()<.43?'peel':'cup',gain*(.7+.3*sea()),panAt(arm.side*1.24,arm.z),pitch);
      rest=.112;
      break;
    }
  }
  function neighborhood(dt) {
    const {x,y,z}=player.isDriving ? physics.position : player.position;
    const right=camera.matrixWorld.elements;
    const city=player.isDriving ? .68 : 1;
    if(physics.wetness>.5 && (rain-=dt)<=0) {
      const sheltered=player.isDriving || gear?.umbrella?.open;
      side=-side;
      const rush=player.isDriving ? clamp((physics.speedKmh||0)/72) : 0;
      const pitch=.94+random()*.12+rush*.07;
      sound(sheltered?'drum':'shower',(sheltered?.039:.049)+rush*.018,side*.59,pitch);
      rain=1.45/pitch;
    }
    const port=smooth((z-harbor[2]+91)/121);
    const ridge=smooth((y-hill[1]+13)/16)*(1-port);
    let close=null, distance=17;
    for(const door of doors) {
      const [a,b,c]=door.position;
      const gap=Math.hypot(x-a,y-b,z-c);
      if(gap<distance) {close=door.position; distance=gap;}
    }
    if(close && (pan-=dt)<=0) {
      const side=((close[0]-x)*right[0]+(close[2]-z)*right[2])/Math.max(1,distance);
      sound('pan',city*.076*smooth((17-distance)/13),side*.62,.89+.24*random());
      pan=2.48+2.2*random();
    }
    if(port>.19 && (gull-=dt)<=0) {
      sound('gull',city*.031*port,random()*1.35-.675,.87+random()*.25);
      gull=15+random()*13;
    }
    if(port>.44 && (horn-=dt)<=0) {
      sound('horn',city*.043*port,.43*right[2],.98+random()*.04);
      horn=34+random()*19;
    }
    if(ridge>.22 && (insects-=dt)<=0) {
      sound('insects',city*.012*ridge,random()*1.32-.66,.91+random()*.17);
      insects=4.2+random()*6.5;
    }
  }
  function update(dt,{ctx,master,paused=false}={}) {
    if(disposed) return;
    // An online context can remain suspended until the first audio gesture.
    // Do not queue a backlog of footsteps to play when it resumes.
    if(!ctx || !master || paused || ctx.state==='closed' ||
      (ctx.state && ctx.state!=='running' && !ctx.startRendering)) {quiet();return;}
    if(ctx!==context || master!==output) {
      quiet(); context=ctx; output=master;
      sample=soundBank(ctx);
    }
    if(!(dt>0)) return;
    live=true;
    bori(dt); neighborhood(dt);
    if(bus)octopus(dt);
  }
  function dispose() {
    quiet(); disposed=true;
    context=output=sample=null;
  }
  return {update,dispose};
}
