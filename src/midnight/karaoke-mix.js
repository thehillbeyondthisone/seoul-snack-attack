// "달 한 입" (One Bite of the Moon) · an original arrangement for DJ Dal.
// D major pentatonic, dotted quarter = 100. Five 6/8 bars per verse, then a
// little four-eighth turnaround. The fifth cue of verse four IS the coda.
import { Karaoke, SONG_LENGTH } from './night.js';
import { mulberry32 } from '../core/rng.js';

const RATE = 24000, pitches = [62,64,66,69,71];
const cues = new Karaoke().notes;
const clamp = value => Math.max(0,Math.min(1,value));

// Bass root, answering bass, two inside voices, then the pickups played by
// plucked strings or the flute. Leave a hole at each downbeat for the courier.
const phrases = [
  [38,45,54,59,69,66], [42,45,57,62,71,69], [40,47,55,62,67,66], [38,45,54,57,64,66], [35,42,54,62,74,69],
  [35,42,57,62,69,71], [42,49,54,61,76,74], [43,50,55,62,74,71], [45,40,55,64,71,69], [38,45,54,62,69,64],
  [40,47,55,62,67,71], [43,50,55,59,69,67], [42,45,57,62,74,76], [35,42,54,62,78,74], [45,40,55,64,71,73],
  [43,50,54,62,74,78], [45,38,54,62,76,74], [35,42,54,57,71,69], [45,40,55,61,69,64], [38,45,54,59,66,69],
];

function arrange() {
  const events=[];
  function play(at,voice,pitch,gain,pan=0,gate=2) {
    events.push({at,voice,pitch,gain,pan,gate});
  }
  // Opening fanfare, then three audible stick taps to count the player in.
  play(0,'jing',50,.065);
  play(0,'bass',38,.17);
  [50,57,62,66,69,74].forEach((p,i)=>play(.05+i*.124,'pluck',p,.08,-.38+i*.14));
  play(.84,'reed',78,.071,.24,.59);
  play(1.42,'reed',76,.066,.24,.31);
  for (const t of [1.8,2.4,2.8]) play(t,'stick',86,.08,-.13);
  play(1.8,'lowDrum',45,.105);
  play(2.4,'lowDrum',47,.095);
  play(2.6,'pluck',69,.061,.25,.25);

  cues.forEach(({at,note},i)=>{
    const [bass,fifth,low,high,reply,pickup]=phrases[i];
    const verse=Math.floor(i/5), swell=verse===3 ? 1.12 : verse===2 ? .83 : 1;
    // The accented note shares its exact start sample with the chart.
    play(at,'guide',pitches[note],.157);
    play(at,'lowDrum',43,.165*swell);
    play(at,'bass',bass,.173*swell,0,i===19 ? 1.53 : .49);
    if(i%5===0) play(at,'jing',50,.054);
    if(i===19) {
      // The whole ensemble finishes on a rising D6/9, with a tiny answer
      // from the bell at the very top and time left for the room to decay.
      [50,57,64,66,69,74].forEach((p,k)=>play(at+.08+k*.105,'pluck',p,.092,-.48+.17*k));
      play(at+.59,'reed',74,.088,.12,.94);
      play(at+.61,'jing',50,.067);
      play(at+1.14,'glass',86,.043,-.15,.49);
      return;
    }
    play(at+.054,'keys',low,.077,-.36,.88);
    play(at+.102,'keys',high,.071,.33,.85);
    play(at+.598,'bass',fifth,.118*swell,0,.39);
    play(at+.602,'stick',85,.108,.22);
    play(at+.398,'skin',55,.055,-.18);
    play(at+1.002,'skin',57,.065,.08);
    const wind=verse===1 || verse===3;
    if(wind) {
      play(at+.198,'pluck',high,.067,-.25,.32);
      play(at+.806,'hat',90,.033,.39);
    }
    if(verse===2 || verse===3) play(at+.013,'reed',pitches[note]+12,.064,.16,.48);
    play(at+.593,wind?'reed':'pluck',reply,.076,-.25,.4);
    play(at+.985,'pluck',pickup,.065,.26,.24);
    if(i%5===4) {
      // A short janggu-style answer across the seam between phrases.
      [0,.201,.304,.398,.606,.701].forEach((offset,j)=>{
        play(at+1.2+offset,j%3===0?'lowDrum':'skin',j%3===0?43:57+j,.07+(j%3===0?.052:0),j%2?.2:-.2);
      });
      const fill=[[69,66],[64,62],[76,74]][verse];
      play(at+1.21,'reed',fill[0],.063,.12,.32);
      play(at+1.58,'pluck',fill[1],.076,-.25,.35);
      play(at+1.8,'stick',88,.076);
    }
  });
  return events.sort((a,b)=>a.at-b.at);
}
export const KARAOKE_SCORE = arrange();

// Modal synth. Each triple is a frequency ratio, initial amplitude and decay
// in inverse seconds. Short resonances on wood and skin contrast with the
// suspended bronze gong. The string has a pitch scoop and late vibrato.
const instruments={
  lowDrum:[.51,.002,[[1,1,11],[1.53,.31,17],[2.35,.24,33],[4.49,.15,51]]],
  skin:[.25,.001,[[1,.82,21],[1.71,.62,31],[2.37,.41,33],[3.55,.34,46]]],
  stick:[.19,.001,[[1,.61,41],[1.58,.44,35],[2.59,.29,48]]],
  hat:[.18,.002,[[1,.42,43],[2.46,.36,39],[3.76,.29,26]]],
  jing:[2,.046,[[1,.74,1.7],[1.011,.46,1.8],[2.01,.48,2.8],[2.91,.3,3],[4.12,.15,4],[6.8,.08,4.3]]],
  bass:[1.68,.007,[[1,.82,2.2],[2,.35,4.2],[3,.13,6.8],[4,.07,8.4]]],
  keys:[1.08,.024,[[1,.81,2.4],[1.004,.23,3.6],[2,.19,3.9],[3,.057,5.5]]],
  guide:[1.08,.003,[[1,.82,3.3],[2.002,.32,6.4],[3.014,.25,8.2],[4.01,.06,12],[5.021,.075,17]]],
  pluck:[.81,.002,[[1,.73,5.1],[2,.29,8],[3.012,.28,11],[5.01,.11,20]]],
  reed:[1.08,.066,[[1,.91,.73],[2,.19,1.5],[3,.074,2.1],[4,.051,3]]],
  glass:[1.09,.003,[[1,.79,4.4],[2.002,.26,6.3],[3.98,.16,9.2],[5.003,.085,12]]],
};

function voices() {
  // Tiny wavetable and a per-render cache. No DSP runs on an animation frame.
  const n=16384, sine=Float32Array.from({length:n},(_,i)=>Math.sin(2*Math.PI*i/n));
  const cache=new Map();
  function sample(voice,pitch) {
    const key=voice+pitch;
    if(cache.has(key)) return cache.get(key);
    const [length,attack,partials]=instruments[voice];
    const sound=new Float32Array(Math.round(length*RATE));
    const fundamental=440*2**((pitch-69)/12);
    const phase=new Float32Array(sound.length);
    const noise=mulberry32(0x837352+pitch);
    const breath=voice==='reed', pluck=voice==='guide' || voice==='pluck';
    const skin=voice==='skin' || voice==='lowDrum';
    let bend=skin ? .69 : breath ? -.061 : pluck ? .027 : 0;
    const release=Math.exp(-(skin?41:breath?31:36)/RATE);
    let p=0,air=0,hiss=voice==='hat' ? .93 : voice==='stick' ? .58 : skin ? .27 : pluck ? .12 : 0;
    for(let i=0;i<sound.length;i++){
      const t=i/RATE;
      const vibrato=breath ? .0085*t : pluck ? .005*Math.min(1,t*4) : 0;
      phase[i]=p;
      p+=fundamental*n/RATE*(1+bend+vibrato*sine[Math.floor(5.75*n*t)%n]);
      bend*=release;
      if(breath || hiss>.0001) {
        const r=noise()*2-1;
        air+=.4*(r-air);
        sound[i]=(r-air)*(breath ? .036 : hiss);
        hiss*=voice==='hat'?.99865:voice==='stick'?.9978:.994;
      }
    }
    for(const [ratio,amplitude,decay] of partials){
      const damping=Math.exp(-decay/RATE);
      let amp=amplitude;
      for(let i=0;i<sound.length;i++){
        sound[i]+=sine[Math.floor(phase[i]*ratio)&(n-1)]*amp;
        amp*=damping;
      }
    }
    for(let i=0;i<sound.length;i++) sound[i]*=Math.min(1,i/(RATE*attack));
    cache.set(key,sound);
    return sound;
  }
  return sample;
}

function mixNotes(frames,events,sample) {
  const left=new Float32Array(frames), right=new Float32Array(frames);
  for(const {voice,pitch,at,gate,gain,pan} of events) {
    const tone=sample(voice,pitch);
    const start=Math.round(at*RATE);
    const count=Math.min(tone.length,Math.round(gate*RATE),left.length-start);
    const fade=Math.min(count*.35,.082*RATE);
    for(let i=0;i<count;i++){
      const v=tone[i]*gain*Math.min(1,(count-1-i)/fade);
      left[start+i]+=v*(1-pan);
      right[start+i]+=v*(1+pan);
    }
  }
  // Feed a few filtered cross-channel taps back into the mix. Keep the dry
  // attacks in front and use a short, click-free fade at the end of each cue.
  let l=0,r=0,peak=0;
  for(let i=0;i<left.length;i++){
    l+=.39*((i>=3011 ? right[i-3011]*.123+left[i-1073]*.122 : 0)-l);
    r+=.39*((i>=3719 ? left[i-3719]*.137+right[i-1271]*.123 : 0)-r);
    const fade=Math.min(1,(left.length-1-i)/(.13*RATE));
    left[i]=(left[i]+l)*fade;
    right[i]=(right[i]+r)*fade;
    peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  }
  if(events===KARAOKE_SCORE && peak>0) for(let i=0;i<left.length;i++){
    left[i]*=.63/peak; right[i]*=.63/peak;
  }
  return [left,right];
}

// The same deterministic render runs in the loading worker, in non-worker
// browsers on demand and in the offline bench. It needs no audio device.
export function renderKaraokeSamples() {
  const sample=voices();
  const make=(duration,events)=>mixNotes(Math.round(duration*RATE),events,sample);
  const backing=make(SONG_LENGTH,KARAOKE_SCORE);
  function response(note,perfect) {
    const pitch=pitches[note]+12;
    const events=[{at:0,voice:'glass',pitch,gain:.188,pan:0,gate:.84}];
    if(perfect) events.push({at:.086,voice:'glass',pitch:pitch+12,gain:.054,pan:.33,gate:.5});
    return make(.98,events);
  }
  const replies=pitches.map((_,note)=>[response(note,false),response(note,true)]);
  const miss=make(.19,[{at:0,voice:'skin',pitch:63,gain:.048,pan:0,gate:.12}]);
  return {backing,replies,miss};
}

function instrumentsFor(ctx,samples) {
  const audio=([left,right])=>{
    const buffer=ctx.createBuffer(2,left.length,RATE);
    buffer.getChannelData(0).set(left);
    buffer.getChannelData(1).set(right);
    return buffer;
  };
  const backing=audio(samples.backing);
  const replies=samples.replies.map(pair=>pair.map(audio));
  return {backing,replies,miss:audio(samples.miss)};
}

// An accessible visual transport, independent of a running AudioContext.
// The game owns the clock and scoring. A muted player gets identical cues.
function pulse(time) {
  if(!Number.isFinite(time) || time<0 || time>=SONG_LENGTH) return {beat:0,energy:0};
  let beat=0,energy=0;
  for(const event of KARAOKE_SCORE) {
    const age=time-event.at;
    if(age<0) break;
    if(age>1.3) continue;
    if(event.voice==='guide' || event.voice==='lowDrum' || event.voice==='stick') {
      beat=Math.max(beat,(event.voice==='guide' ? 1 : .55)*Math.exp(-age*8));
    }
    energy+=event.gain*Math.exp(-age*4.2);
  }
  return {beat,energy:Math.min(1,energy*1.42)};
}

export function createKaraokeMix() {
  let context=null, buffers=null, backing=null, musicGain=null, hitGain=null, failed=null;
  let samples=null;
  let music=0, effects=0, active=false;
  const struck=new Set();
  function play(buffer,bus,offset=0) {
    const source=context.createBufferSource(), gain=context.createGain();
    source.buffer=buffer;
    source.connect(gain).connect(bus);
    const now=context.currentTime;
    if(offset>0) {
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(1,now+.008);
    }
    const voice={source,gain,epoch:now-offset};
    source.onended=()=>{
      source.disconnect(); gain.disconnect(); struck.delete(voice);
      if(backing===voice) backing=null;
    };
    source.start(now,offset);
    return voice;
  }
  function stop(voice) {
    const t=context.currentTime;
    const level=voice.gain.gain;
    level.cancelScheduledValues(t);
    level.setValueAtTime(level.value,t);
    level.linearRampToValueAtTime(0,t+.006);
    voice.source.stop(t+.007);
  }
  function pause() {
    if(backing) stop(backing);
    for(const v of struck) stop(v);
    struck.clear(); backing=null; active=false;
  }
  function disconnect() {
    pause();
    musicGain?.disconnect(); hitGain?.disconnect();
    musicGain=hitGain=buffers=context=failed=null;
  }
  function cache(rendered) {
    if(!buffers)samples=rendered;
  }
  function dispose() {
    disconnect();
    samples=null;
  }
  function prepare(ctx,output=ctx?.destination) {
    if(!ctx?.createBuffer || ctx===failed || ctx.state==='closed') return false;
    if(context===ctx && buffers) return true;
    disconnect();
    try {
      context=ctx;
      buffers=instrumentsFor(ctx,samples ?? renderKaraokeSamples());
      samples=null;
      musicGain=ctx.createGain(); musicGain.connect(output);
      hitGain=ctx.createGain(); hitGain.connect(output);
      return true;
    } catch {
      dispose(); failed=ctx;
      return false;
    }
  }
  function update(ctx,time,paused=false,prefs={},output) {
    const visual=pulse(time);
    if(!Number.isFinite(time) || time<0 || time>=SONG_LENGTH || paused || prefs.muted || !prepare(ctx,output)) {
      if(active) pause();
      return visual;
    }
    const start=!active;
    active=true;
    // Match the concert to the cassette program. Save room for the
    // loudest late note response when both faders are at the top.
    const knob=clamp(prefs.music??1), volume=clamp(prefs.effects??1);
    const level=knob*(1.2+.1*Math.min(1,2*(1-knob)));
    if(start) {
      musicGain.gain.setValueAtTime(level,ctx.currentTime);
      hitGain.gain.setValueAtTime(volume,ctx.currentTime);
    } else {
      if(level!==music) musicGain.gain.setTargetAtTime(level,ctx.currentTime,.009);
      if(volume!==effects) hitGain.gain.setTargetAtTime(volume,ctx.currentTime,.009);
    }
    music=level; effects=volume;
    // After a missed frame, a resumed tab or a seek, crossfade directly into
    // the current position. Never replay a queue of notes the player missed.
    if(!backing || Math.abs((ctx.currentTime-backing.epoch)-time)>.058) {
      if(backing) stop(backing);
      backing=play(buffers.backing,musicGain,time);
    }
    return visual;
  }
  function hit(note) {
    if(!active || effects<=0) return;
    const response=buffers.replies[note?.note]?.[+(note?.result==='perfect')] ?? buffers.miss;
    struck.add(play(response,hitGain));
  }
  return {cache,prepare,update,hit,dispose};
}
