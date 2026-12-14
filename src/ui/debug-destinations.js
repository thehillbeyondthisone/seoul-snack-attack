// The launcher and Locations menu share the same three playable destinations.
//
// Keep these routes deterministic: a tour button should not carry a stale
// ?dive, ?building, or ?props flag from the place the player is leaving.
export const DEBUG_DESTINATIONS = Object.freeze([
  {
    id: 'stunt-delivery',
    label: '스낵 스트리트 · Snack Street + Overdub',
    description: 'Start here: deliveries, drift, ramp and the music powerup. K / Menu activates Overdub.',
    path: './',
    params: { world: 'pilot', building: 'stunt-block', gameplay: 'stunt', intro: 'off', time: 'dusk' },
  },
  {
    id: 'current-seoul',
    label: '서울 · Seoul City',
    description: 'The full city and regular delivery game.',
    path: './',
    params: { world: 'expanse2', intro: 'off' },
  },
  {
    id: 'drain-jump',
    label: '드레인과 심해 · The Drain / Abyss',
    description: 'Start at the jump into the underwater route.',
    path: './',
    params: { world: 'expanse2', dive: 'ramp', intro: 'off', time: 'night' },
  },
]);

// Inspection tools stay available, but are not presented as competing places to play.
export const REVIEW_DESTINATIONS = Object.freeze([
  {
    id: 'mokpo-study',
    label: '목포 동네 · Mokpo neighborhood',
    path: 'mokpo-study.html',
    params: {},
  },
  {id:'harbor-bowling',label:'상자 볼링 · Harbor Crate Club',path:'./',params:{world:'harbor',harbor:'routes',gameplay:'stunt',foot:'playground',intro:'off',time:'day',rain:'off'}},
  {id:'harbor-courtyard',label:"고양이 샛길 · Cat’s Cut courtyard",path:'./',params:{world:'harbor',harbor:'routes',gameplay:'stunt',foot:'courtyard',intro:'off',time:'day',rain:'off'}},
  {id:'harbor-routes',label:'나루 항구 · Harbor route playground',path:'./',params:{world:'harbor',harbor:'routes',gameplay:'stunt',intro:'off',time:'day',rain:'off'}},
  {id:'harbor-study',label:'항구 지형 · Harbor layout study',path:'./',params:{world:'harbor',gameplay:'stunt',intro:'off',time:'day',rain:'off'}},
  {id:'harbor-courts',label:'항구 놀이터 · Harbor on-foot courts',path:'./',params:{world:'harbor',gameplay:'stunt',foot:'playground',intro:'off',time:'day',rain:'off'}},
  {
    id: 'courier-playground',
    label: '도보 놀이터 · On-foot courier playground',
    path: './',
    params: { world: 'pilot', building: 'stunt-block', gameplay: 'stunt', foot: 'playground', intro: 'off', time: 'dusk' },
  },
  {
    id: 'street-drive',
    label: '세 가게 배달 · Three-shop delivery review',
    path: './',
    params: { world: 'pilot', building: 'street-assembly', intro: 'off', props: 'off' },
  },
  {
    id: 'overdub-review',
    label: '오버더브 점검 · Overdub visual review',
    path: './',
    params: { world: 'pilot', building: 'stunt-block', gameplay: 'stunt', intro: 'off', overdub: 'review', time: 'dusk' },
  },
  {
    id: 'building-kit',
    label: '건물과 거리 · Building / street studio',
    path: 'building-pilot.html',
    params: {},
  },
  {
    id: 'colour-bible',
    label: '컬러 바이블 · Colour bible',
    path: 'color-bible.html',
    params: {},
  },
]);

export function destinationUrl(currentHref, destination) {
  const url = new URL(destination.path, currentHref);
  url.search = '';
  url.hash = '';
  for (const [key, value] of Object.entries(destination.params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}
