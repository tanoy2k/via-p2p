import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('Android approval expires and late callbacks cannot authorize a retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const src = fs.readFileSync('renderer/v2/v2.js', 'utf8');
  const ids = [];
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout,
    ViaAndroidApp: { canConfirmIdentity: () => true, confirmIdentity: id => ids.push(id) } });
  const ctx = { window, setTimeout, clearTimeout };
  vm.runInNewContext(src.slice(src.indexOf('const identityWaits = new Map();'),
    src.indexOf('// Approval cards: Aprobar waits')) + ';window.waits=identityWaits', ctx);
  let sent = 0;
  const request = async () => { if (await ctx.confirmOwnerIdentity('test')) sent++; };
  const first = request();
  t.mock.timers.tick(59999);
  assert.equal(window.waits.size, 1);
  t.mock.timers.tick(1);
  assert.equal(window.waits.size, 0);
  await first;
  const second = request();
  window.__viaIdentityConfirmed(ids[0], true);
  assert.equal(window.waits.size, 1);
  assert.equal(sent, 0);
  window.__viaIdentityConfirmed(ids[1], true);
  window.__viaIdentityConfirmed(ids[1], true);
  await second;
  const third = request();
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(window.waits.size, 0);
  await third;
  window.ViaAndroidApp.confirmIdentity = () => { throw Error('bridge'); };
  await request();
  assert.equal(window.waits.size, 0);
  assert.equal(sent, 1);
});
