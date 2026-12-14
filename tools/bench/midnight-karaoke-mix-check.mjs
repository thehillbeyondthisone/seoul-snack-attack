import assert from 'node:assert/strict';
import { Karaoke, SONG_LENGTH } from '../../src/midnight/night.js';
import { createKaraokeMix, KARAOKE_SCORE } from '../../src/midnight/karaoke-mix.js';

const notes=new Karaoke().notes;
const guides=KARAOKE_SCORE.filter(e=>e.voice==='guide');
assert.equal(notes.length,20);
assert.deepEqual(guides.map(e=>e.at),notes.map(n=>n.at));
assert.deepEqual(guides.map(e=>e.pitch),notes.map(n=>[62,64,66,69,71][n.note]));
for(const e of KARAOKE_SCORE) {
  assert.ok(e.at>=0 && e.at<SONG_LENGTH);
  assert.ok(e.gain>0 && e.gate>0 && Math.abs(e.pan)<1);
}

// Keep this quick check runnable without an installed browser. Exercise the
// production PCM generator, and observe exactly what it schedules and stops.
const buffers=[], sources=[];
const ctx={
  currentTime:0,state:'running',destination:{},
  createBuffer(channels,frames,sampleRate){
    const data=Array.from({length:channels},()=>new Float32Array(frames));
    const buffer={data,sampleRate,getChannelData:i=>data[i]};
    buffers.push(buffer);
    return buffer;
  },
  createBufferSource(){
    const source={
      start(at,offset){this.at=at;this.offset=offset;},
      stop(t){this.stopTime=t;},
      connect(node){return node;},disconnect(){},
    };
    sources.push(source);
    return source;
  },
  createGain(){
    const param={value:1,setValueAtTime(value){this.value=value;},setTargetAtTime(value){this.value=value;},
      cancelScheduledValues(){},linearRampToValueAtTime(){}};
    return {gain:param,connect(node){return node;},disconnect(){}};
  },
};
const mix=createKaraokeMix();
for(const note of notes){
  const silent=mix.update(null,note.at,false,{muted:true});
  assert.equal(silent.beat,1);
  assert.ok(silent.energy>.5);
}
assert.equal(mix.prepare({}),false,'unsupported audio falls back to visuals');
assert.ok(mix.prepare(ctx));
assert.ok(mix.prepare(ctx));
assert.equal(buffers.length,12,'single backing, ten pitched responses, one wood tap');
const {data,sampleRate}=buffers[0];
const [left,right]=data;
assert.equal(left.length,SONG_LENGTH*sampleRate);
let peak=0,sum=0,dc=0,stereo=0;
for (const b of buffers) for(const channel of b.data) {
  assert.ok(channel.every(Number.isFinite));
  assert.ok(Math.abs(channel[0])<.0001 && Math.abs(channel.at(-1))<.0001);
}
for(let i=0;i<left.length;i++){
  peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  sum+=left[i]**2+right[i]**2;
  dc+=left[i]+right[i];
  stereo+=Math.abs(left[i]-right[i]);
}
const rms=Math.sqrt(sum/(left.length*2));
assert.ok(peak>.59 && peak<.66);
assert.ok(rms>.065 && rms<.16);
assert.ok(Math.abs(dc)/(left.length*2)<.001 && stereo/left.length>.007);
// Measure the target pitch in the first 140 ms of each chart downbeat.
for(const {at,pitch} of guides) {
  let x=0,y=0;
  const freq=440*2**((pitch-69)/12), count=Math.round(.14*sampleRate);
  for(let i=0;i<count;i++){
    const p=i+Math.round(at*sampleRate), phase=i*freq*2*Math.PI/sampleRate;
    x+=Math.sin(phase)*left[p]; y+=Math.cos(phase)*left[p];
  }
  assert.ok(Math.hypot(x,y)/count>.035,'missing cue pitch at '+at);
}
for(let frame=0;frame<180;frame++){
  ctx.currentTime=4+frame/60;
  mix.update(ctx,frame/60);
}
assert.equal(sources.length,1,'ordinary frames reuse transport');
mix.hit({...notes[0],result:'good'});
mix.hit({...notes[0],result:'perfect'});
mix.hit(null);
assert.notEqual(sources[1].buffer,sources[2].buffer);
assert.equal(sources[3].buffer,buffers.at(-1));
ctx.currentTime=7;
mix.update(ctx,3,true);
assert.ok(sources.every(source=>source.stopTime<=7.009),'pause releases backing and every hit');
ctx.currentTime=15;
mix.update(ctx,3);
assert.equal(sources.at(-1).offset,3);
ctx.currentTime=15.4;
mix.update(ctx,3.07);
assert.equal(sources.at(-1).offset,3.07,'correct drift after clamped frame');
assert.ok(sources.at(-2).stopTime<=15.409);
mix.update(ctx,3.07,false,{muted:true});
assert.ok(sources.at(-1).stopTime<=15.409);
mix.update(ctx,12);
mix.update(ctx,null);
assert.ok(sources.at(-1).stopTime<=15.409);
mix.dispose();
console.log('PASS Moon Karaoke exact cue samples, fallback, pitched responses, pause and drift', {
  events:KARAOKE_SCORE.length, guides:guides.length, seconds:SONG_LENGTH, peak, rms,
});
