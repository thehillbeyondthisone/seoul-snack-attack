import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

/** Exercise the actual packed EXE without opening a tab or using the save port. */
export async function checkServer(executable, resources) {
  const child = spawn(executable, ['--check-server'], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'], timeout: 60000,
  });
  const exit = once(child, 'exit');
  try {
    const lines = createInterface({ input: child.stdout });
    let origin;
    for await (const line of lines) {
      if (line.startsWith('http://127.0.0.1:')) {
        origin = new URL(line).origin;
        break;
      }
    }
    assert(origin, 'Executable did not announce a loopback URL');
    const get = (path, options = {}) => fetch(origin + path, { signal: AbortSignal.timeout(10000), ...options });
    const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', mp3: 'audio/mpeg',
      glb: 'model/gltf-binary', json: 'application/json', txt: 'text/plain', ogg: 'audio/ogg', wav: 'audio/wav',
      webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', woff2:'font/woff2' };
    const expected = path => readFileSync(resources.get(path));
    for (const path of resources.keys()) {
      const response = await get('/' + path);
      assert.equal(response.status, 200, path);
      const type = mime[path.split('.').at(-1).toLowerCase()];
      assert.equal(response.headers.get('content-type').split(';')[0], type, path);
      const data = expected(path);
      assert.equal(Number(response.headers.get('content-length')), data.length, path);
      assert(Buffer.from(await response.arrayBuffer()).equals(data), 'Mismatch in ' + path);
    }
    const home = await get('/?offline', { method: 'HEAD' });
    assert.equal(home.status, 200);
    assert.equal(Number(home.headers.get('content-length')), expected('midnight.html').length);
    assert.equal((await home.arrayBuffer()).byteLength, 0);
    const tape = [...resources.keys()].find(path => path.endsWith('.mp3'));
    const audio = expected(tape), size = audio.length;
    for (const [range, first, last] of [['32-128', 32, 128], ['-42', size - 42, size - 1],
      [(size - 128) + '-', size - 128, size - 1], ['0-' + size, 0, size - 1]]) {
      const response = await get('/' + tape, { headers: { Range: 'bytes=' + range } });
      assert.equal(response.status, 206);
      assert.equal(response.headers.get('content-range'), `bytes ${first}-${last}/${size}`);
      assert(Buffer.from(await response.arrayBuffer()).equals(audio.subarray(first, last + 1)));
    }
    const outside = await get('/' + tape, { headers: { Range: 'bytes=' + size + '-' } });
    assert.equal(outside.status, 416);
    assert.equal(outside.headers.get('content-range'), 'bytes */' + size);
    assert.equal((await get('/', { method: 'POST', body: 'read-only' })).status, 405);
    for (const path of ['/index.html', '/package.json', '/assets/vehicles/van.glb', '/missing']) {
      assert.equal((await get(path)).status, 404, path);
    }
  } finally {
    child.stdin.end('\n');
    const [code] = await exit;
    assert.equal(code, 0, 'Executable failed to stop cleanly');
  }
  console.log(`PASS  Offline server · ${resources.size} exact files · HEAD, ranges, missing files and shutdown`);
}
