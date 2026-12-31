import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sync from 'node:fs';
import { Readable } from 'node:stream';
import os from 'node:os';
import path from 'node:path';
import { ViaCore } from '../core/service.js';

async function setup(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-ingest-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  for (const sub of ['files', 'tmp']) await fs.mkdir(path.join(directory, sub));
  const core = Object.assign(Object.create(ViaCore.prototype), {
    directory, file: path.join(directory, 'state.json'), channel: () => ({}),
    state: { files: [], activity: Array.from({ length: 300 }, (_, id) => ({ id })) }
  });
  core.save();
  const add = name => core.ingest(Readable.from([Buffer.from('a')]), { name, size: 1, channelId: 'personal' });
  const verify = async () => {
    assert.deepEqual(JSON.parse(await fs.readFile(core.file)), core.state);
    assert.deepEqual(await fs.readdir(path.join(directory, 'files')), core.state.files.map(f => f.id));
    assert.deepEqual(await fs.readdir(path.join(directory, 'tmp')), []);
  };
  return { core, add, verify };
}
for (const [obj, method] of [[fs,'rename'],[sync,'writeFileSync'],[sync,'renameSync']]) {
  test('rollback on ' + method, async t => {
    const { add, verify } = await setup(t);
    t.mock.method(obj, method, () => { throw Error('disk'); }, { times: 1 });
    await assert.rejects(add('bad'), /disk/);
    await verify();
  });
}
test('postcommit listener failure preserves publication', async t => {
  const { core, add, verify } = await setup(t);
  core.on('change', () => { throw Error('listener'); });
  assert.equal((await add('ok')).name, 'ok');
  await verify();
});
test('overlapping saves preserve committed file', async t => {
  const { core, add, verify } = await setup(t);
  core.save = function () {
    if (this.state.files[0].name === 'bad') throw Error('disk');
    ViaCore.prototype.save.call(this);
  };
  await Promise.all([assert.rejects(add('bad'), /disk/), add('ok')]);
  assert.equal(core.state.files.length, 1);
  await verify();
});
test('cleanup failure preserves original error', async t => {
  const { core, add } = await setup(t);
  core.save = () => { throw Error('disk'); };
  t.mock.method(fs, 'rm', async () => { throw Error('cleanup'); }, { times: 1 });
  await assert.rejects(add('bad'), /disk/);
});
