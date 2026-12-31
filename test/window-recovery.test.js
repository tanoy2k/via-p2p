import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as lifecycle from '../app/window-lifecycle.js';

function fixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const target = new EventEmitter();
  const wc = target.webContents = new EventEmitter();
  target.isDestroyed = wc.isDestroyed = () => false;
  const loads = [], dialogs = [];
  lifecycle.recoverWindow(target, {
    load: () => { const pending = Promise.withResolvers(); loads.push(pending); return pending.promise; },
    decide: () => { const pending = Promise.withResolvers(); dialogs.push(pending); return pending.promise; },
    quit: () => target.emit('closed'), canOpen: () => true
  });
  return { target, wc, loads, dialogs, tick: n => t.mock.timers.tick(n) };
}
test('bounded recovery ignores duplicate failure, stale promise, aborted navigation and subframes', async t => {
  const { wc, loads, dialogs, tick } = fixture(t);
  const fail = (n, main) => wc.emit('did-fail-load', {}, n, '', '', main);
  fail(-3,true); fail(-2,false);
  tick(500); assert.equal(loads.length, 1);
  fail(-2,true); fail(-2,true); tick(500);
  loads[0].reject(Error('stale')); await Promise.resolve();
  loads[1].resolve(); await Promise.resolve();
  wc.emit('render-process-gone'); tick(500);
  assert.equal(dialogs.length, 1);
  dialogs[0].resolve(true); await Promise.resolve();
  assert.equal(loads.length, 3);
});
test('hang and rejection, closing before dialog response', async t => {
  const { target, loads, dialogs, tick } = fixture(t);
  tick(20000); tick(500); assert.equal(loads.length, 2);
  loads[1].reject(Error()); await Promise.resolve();
  target.emit('closed'); dialogs[0].resolve(true); await Promise.resolve();
  tick(50000); assert.equal(loads.length, 2);
});
test('successful load has no timeout and destruction cancels recovery', async t => {
  const { wc, loads, tick, target } = fixture(t);
  loads[0].resolve(); await Promise.resolve(); tick(30000);
  assert.equal(loads.length, 1);
  wc.emit('render-process-gone'); target.emit('closed'); tick(1000);
  assert.equal(loads.length, 1);
  assert.equal(wc.listenerCount('did-fail-load'), 0);
});
