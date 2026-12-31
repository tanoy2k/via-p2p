import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'via-session-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}
test('signed-out profile cannot start from another entry point', async t => {
  const directory = await fixture(t);
  await fs.writeFile(path.join(directory, 'desktop-signed-out'), '1');
  assert.throws(() => new ViaCore({directory, protect: Buffer.from, unprotect: String}), /sesión/i);
});
test('restart requires authentication once and cancellation leaves profile locked', async t => {
  const { desktopSession } = await import('../app/desktop-session.js');
  const directory = await fixture(t);
  let prompts = 0, starts = 0;
  const launch = async () => ++starts;
  const session = (dir, ok) => desktopSession(dir, async () => { prompts++; return ok; });
  const first = session(directory, false);
  assert.equal(await first.start(launch), 1);
  assert.equal(prompts, 0);
  await first.lock();
  assert.equal(await session(directory, false).start(launch), false);
  assert.equal(starts, 1);
  await assert.rejects(fs.stat(path.join(directory, 'runtime.json')), {code:'ENOENT'});
  const other = await fixture(t);
  assert.equal(await session(other, false).start(launch), 2);
  const retry = session(directory, true);
  assert.deepEqual(await Promise.all([retry.start(launch),retry.start(launch)]), [3,3]);
  assert.equal(prompts, 2);
  assert.deepEqual(await fs.readdir(directory), []);
});
test('storage failures never report a lock or start the core', async t => {
  const { desktopSession } = await import('../app/desktop-session.js');
  const directory = await fixture(t);
  const file = path.join(directory,'file');
  await fs.writeFile(file,'');
  const session = desktopSession(file, async () => true);
  await assert.rejects(session.lock());
  await assert.rejects(session.start(() => 1));
});
test('real local service stops and cannot reopen after logout', async t => {
  const { desktopSession } = await import('../app/desktop-session.js');
  const directory = await fixture(t);
  const opts = {directory, protect: text => Buffer.from(text), unprotect: data => data.toString(), discovery:false, peerPort:0};
  const core = await new ViaCore(opts).start();
  try { await desktopSession(directory, async () => false).lock(); }
  finally { await core.stop(); }
  await assert.rejects(fs.stat(path.join(directory,'runtime.json')), {code:'ENOENT'});
  await assert.rejects(fetch(core.origin, {signal: AbortSignal.timeout(2000)}));
  assert.throws(() => new ViaCore(opts), /sesión/i);
});
