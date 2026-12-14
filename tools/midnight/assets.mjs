import { readdirSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { SOUNDTRACK } from '../../src/game/data/soundtrack.js';

// Only authored game media goes under public/midnight. Legacy public folders
// are never copied wholesale because they include unrelated prototype packs.
export function gameAssets() {
  const local = readdirSync('public/midnight', { recursive: true, withFileTypes: true })
    .filter(f => f.isFile() && /\.(glb|json|txt|webp|png|jpe?g|svg|mp3|ogg|wav|woff2)$/i.test(f.name))
    .map(f => relative('public', f.parentPath).split(sep).join('/') + '/' + f.name)
    .sort();
  for (const id of ['courier', 'hosts', 'kimchi', 'roll', 'band', 'tiger','bream','sauna','egg','octobus']) {
    const file = 'midnight/midnight-' + id + '.glb';
    if (!local.includes(file)) throw Error('Missing required Blender export public/' + file);
  }
  return [
    'data/mokpo-study.json', 'data/mokpo-study.NOTICE.txt',
    'assets/ui/cassette.glb',
    ...['pocha', 'pocha-interior', 'dash-hippo'].map(id => `assets/vehicles/${id}.glb`),
    ...['patchwork-pocha', 'moon-hotteok', 'courier-gear-kit', 'harbor-bowling-kit']
      .flatMap(id => ['glb', 'json'].map(ext => `assets/world/${id}.${ext}`)),
    ...['banana-milk', 'hotteok', 'soondae-platter', 'tteokbokki-cup'].map(id => `assets/food/${id}.glb`),
    ...SOUNDTRACK.map(({ file }) => 'audio/music/' + file),
    ...local,
  ];
}
