import {mulberry32} from '../core/rng.js';

const rate=24000, block=128, tau=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));

// Render four short one-shots while the band loads, before the first beat.
// Each mode is a damped rotation with a separate attack. A skin also has a
// quick downward pitch bend as the tension relaxes after contact.
function voices() {
  function make(duration,modes,noise,skin) {
    const n=Math.round(rate*duration);
    const out=new Float32Array(n);
    for(const [hz,weight,decay,attack=.0008,delay=0] of modes) {
      const angle=tau*hz/rate, fall=Math.exp(-1/(rate*decay)), rise=Math.exp(-1/(rate*attack));
      const c=Math.cos(angle)*fall, s=Math.sin(angle)*fall;
      let x=0,y=weight,soft=1;
      for(let i=Math.round(delay*rate);i<n;i++){
        out[i]+=x*(1-soft);
        const v=x*c+y*s;
        y=y*c-x*s;x=v;soft*=rise;
      }
    }
    if(skin) {
      const [hz,detune,decay]=skin;
      const fall=Math.exp(-1/(rate*decay)), relax=Math.exp(-1/(rate*.023));
      let level=1,phase=0,bend=detune;
      for(let i=0;i<n;i++) {
        out[i]+=level*Math.sin(phase);
        phase+=tau*(hz+bend)/rate;
        bend*=relax;level*=fall;
      }
    }
    const random=mulberry32(n+87);
    const hissFade=Math.exp(-1/(rate*(skin ? .012 : .023)));
    const grainFade=Math.exp(-1/(rate*(skin ? .031 : .18)));
    let bass=0,mid=0,high=0,hiss=noise,grain=skin ? .48 : .17,reflection=0,peak=.001;
    for(let i=0;i<n;i++){
      const white=2*random()-1;
      bass+=.065*(white-bass);mid+=.25*(white-mid);high+=.75*(white-high);
      const contact=hiss*(high-mid+.13*(white-high))+grain*(mid-bass);
      hiss*=hissFade;grain*=grainFade;
      // Quiet early reflections on the shopfronts, always behind the attack.
      const walls=(i>283 ? .085*out[i-283] : 0)+(i>799 ? .052*out[i-799] : 0);
      reflection+=.44*(walls-reflection);
      const edge=clamp(Math.min(i/26,(n-1-i)/Math.min(840,n*.13)));
      out[i]=(out[i]+contact+reflection)*edge*edge*(3-2*edge);
      peak=Math.max(peak,Math.abs(out[i]));
    }
    // Peak remaining in each block, used for a shared headroom budget. No
    // compressor lookahead, latency or permanent processing on the mix bus.
    const tail=new Float32Array(Math.ceil(n/block));
    let remaining=0;
    for(let i=n-1;i>=0;i--){
      out[i]/=peak;
      remaining=Math.max(remaining,Math.abs(out[i]));
      tail[Math.floor(i/block)]=remaining;
    }
    return {out,tail};
  }
  return {
    // A padded mallet followed by the slow bloom of close bronze modes.
    jing:make(1.32,[
      [114,.55,.046,.0015],[825,.15,.029],[1520,.08,.032],
      [157,.88,.405,.026],[160.6,.68,.39,.045],[271,.63,.31,.017],
      [363,.51,.34,.023],[367.7,.46,.27,.033],[527,.31,.29,.041],
      [633,.26,.254,.056],[772,.22,.28,.044],[1195,.16,.16,.026],
      [1213,.14,.15,.037],[1646,.16,.153,.021],[1851,.13,.14,.024],
      [2182,.15,.16,.028],[2293,.15,.12,.016],[2622,.13,.12,.031],
      [2635,.11,.15,.028],[3086,.115,.11,.021],[3567,.10,.083,.018],
      [3824,.092,.11,.019],[4291,.067,.099,.027],[4975,.08,.063,.01],
    ],.64),
    // Low and high heads of the janggu. A short stick rebound on the high
    // side answers the hollow resonance of the low side.
    low:make(.41,[
      [171,.52,.07],[255,.38,.053],[340,.22,.058],[534,.23,.034],
      [813,.14,.026],[1264,.15,.018],[2182,.21,.008],
    ],1.26,[108,153,.078]),
    high:make(.29,[
      [348,.59,.054],[459,.43,.045],[692,.34,.026],[1064,.32,.017],
      [1514,.26,.018],[2831,.25,.013],[1580,.13,.012,.0006,.016],
    ],1.72,[188,137,.054]),
    // A much smaller drum. A dry wood edge sits above its tight skin.
    sogo:make(.21,[
      [477,.61,.047],[768,.56,.031],[1210,.57,.022],[1875,.38,.012],
      [2421,.55,.015],[3526,.39,.009],[2618,.13,.009,.0007,.021],
    ],2.38,[264,172,.034]),
  };
}

const parts={pa:{gap:.34,peak:.073},tteok:{gap:.074,peak:.119},gim:{gap:.07,peak:.096}};
export function createPercussion() {
  const playing=new Set(),last=new Map();
  let context,output,bank=voices(),live=false,disposed=false,duck=1,turn=0,stroke=0;
  function quiet() {
    live=false;last.clear();
    for(const {source,level} of playing) {
      const now=context.currentTime;
      level.gain.setValueAtTime(level.gain.value,now);
      level.gain.linearRampToValueAtTime(0,now+.008);
      source.stop(now+.01);
    }
    playing.clear();
  }
  function update({ctx,master,paused=false,energy=0}={}) {
    if(disposed)return;
    if(!ctx || !master || ctx.state==='closed' || (ctx.state!=='running' && !ctx.startRendering)){
      if(live)quiet();
      return;
    }
    if(ctx!==context || master!==output) {
      quiet();
      if(ctx!==context)for(const tone of Object.values(bank)){
        const samples=tone.out || tone.buffer.getChannelData(0);
        tone.buffer=ctx.createBuffer(1,samples.length,rate);
        tone.buffer.getChannelData(0).set(samples);
        tone.out=null;
      }
      context=ctx;output=master;
    }
    if(paused){if(live)quiet();return;}
    live=true;
    duck=1-.32*clamp(Number.isFinite(energy)?energy:0);
  }
  function strike(id,side=0,strength=1,backbeat) {
    if(!live || !Object.hasOwn(parts,id) || !Number.isFinite(side) ||
      !Number.isFinite(strength) || strength<=0 || playing.size>=9)return false;
    const now=context.currentTime,part=parts[id];
    if(now-(last.get(id)??-Infinity)<part.gap)return false;
    let space=.29;
    for(const v of playing){
      const index=Math.floor((now-v.at)*rate*v.pitch/block);
      space-=v.peak*(v.tail[index]??0);
    }
    const peak=Math.min(space,part.peak*duck*clamp(strength));
    if(peak<.0005)return false;
    last.set(id,now);
    const high=id==='tteok' && (backbeat ?? (stroke++%2));
    const tone=id==='pa'?bank.jing:id==='gim'?bank.sogo:high?bank.high:bank.low;
    const source=context.createBufferSource(), level=context.createGain();
    const pan=context.createStereoPanner?.();
    const pitch=.991+.014*clamp(strength)+((turn++*7)%11-5)*.0026;
    source.buffer=tone.buffer;
    source.playbackRate.value=pitch;
    level.gain.value=peak;
    source.connect(level);
    if(pan) {
      pan.pan.value=Math.max(-1,Math.min(1,side));
      level.connect(pan).connect(output);
    } else level.connect(output);
    const voice={source,level,at:now,pitch,peak,tail:tone.tail};
    playing.add(voice);
    source.onended=()=>{
      playing.delete(voice);
      source.disconnect();level.disconnect();pan?.disconnect();
    };
    source.start(now);
    return true;
  }
  function dispose() {
    quiet();disposed=true;
    bank=context=output=null;
  }
  return {update,strike,dispose};
}
