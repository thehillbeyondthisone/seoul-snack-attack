// Called only from --check-server. Compile a disposable entry point around
// the real launcher. No browser shell call, installed output or save port.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const entry = `using System;
using System.IO;
internal static class Check {
    static int Main(string[] args) {
        int port = int.Parse(args[0]);
        if (port == 5364) throw new InvalidOperationException();
        using (var file = args[1] == "" ? null : File.OpenRead(args[1]))
            return Midnight.Run(args, port, url => {
                if (Array.IndexOf(args, "--fail") >= 0) throw new System.ComponentModel.Win32Exception();
                Console.WriteLine("Would open " + url);
            });
    }
}`;

export async function checkLauncher({ csc, stage, name, sidecars, install }) {
  const shim = join(stage, 'launcher-fixture.cs');
  writeFileSync(shim, entry);
  const compile = file => {
    const out = join(stage, file);
    execFileSync(csc, ['/nologo', '/main:Check', '/out:' + out, shim, join('tools', 'midnight-server.cs')],
      { windowsHide: true, stdio: 'inherit' });
    return out;
  };
  const game = compile('current launcher.exe'), other = compile('other.exe');
  const wrapper = readFileSync(join(stage, name, 'Play Midnight.cmd'), 'utf8');
  assert.match(wrapper, /Extract the whole/);
  assert.doesNotMatch(wrapper, /\bnode\b|\bnpm\b|_work/i);
  const children = new Set();
  function start(port = 0, { exe = game, mode, lock = '' } = {}) {
    const proc = spawn(exe, [String(port), lock, ...(mode ? [mode] : [])],
      { windowsHide: true, stdio: 'pipe', timeout: 30000 });
    let output = '';
    children.add(proc);
    const done = once(proc, 'close').then(([code]) => { children.delete(proc); return code; });
    for (const stream of [proc.stdout, proc.stderr]) stream.on('data', chunk => { output += chunk; });
    const wait = async pattern => {
      const end = Date.now() + 8000;
      while (!pattern.test(output)) {
        if (Date.now() > end || proc.exitCode !== null) throw Error('Missing ' + pattern + ' in ' + output);
        await delay(15);
      }
      return output;
    };
    return {
      wait,
      get opens() { return output.match(/Would open /g)?.length || 0; },
      write(text) { proc.stdin.write(text + '\n'); },
      async close(line = '', code = 0) {
        proc.stdin.end(line + '\n');
        assert.equal(await done, code, output);
      },
    };
  }

  const src = mkdtempSync(join('_work', 'midnight-qa-new-'));
  const dst = mkdtempSync(join('_work', 'midnight-qa-old 서울-'));
  const zip = name + '.zip', binary = join(name, 'Midnight.exe');
  const contents = [...sidecars.map(file => join(name, file)), zip, binary];
  const unrelated = join(name, 'keep.me');
  const prepare = (root, version) => {
    mkdirSync(join(root, name), { recursive: true });
    for (const file of contents) writeFileSync(join(root, file), version + file);
  };
  const missing = join(name, 'PLAY.txt');
  const verify = version => {
    for (const file of contents) {
      if (file === missing && version === 'old') assert(!existsSync(join(dst, file)));
      else assert.equal(readFileSync(join(dst, file), 'utf8'), version + file);
    }
    assert.equal(readFileSync(join(dst, unrelated), 'utf8'), 'keep');
    assert.deepEqual(readdirSync(dst).sort(), [name, zip].sort());
  };
  try {
    const owner = start();
    const url = new URL((await owner.wait(/Would open /)).match(/http:\/\/127\.0\.0\.1:\d+\/midnight.html/)[0]);
    const port = Number(url.port);
    assert(port && port !== 5364);
    const duplicate = start(port);
    await duplicate.wait(/already running/);
    await duplicate.close();
    assert.equal(duplicate.opens, 0);
    assert.equal(owner.opens, 1);
    const reopen = start(port);
    await reopen.wait(/type O/);
    await reopen.close('o');
    await owner.wait(/Would open [\s\S]*Would open /);
    assert.equal(reopen.opens, 0);
    owner.write('O');
    await owner.wait(/Would open [\s\S]*Would open [\s\S]*Would open /);
    const blocked = start(port, { exe: other });
    await blocked.wait(/Cannot use local port/);
    await blocked.close('O', 1);
    assert.equal(blocked.opens, 0);
    assert.equal(owner.opens, 3);
    const waiting = start(port);
    await waiting.wait(/already running/);
    await owner.close();
    await waiting.close('O', 1);
    const manual = start(port, { mode: '--no-browser' });
    await manual.wait(/To quit/);
    manual.write('O');
    await manual.wait(/To quit[\s\S]*http:\/\/127\.0\.0\.1:/);
    const second = start(port);
    await second.wait(/original console/);
    await second.close('O');
    await manual.close();
    assert.equal(manual.opens + second.opens, 0);
    const fallback = start(port, { mode: '--fail' });
    await fallback.wait(/Could not open the default browser/);
    await fallback.close();
    const pair = [start(port), start(port)];
    const output = await Promise.all(pair.map(p => p.wait(/Would open |already running/)));
    assert.equal(output.filter(s => s.includes('already running')).length, 1);
    await Promise.all(pair.map(p => p.close()));
    assert.equal(pair[0].opens + pair[1].opens, 1);
    console.log('PASS  Hidden launch, same-build reopen, port collision, manual mode, browser fallback and restart');

    prepare(dst, 'old');
    unlinkSync(join(dst, missing));
    writeFileSync(join(dst, unrelated), 'keep');
    for (const file of [zip, binary]) {
      prepare(src, 'new');
      const holder = start(0, { mode: '--no-browser', lock: join(dst, file) });
      await holder.wait(/To quit/);
      assert.throws(() => install(src, dst), /Previous files preserved/);
      await holder.close();
      verify('old');
    }
    prepare(src, 'new');
    install(src, dst);
    verify('new');
    console.log('PASS  Locked ZIP and executable rollback, successful update and unrelated file preservation');
  } finally {
    for (const child of children) {
      const closed = once(child, 'close');
      child.stdin.end('\n');
      await closed;
    }
    for (const dir of [src, dst]) {
      for (const file of [...contents, unrelated]) if (existsSync(join(dir, file))) unlinkSync(join(dir, file));
      if (existsSync(join(dir, name))) rmdirSync(join(dir, name));
      rmdirSync(dir);
    }
  }
}
