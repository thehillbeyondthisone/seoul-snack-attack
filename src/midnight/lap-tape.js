import { SINGERS } from './night.js';

// A recording is local to this road and this installation. Keep it separate
// from the portable save so a full store can never cost a player a stamp.
const prefix='snack-attack-midnight-tape-v1-';
const gates=SINGERS.length;
const maxSeconds=360, samplesPerSecond=12;
const stride=8; // time, chassis xyz, orientation xyzw
const quantize=n=>Math.round(n*10000)/10000;
const mod=(v,n)=>(v%n+n)%n;

export function startTape(gate,physics) {
  const tape={gate,dir:0,splits:[0],frames:[]};
  appendPose(tape,0,physics);
  return tape;
}

export function appendPose(tape,time,physics,force=false) {
  const a=tape.frames;
  if(time>maxSeconds)return;
  const gap=time-a[a.length-stride];
  if(a.length && gap<1/samplesPerSecond) {
    if(!force)return;
    if(gap<.005 && a.length>stride)a.length-=stride;
  }
  const p=physics.meshPosition,q=physics.quaternion;
  a.push(quantize(time),quantize(p.x),quantize(p.y),quantize(p.z),
    quantize(q.x),quantize(q.y),quantize(q.z),quantize(q.w));
}

// Treat local data as untrusted. A bad trace cannot poison a matrix, touch
// player physics or prevent loading the rest of the night.
export function readTape(storage,dir) {
  try {
    const raw=storage?.getItem(prefix+dir);
    if(!raw || raw.length>512*1024)return null;
    const {gate,dir:d,splits,frames:a}=JSON.parse(raw);
    if(d!==dir || !Number.isInteger(gate) || gate<0 || gate>=gates ||
      !Array.isArray(splits) || splits.length!==gates+1 || splits[0]!==0 ||
      splits.some((s,i)=>!Number.isFinite(s) || s>maxSeconds || (i && s<=splits[i-1])) ||
      !Array.isArray(a) || a.length%stride || a.length<stride*2 ||
      a.length>stride*(maxSeconds*samplesPerSecond+gates+2) ||
      a[0]!==0 || a[a.length-stride]!==quantize(splits[gates]))return null;
    for(let i=0;i<a.length;i+=stride) {
      if(i && (a[i]<=a[i-stride] || a[i]-a[i-stride]>.2))return null;
      for(let j=0;j<stride;j++)if(!Number.isFinite(a[i+j]) || Math.abs(a[i+j])>4096)return null;
      if(Math.abs(Math.hypot(a[i+4],a[i+5],a[i+6],a[i+7])-1)>.001)return null;
    }
    return {gate,dir,splits,frames:a};
  } catch {return null;}
}

export function writeTape(storage,tape) {
  try {
    if(!storage)return false;
    storage.setItem(prefix+tape.dir,JSON.stringify(tape));
    return true;
  } catch {return false;}
}

export function clearTapes(storage) {
  for(const d of [-1,1])try{storage?.removeItem(prefix+d);}catch{/* storage disabled */}
}

// Roll to the same singer the player crosses. A lap can begin at any of the
// six rings. Wrap the clock, never interpolate across the old finish seam.
export function cueTape(tape,gate) {
  const {dir,splits}=tape;
  const start=mod(dir*(gate-tape.gate),gates);
  const length=splits[gates];
  const marks=[0];
  for(let i=1;i<gates;i++)marks.push(mod(splits[(start+i)%gates]-splits[start],length));
  marks.push(length);
  return {tape,gate,dir,marks,length,offset:splits[start]};
}

export function tapePose(cue,seconds,position,quaternion,nextP,nextQ) {
  const time=mod(cue.offset+seconds,cue.length);
  const a=cue.tape.frames;
  let lo=0,hi=a.length/stride-1;
  while(hi-lo>1){
    const m=(lo+hi)>>1;
    if(a[m*stride]<=time)lo=m;else hi=m;
  }
  const k=lo*stride,j=k+stride;
  const t=Math.max(0,Math.min(1,(time-a[k])/(a[j]-a[k])));
  position.fromArray(a,k+1).lerp(nextP.fromArray(a,j+1),t);
  quaternion.fromArray(a,k+4).normalize().slerp(nextQ.fromArray(a,j+4).normalize(),t);
  return Math.min(time,cue.length-time);
}
