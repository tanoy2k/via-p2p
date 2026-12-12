import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ViaCore, profileHolder } from '../core/service.js';

// A profile folder is one device identity. When a second process opened a folder that was already running (a helper
// script kept the canary eval's "ana" online while the eval opened the same folder), both signed in to the relay as one
// identity, took the connection from each other and pulled each other's mailbox: group invites went to the wrong
// process and the mirror lost entries, and the eval only saw timeouts.

const plain = { protect: (text) => Buffer.from(text), unprotect: (data) => data.toString() };
const SERVICE = new URL('../core/service.js', import.meta.url).href;

async function waitFor(predicate, ms = 8000) {
  const end = Date.now() + ms;
  while (!(await predicate())) {
    if (Date.now() > end) throw Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

// Another process with a core running on `directory`; resolves once its runtime.json is written.
async function holdInChild(t, directory) {
  const source = `import { ViaCore } from ${JSON.stringify(SERVICE)};
    const core = await new ViaCore({ directory: ${JSON.stringify(directory)}, protect: (t) => Buffer.from(t), unprotect: (d) => d.toString(), discovery: false, peerPort: 0 }).start();
    console.log('ready'); setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', source], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => { if (child.exitCode === null) child.kill('SIGKILL'); });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => { if (String(chunk).includes('ready')) resolve(); });
    child.once('exit', (code) => reject(Error(`the holder exited early (${code})`)));
  });
  return child;
}

test('a profile folder that is live in another process is refused; a crashed holder does not block it', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-one-profile-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const child = await holdInChild(t, directory);
  assert.equal(await profileHolder(directory), child.pid);

  // A second core that does start is stopped right away, so a missing guard fails here instead of hanging the run.
  const second = new ViaCore({ directory, ...plain, discovery: false, peerPort: 0 }).start().then(async (core) => { await core.stop(); return core; });
  await assert.rejects(second, (error) => {
    assert.equal(error.code, 'PROFILE_IN_USE');
    assert.equal(error.status, 409);
    assert.match(error.message, new RegExp(`pid ${child.pid}`));
    return true;
  });

  // Killed without stopping: its runtime.json stays behind, but nothing answers for it any more.
  child.kill('SIGKILL');
  await new Promise((resolve) => (child.exitCode === null && child.signalCode === null ? child.once('exit', resolve) : resolve()));
  assert.equal(await profileHolder(directory), 0);
  const core = await new ViaCore({ directory, ...plain, discovery: false, peerPort: 0 }).start();
  await core.stop();
});

// The relay keeps one connection per identity and closes the older one with 1000 'Reconnected'.
class FakeRelaySocket extends EventTarget {
  static sockets = [];
  constructor(url) {
    super();
    this.url = url;
    this.readyState = 1;
    FakeRelaySocket.sockets.push(this);
    queueMicrotask(() => this.frame({ type: 'challenge', nonce: 'nonce' }));
  }
  frame(value) {
    if (this.readyState !== 1) return;
    const event = new Event('message');
    event.data = JSON.stringify(value);
    this.dispatchEvent(event);
  }
  send(raw) {
    if (this.readyState !== 1) throw Error('closed');
    if (raw !== 'ping' && JSON.parse(raw).type === 'auth') queueMicrotask(() => this.frame({ type: 'ready', caps: [] }));
  }
  close(code = 1005, reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 3;
    const event = new Event('close');
    Object.assign(event, { code, reason });
    this.dispatchEvent(event);
  }
}

test('the relay client notices when another holder of its identity takes the relay connection', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'via-replaced-'));
  const previous = globalThis.WebSocket;
  globalThis.WebSocket = FakeRelaySocket;
  const core = await new ViaCore({ directory, ...plain, discovery: false, peerPort: 0 }).start();
  t.after(async () => { await core.stop(); globalThis.WebSocket = previous; await fs.rm(directory, { recursive: true, force: true }); });
  const rc = core.remoteChat;
  const online = async () => { rc.next = 0; rc.tick(); await waitFor(() => rc.status === 'online'); return FakeRelaySocket.sockets.at(-1); };

  await rc.configure({ endpoint: 'https://relay.invalid', accessKey: 'k'.repeat(43) });
  let socket = await online();
  assert.equal(rc.replaced, undefined);

  // A plain drop is not a second holder.
  socket.close(1006, '');
  assert.equal(rc.status, 'offline');
  assert.equal(rc.replaced, undefined);

  // My own reconnect: the relay closes my older socket with 'Reconnected', which is not someone else.
  socket = await online();
  rc.socket = null;
  rc.connect();
  socket.close(1000, 'Reconnected');
  socket = await online();
  assert.equal(rc.replaced, undefined);

  // Another process signs in with this identity: the relay takes the live connection away.
  socket.close(1000, 'Reconnected');
  assert.equal(rc.replaced?.count, 1);
  assert.equal(rc.status, 'offline');
  assert.match(rc.error, /misma identidad/);
});
