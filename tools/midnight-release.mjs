// Build a private, offline Windows copy from the one game entry. The ordinary
// site build also includes legacy prototypes and must never feed this archive.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { SOUNDTRACK } from '../src/game/data/soundtrack.js';
import { checkServer } from './midnight/check-server.mjs';
import { cassetteIcon } from './midnight/cassette-icon.mjs';
import { gameAssets } from './midnight/assets.mjs';

assert.equal(process.platform, 'win32', 'Building Midnight.exe requires a Windows host');
process.chdir(resolve(import.meta.dirname, '..'));
const name = 'Midnight-Delivery', zip = name + '.zip';
const csc = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe');
const tar = join(process.env.SystemRoot, 'System32', 'tar.exe');
const run = (command, args, cwd = '.') => execFileSync(command, args, { cwd, windowsHide: true, encoding: 'utf8' });
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const read = file => readFileSync(file, 'utf8');
const writeText = (file, text) => writeFileSync(file, text.replace(/\r?\n/g, '\r\n'));
const title = track => '  ' + track.title + (track.ko ? '  /  ' + track.ko : '') + '  (' + track.file + ')';
const sidecars = ['CREDITS.txt', 'PLAY.txt', 'Play Midnight.cmd', 'SHA256SUMS.txt',
  'mokpo-study.json', 'mokpo-study.NOTICE.txt'];
const portable = `@echo off
setlocal DisableDelayedExpansion
if exist "%~dp0Midnight.exe" goto play
echo Midnight.exe is missing. Extract the whole Midnight-Delivery ZIP into a new folder.
pause
exit /b 1
:play
"%~dp0Midnight.exe"
exit /b %errorlevel%
`;

// Commit the executable last. A locked EXE or archive must not leave the
// player with another version's launcher, checksums or map beside the game.
function install(source, root) {
  const target = join(root, name);
  mkdirSync(target, { recursive: true });
  assert(lstatSync(target).isDirectory(), 'Expected a regular output folder: ' + target);
  const previous = mkdtempSync(join(root, 'midnight-previous-'));
  const applied = [];
  let keep = false;
  try {
    for (const entry of [...sidecars, zip]) {
      const path = entry === zip ? zip : join(name, entry);
      const output = join(root, path);
      const original = lstatSync(output, { throwIfNoEntry: false });
      const backup = original && join(previous, entry);
      if (original) {
        assert(original.isFile(), 'Expected a regular output file: ' + output);
        copyFileSync(output, backup);
      }
      renameSync(join(source, path), output);
      applied.push({ output, backup });
    }
    renameSync(join(source, name, 'Midnight.exe'), join(target, 'Midnight.exe'));
  } catch (cause) {
    const failed = [];
    for (const { output, backup } of applied.reverse()) {
      try {
        if (backup) renameSync(backup, output);
        else unlinkSync(output);
      } catch { failed.push(output); }
    }
    if (failed.length) {
      keep = true;
      throw new Error('Could not roll back ' + failed.join(', ') + '. Recovery files: ' + resolve(previous), { cause });
    }
    throw new Error('Update cancelled. Previous files preserved. Close the game, ZIP and open package files and retry.', { cause });
  } finally {
    if (!keep) {
      for (const entry of readdirSync(previous)) unlinkSync(join(previous, entry));
      rmdirSync(previous);
    }
  }
}

function credits() {
  const vite = read('node_modules/vite/LICENSE.md').split('# Licenses of bundled dependencies')[0];
  const decoder = read('node_modules/three/examples/jsm/libs/meshopt_decoder.module.js');
  const header = decoder.split('var MeshoptDecoder =')[0].replace(/^\/\/ /gm, '');
  const meshopt = header + '\n' + read('node_modules/meshoptimizer/LICENSE.md').split(/\r?\n\r?\n/).slice(2).join('\n\n');
  return [read('tools/midnight/CREDITS.txt'), 'SOUNDTRACK\n' + SOUNDTRACK.map(title).join('\n'),
    'THIRD-PARTY CODE', 'Three.js\n' + read('node_modules/three/LICENSE'),
    'three-mesh-bvh\n' + read('node_modules/three-mesh-bvh/LICENSE'),
    'meshoptimizer 0.22 decoder (distributed by Three.js)\n' + meshopt, vite].join('\n\n');
}

// Vite emits the program in memory. The isolated server fixture is an option
// for validating the launcher during development and cannot produce a release.
const checkOnly = process.argv.includes('--check-server');
const output = checkOnly ? [{ fileName: 'midnight.html', source: '<title>Launcher self-test</title>' }]
  : (await build({
    configFile: false, base: './', envDir: false,
    build: { target: 'es2022', write: false, copyPublicDir: false, chunkSizeWarningLimit: 2500,
      rollupOptions: { input: resolve('midnight.html') } },
  })).output;

mkdirSync('_work', { recursive: true });
const stage = mkdtempSync(join('_work', 'midnight-stage-'));
const folder = join(stage, name), exe = join(folder, 'Midnight.exe');
const files = new Map();
function add(key, path) {
  assert(/^[\w.-]+(?:\/[\w.-]+)*$/.test(key) && !key.includes('..'), 'Invalid resource ' + key);
  assert(!files.has(key), 'Duplicate resource ' + key);
  assert(statSync(path).isFile(), 'Missing resource ' + path);
  files.set(key, path);
}

async function pack() {
  mkdirSync(folder);
  for (const path of gameAssets()) add(path, join('public', path));
  for (const chunk of output) {
    const key = chunk.fileName;
    assert(key === 'midnight.html' || /^assets\/[\w.-]+\.(css|js)$/.test(key), 'Unexpected Vite file ' + key);
    const path = join(stage, 'resource' + files.size);
    writeFileSync(path, chunk.type === 'chunk' ? chunk.code : chunk.source);
    add(key, path);
  }
  assert(files.has('midnight.html'));
  const notice = join(folder, 'CREDITS.txt');
  writeText(notice, credits());
  add('CREDITS.txt', notice);
  writeText(join(folder, 'PLAY.txt'), read('tools/midnight/PLAY.txt'));
  writeText(join(folder, 'Play Midnight.cmd'), portable);
  for (const file of ['mokpo-study.json', 'mokpo-study.NOTICE.txt']) {
    copyFileSync(files.get('data/' + file), join(folder, file));
  }
  const resources = [...files].map(([key, path]) => '/resource:' + path + ',' + key);
  const icon = join(stage, 'cassette.ico');
  writeFileSync(icon, cassetteIcon());
  execFileSync(csc, ['/nologo', '/optimize+', '/platform:anycpu', '/win32icon:' + icon, '/out:' + exe,
    ...resources, join('tools', 'midnight-server.cs')], { stdio: 'inherit', windowsHide: true });
  await checkServer(exe, files);
  writeText(join(folder, 'SHA256SUMS.txt'), readdirSync(folder).sort()
    .map(file => digest(join(folder, file)) + '  ' + file + '\n').join(''));
  assert.deepEqual(readdirSync(folder).sort(), [...sidecars, 'Midnight.exe'].sort());
  run(tar, ['-a', '-cf', zip, name], stage);
  const paths = run(tar, ['-tf', zip], stage).trim().split(/\r?\n/).filter(p => !p.endsWith('/')).sort();
  assert.deepEqual(paths, readdirSync(folder).map(file => name + '/' + file).sort());
  const zipped = join(stage, zip);
  const extracted = execFileSync(tar, ['-xOf', zipped, name + '/Midnight.exe'], { windowsHide: true, maxBuffer: statSync(exe).size + 1 });
  assert.equal(createHash('sha256').update(extracted).digest('hex'), digest(exe));
  console.log('PASS  ZIP contents and executable SHA-256');
  if (checkOnly) {
    const { checkLauncher } = await import('./midnight/check-launcher.mjs');
    return checkLauncher({ csc, stage, name, sidecars, install });
  }
  // Replace only known outputs once every check passes. Build the archive from
  // the fresh stage so a file dropped into the output folder can never ship.
  install(stage, '_work');
  const archive = resolve('_work', zip);
  console.log(`Private offline build · ${(statSync(archive).size / 1048576).toFixed(1)} MiB\n${archive}\nSHA-256 ${digest(archive)}`);
}

try { await pack(); }
finally {
  // Only these two unique, newly created build folders contain staging files.
  for (const dir of [folder, stage]) if (existsSync(dir)) {
    for (const file of readdirSync(dir)) unlinkSync(join(dir, file));
    rmdirSync(dir);
  }
}
