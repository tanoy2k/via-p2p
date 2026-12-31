import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const read = name => fs.readFileSync('renderer/v2/modules/' + name + '.js', 'utf8');
const turn = () => new Promise(resolve => setImmediate(resolve));

function browser(keys = [], fail = '') {
  const entries = new Map(keys.map(n => ['account:' + n, {}]));
  const drops = [], claims = [];
  const indexedDB = {
    open() {
      const req = { result: { close() {}, transaction() {
        const tx = { objectStore: () => ({
          getAllKeys: () => ({ result: [...entries.keys()] }),
          get: key => ({ result: entries.get(key) }),
          add: (v,k) => entries.set(k,v)
        }) };
        queueMicrotask(() => fail === 'abort' ? tx.onabort?.() : tx.oncomplete());
        return tx;
      } } };
      queueMicrotask(() => fail === 'open' ? req.onerror() : req.onsuccess());
      return req;
    },
    deleteDatabase(name) { const r = { name }; drops.push(r); return r; }
  };
  const window = {};
  const ctx = vm.createContext({ window, indexedDB, location: { hostname: 'localhost' }, localStorage: {}, sessionStorage: {},
    TextEncoder, crypto, btoa, claims, clearInterval });
  const source = read('web-account').replace(/async function claimWithBrowser[\s\S]+?async function recover/,
    'async function claimWithBrowser({account}) { claims.push(account); throw Error("network"); } async function recover');
  vm.runInContext(source, ctx);
  vm.runInContext(read('browser-core'), ctx);
  return { window, drops, claims, entries };
}
test('failed key persistence prevents remote registration', async () => {
  for (const failure of ['open','abort']) {
    const b = browser([], failure);
    await assert.rejects(b.window.ViaWebAccount.create({ nick: 'ana' }), /llave/);
    assert.equal(b.claims.length, 0);
  }
});
test('uncertain registration reuses committed account key', async () => {
  const b = browser();
  for (let i=0; i<2; i++) await assert.rejects(b.window.ViaWebAccount.create({ nick: 'ana' }), /network/);
  assert.equal(b.entries.size, 1);
  assert.equal(b.claims.length, 2);
  assert.equal(b.claims[0], b.claims[1]);
});
test('all accounts require explicit confirmation before either deletion', async () => {
  const b = browser(['ana','bea']);
  const seen = [];
  assert.equal(await b.window.viaBrowserCore.signOut(n => { seen.push(n); return n === 'ana'; }), false);
  assert.deepEqual(seen, ['ana','bea']);
  assert.equal(b.drops.length, 0);
});
test('blocked waits, failure prevents redirect, retry completes', async () => {
  const b = browser(['ana']);
  let done = 0, blocked = 0;
  const run = () => b.window.viaBrowserCore.signOut(() => true, () => blocked++).then(ok => { if (ok) done++; });
  const first = run(); await turn();
  b.drops[0].onblocked(); await turn();
  assert.equal(blocked, 1); assert.equal(done, 0);
  b.drops[0].onsuccess(); await turn();
  b.drops[1].onerror(); await assert.rejects(first, /llave/);
  assert.equal(done, 0);
  const retry = run(); await turn();
  b.drops[2].onsuccess(); await turn(); b.drops[3].onsuccess();
  await retry; assert.equal(done, 1);
});
