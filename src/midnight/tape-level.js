// Duration in seconds, integrated loudness in LUFS, and cue lead for nine
// masters with over 2.5 s of tail under -50 dBFS. The browser sequence test
// decodes each local file and checks these values against real playback.
const masters=new Map([
  ['budae-sizzle-hot.mp3',         [152.62,-14.16,2.25]],
  ['drop-it-red.mp3',             [161.88,-14.17,2.25]],
  ['drop-it-red-remix.mp3',       [162.30,-17.18,2.45]],
  ['calorie-bomb.mp3',            [158.34,-13.88,2.45]],
  ['crown-step.mp3',              [136.34,-14.67,2.25]],
  ['sizzle.mp3',                  [178.39,-14.27,2.25]],
  ['countdown.mp3',               [158.66,-15.45,2.25]],
  ['abyssal-ramen-submarine.mp3', [178.47,-16.15,0]],
  ['blade-of-hatred.mp3',         [182.19,-14.78,2.25]],
  ['rapid-fire.mp3',              [135.15,-15.20,0]],
  ['supersonic.mp3',              [179.63,-14.21,2.25]],
  ['dive.mp3',                    [129.82,-15.63,0]],
]);

function match(file,duration){
  const master=masters.get(file);
  return master && Math.abs(duration-master[0])<.15 ? master : null;
}

export function cueLead(file,duration){
  return match(file,duration)?.[2] ?? 0;
}

export function tapeLevel(file,duration,volume){
  const master=match(file,duration);
  if(!master)return 1;
  // Aim for -15 LUFS before the user's fader. Taper positive gain above
  // halfway so even the quietest tape stays at or below unity at full scale.
  const trim=10**((-15-master[1])/20);
  return trim<=1?trim:1+(trim-1)*Math.min(1,2*(1-volume));
}

export function balanceTapes(ctx,music,trim){
  const a=music.audio;
  let last;
  function sync(){
    const level=tapeLevel(music.currentTrack.file,a.duration,music.volume);
    if(last===level)return;
    if(last===undefined)trim.gain.value=level;
    else trim.gain.setTargetAtTime(level,ctx.currentTime,.015);
    last=level;
  }
  a.addEventListener('durationchange',sync);
  music.subscribe(sync);
  sync();
  return sync;
}
