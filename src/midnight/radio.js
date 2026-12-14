import { Soundtrack } from '../core/soundtrack.js';
import { soundtrackTracks } from '../game/data/soundtrack.js';
import { CassetteDeck } from '../ui/cassette-deck.js';
import { createKaraokeMix } from './karaoke-mix.js';
import { balanceTapes, cueLead } from './tape-level.js';
import { RECIPES, recipe } from './recipes.js';
import { t, isKorean } from './language.js';

const scale = [293.66,329.63,369.99,440,493.88,587.33,659.25,739.99];

function cueNextTape(music) {
  const a = music.audio;
  a.addEventListener('timeupdate', () => {
    if (!music.wantPlaying || a.paused || a.seeking || a.ended || music.playPending) return;
    const left = a.duration - a.currentTime;
    // Leave a little of the original tail. If a seek or stall takes us to
    // the very end, leave the handoff to the native ended handler.
    if (left > .5 && left <= cueLead(music.currentTrack.file,a.duration)) {
      music.next();
    }
  });
}

// The cassette alone can peak at .985. Let it share headroom with the
// engine, band and throws. The quarter-scale send gives the curve room for
// four coincident full-scale inputs. Preserve the original stereo samples
// through ±.85, then bend smoothly toward ±.99 without lookahead or delay.
function createOutput(ctx,music) {
  if(!ctx.createWaveShaper || !music.gains?.size)return {output:ctx.destination};
  const send=ctx.createGain(),limit=ctx.createWaveShaper();
  const curve=new Float32Array(8193);
  for(let i=0;i<curve.length;i++) {
    const x=(i-4096)/1024, a=Math.abs(x);
    curve[i]=a<=.85?x:Math.sign(x)*(.85+.14*Math.tanh((a-.85)/.14));
  }
  send.gain.value=.25;
  limit.curve=curve;
  limit.oversample='none';
  send.connect(limit).connect(ctx.destination);
  // Move only the speaker connections. The cassette's visualizer continues
  // to hear the music alone, so hitting the bell cannot trigger another beat.
  const moved=[],trim=ctx.createGain();
  try {
    for(const lane of music.gains.values()){
      lane.disconnect(ctx.destination);
      moved.push(lane);
      lane.connect(trim);
    }
    trim.connect(send);
  } catch {
    for(const lane of moved)lane.connect(ctx.destination);
    trim.disconnect();send.disconnect();limit.disconnect();
    return {output:ctx.destination};
  }
  return {output:send,trim,balance:balanceTapes(ctx,music,trim)};
}

export function createRadio({night, onToggle, onTape}) {
  const tracks = soundtrackTracks(import.meta.env.BASE_URL);
  const storage = {
    getItem(key) { try { return night.storage?.getItem(key); } catch { return null; } },
    setItem(key,value) { try { night.storage?.setItem(key,value); } catch { night.canSave = false; } },
  };
  const prefs = night.preferences;
  const mix=createKaraokeMix();
  // Rendering a whole song exceeds even a generous requestIdleCallback.
  // Let a worker synthesize it while the market loads. The real audio graph
  // still opens on the player's gesture. If workers are unavailable the
  // mix can render the same samples on demand at the start of karaoke.
  if(globalThis.Worker && (globalThis.AudioContext || globalThis.webkitAudioContext)) {
    try {
      const worker=new Worker(new URL('./karaoke-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>mix.cache(data);
      worker.onerror=event=>event.preventDefault();
    } catch { /* A restricted browser can refuse worker creation. */ }
  }
  const music = new Soundtrack(tracks, {storagePrefix: 'snack-attack-midnight', storage,
    volume: prefs.music, unlockedTapes: tracks.map(t => t.file)});
  cueNextTape(music);
  music.setMuted(prefs.muted);
  music.pause();
  const container = document.getElementById('music-ui');
  const launcher = document.getElementById('tapes');
  const labels = new Map();
  const deck = new CassetteDeck({
    container, launcher, soundtrack: music,
    audio: {get muted() { return prefs.muted; }, toggleMute() {
      prefs.muted = !prefs.muted; night.save(); sync(); return prefs.muted;
    }},
    hud: {
      get englishMode() { return !isKorean(); },
      _setLocalized(el, ko, en) {
        if (el.matches('.deck-brand .en')) ko = '스낵 데크 · 스테레오 카세트';
        if (el.matches('.np-label')) ko = '지금 재생 중';
        if (el.matches('.deck-eject')) ko = '꺼내기';
        labels.set(el,[en,ko]);
        el.textContent = t(en,ko);
      },
    },
    rackNote: t('DJ DAL  /  목포 야간 방송     •     All twelve tapes are yours.',
      'DJ 달  /  목포 야간 방송     •     열두 곡 모두 마음껏 골라 들으세요.'),
  });
  deck.onToggle = open => {
    deck.el.inert = !open;
    if (open) refresh();
    onToggle(open);
  };
  deck.el.inert = true;
  launcher.onclick = () => deck.open();
  let style, korean;
  const refresh = () => {
    if (korean !== isKorean()) {
      korean = isKorean();
      launcher.setAttribute('aria-label',t('Tape deck','카세트 플레이어'));
      deck.el.querySelector('.deck-unit').setAttribute('aria-label',t('카세트 테이프 데크 · Tape deck','카세트 플레이어'));
      for (const [el,[en,ko]] of labels) el.textContent=t(en,ko);
      // Rebuild the localized rack first, then reapply this edition's labels.
      // The transport keeps its selected tape, playback position and mute.
      deck.refresh();
    }
    style=recipe(music.currentTrack.file);
    deck.el.querySelectorAll('.tape-card').forEach((card,i)=>{
      const label=RECIPES[recipe(tracks[i].file)].label;
      card.querySelector('.tc-status').textContent=label.toUpperCase();
      card.setAttribute('aria-label',tracks[i].title+' · '+label);
    });
    const note=deck.el.querySelector('.rack-note');
    if(note)note.textContent=`${t('Hold the bell, then release','종 버튼을 꾹 눌렀다 놓으세요')}  /  ${RECIPES[style].label}  ·  ${RECIPES[style].hint}`;
    onTape(music.currentTrack.title, music.index, music.paused, music.muted);
  };
  music.subscribe(refresh); refresh();

  let ctx, output, trim, balance, master, analyser, data, motor, low, volume, hiss, whistle;
  let lastBump = -1, lastBite = -1, lastBell = -1;
  let bassAvg = .3, beat = 0, energy = 0, background = false, duck = 1;
  const gain = (parent, level) => {
    const node = ctx.createGain(); node.gain.value = level; node.connect(parent); return node;
  };
  function connect() {
    if (ctx || !music.ctx) return;
    const tap = music.getVisualizerAudio();
    ctx = tap.context;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512; analyser.smoothingTimeConstant = .55;
    data = new Uint8Array(analyser.frequencyBinCount);
    tap.node.connect(analyser);
    ({output,trim,balance}=createOutput(ctx,music));
    master = gain(output, prefs.muted ? 0 : prefs.effects);
    volume = gain(master, 0);
    motor = ctx.createOscillator(); motor.type = 'sawtooth';
    low = ctx.createBiquadFilter(); low.frequency.value = 200;
    motor.connect(low).connect(volume); motor.start();
    // Bandpass noise makes a tyre scrub from actual sideways velocity.
    hiss = gain(master, 0);
    const buffer = ctx.createBuffer(1, ctx.sampleRate,ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 1290; band.Q.value = 1.4;
    noise.connect(band).connect(hiss); noise.start();
    whistle = gain(master, 0);
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass'; air.frequency.value = 430;
    noise.connect(air).connect(whistle);
  }
  function sync() {
    music.setMuted(prefs.muted);
    if (music.volume !== prefs.music) music.setVolume(prefs.music);
    balance?.();
    if (ctx) master.gain.setTargetAtTime(prefs.muted || document.hidden ? 0 : prefs.effects, ctx.currentTime, .04);
  }
  function tone(hz, end, length, loudness, type = 'sine', delay = 0) {
    if (!ctx || !loudness || prefs.muted || prefs.effects === 0) return;
    const t = ctx.currentTime + delay;
    const voice = ctx.createOscillator();
    voice.type = type;
    const g = gain(master, .0001);
    voice.frequency.setValueAtTime(hz, t);
    voice.frequency.exponentialRampToValueAtTime(end, t + length);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(loudness, t + .009);
    g.gain.exponentialRampToValueAtTime(.0001, t + length);
    voice.connect(g); voice.start(t); voice.stop(t + length + .01);
    voice.onended = () => { voice.disconnect(); g.disconnect(); };
  }
  function chime(i, delay = 0, strength = 1) {
    const f = scale[i % scale.length];
    tone(f, f, .77, .22*strength, 'sine', delay);
    tone(f*2.002, f*2, .43, .085*strength, 'sine', delay);
    tone(f*3.9, f*3.91, .16, .042*strength, 'triangle', delay);
  }
  function sound(key, amount = 1) {
    if (!ctx) return;
    if (key === 'impact' && ctx.currentTime - lastBump >= .085) {
      lastBump = ctx.currentTime;
      tone(133, 36, .25, Math.min(.42,.2*amount), 'triangle');
      tone(76, 55, .22, .14);
    }
    if (key === 'pop') {
      tone(100, 700, .43, .32, 'triangle');
      tone(161, 1200, .37, .15, 'sine', .09);
    }
    if (key === 'bell') {
      const gap=ctx.currentTime-lastBell;
      lastBell=ctx.currentTime;
      const strength=Math.sqrt(Math.min(1,Math.max(.25,gap/.11)));
      chime(4,0,strength); chime(7,.075,.6*strength);
      tone(96,50,.38,.35*strength*strength);
    }
    if(key==='fare'){
      // A tiny ascending contact-card greeting, played once per boarding.
      tone(740,740,.081,.091);tone(988,988,.16,.108,'sine',.08);
    }
    if(key==='doors'){
      tone(118,242,.28,.086,'triangle');tone(190,56,.21,.06,'sine',.235);
    }
    if(key==='request'){
      chime(6,0,.87);chime(3,.18,.87);
    }
    if(key==='egg') {
      const pitch=scale[amount*2];
      tone(pitch*1.6,pitch*.61,.121,.18,'triangle');
      tone(pitch*.73,pitch*1.29,.144,.106,'sine',.08);
    }
    if(key==='dip'){
      tone(148,62,.21,.19);
      for(const [i,k] of [0,3,2,5].entries())tone(scale[k]*.72,scale[k]*1.94,.13,.095,'sine',.04+i*.046);
      chime(amount*2,.18,.81);
      if(amount===3) [2,3,5,7,6,5].forEach((k,i)=>chime(k,.36+i*.116,.69));
    }
    if(key==='stretch'){
      const pitch=scale[Math.max(0,Math.min(4,amount-1))];
      tone(pitch*.36,pitch*1.73,.13,.17,'triangle');
      tone(pitch*1.36,pitch,.21,.15,'sine',.095);
      chime(amount-1,.16,.52);
    }
    if (key === 'tiger') {
      // Two low, slightly detuned syllables answered by the magpie.
      for(const f of [88,93]){
        tone(f,f*1.68,.33,.12,'triangle');
        tone(f*1.86,f*.72,.46,.15,'triangle',.18);
      }
      tone(1680,810,.125,.08,'sine',.57);
      tone(1350,1710,.12,.06,'sine',.72);
    }
    if (key === 'bite') {
      // Several plates can cross the mouth in a single physics tick.
      // One bite shares one attack so the waveforms don't stack.
      if(ctx.currentTime-lastBite<.024)return;
      lastBite=ctx.currentTime;
      tone(286,76,.22,.13,'triangle');
      tone(114,51,.155,.13,'sine',.035);
      chime((amount+1)%7,Math.min(.24,amount*.04),.32);
    }
    if (key === 'stamp') [0,2,3].forEach((n,i) => chime(n, i*.083, .7));
    if (key === 'sell') [0,1,2,4,5].forEach((n,i) => chime(n, i*.11));
    if (key === 'dj') { tone(380, 470, .13, .084, 'triangle'); tone(710, 660, .18, .09, 'triangle', .085); }
    if (key === 'page') tone(640, 370, .11, .09, 'triangle');
  }
  function update(dt, p, driving, paused, karaoke) {
    music.update(dt);
    if (!ctx) connect();
    const target = karaoke ? 0 : paused && !deck.isOpen() ? .68 : 1;
    if (duck !== target) { duck = target; music.setMasterVolume(duck); }
    if (!ctx) return {beat:0,energy:0};
    const t = ctx.currentTime;
    const speed = p.speedKmh / 90;
    const revs = .35*(p.controls.throttle||0) + .65*speed;
    motor.frequency.setTargetAtTime(43 + revs*102, t, .065);
    low.frequency.setTargetAtTime(130 + 260*revs, t, .12);
    volume.gain.setTargetAtTime(driving && !paused ? .043 + .059*revs : 0, t, .07);
    const slip = Math.sqrt(Math.max(0,p.velocity.x**2 + p.velocity.z**2 - p.forwardSpeed**2));
    const skid = p.groundedWheels ? Math.min(1,Math.max(0,slip-1.4)/5) : 0;
    hiss.gain.setTargetAtTime(driving && !paused ? skid*.23 : 0, t, .06);
    whistle.gain.setTargetAtTime(paused ? 0 : .034 + (driving ? .18*speed : 0), t, .09);
    analyser.getByteFrequencyData(data);
    const bass = (data[1]+data[2]+data[3])/765;
    bassAvg += (bass - bassAvg)*(1-Math.exp(-dt*3));
    beat = Math.max(beat*Math.exp(-dt*7), Math.min(1,(bass-bassAvg)*5));
    let mean = 0;
    for (let i=1; i<=32; i++) mean += data[i]/8160;
    energy += (mean-energy)*(1-Math.exp(-dt*6));
    return {beat,energy};
  }
  function visibility() {
    if (document.hidden) {
      mix.update(ctx,null,true,prefs);
      background ||= music.wantPlaying;
      music.pause();
    } else if (background) {
      background = false; music.resume();
    }
    sync();
  }
  document.addEventListener('visibilitychange',visibility);
  return {music, deck, sound, chime, sync, update,hit:mix.hit,
    get ctx(){return ctx;},get master(){return master;},get tapeOutput(){return trim ?? music.gains.get(music.audio);},
    get style(){return style;},get effect(){return RECIPES[style];},
    song:(time,paused)=>mix.update(ctx,time,paused,prefs,output), start() {
    if (!document.hidden) music.wake();
    connect();
  }};
}
