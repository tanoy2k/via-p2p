import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { WindowLifecycle } from '../app/window-lifecycle.js';
class FakeWindow extends EventEmitter {
  constructor() {
    super(); this.destroyed = false; this.visible = false; this.focused = false; this.minimized = false; this.messages = [];
    this.webContents = new EventEmitter(); this.webContents.loading = false; this.webContents.dead = false;
    this.webContents.isDestroyed = () => this.webContents.dead;
    this.webContents.isLoading = () => this.webContents.loading;
    this.webContents.send = (...args) => { this.check(); assert.equal(this.webContents.dead, false); this.messages.push(args); };
  }
  check() { if (this.destroyed) throw Error('Object has been destroyed'); }
  isDestroyed() { return this.destroyed; }
  isMinimized() { this.check(); return this.minimized; }
  restore() { this.check(); this.minimized = false; }
  show() { this.check(); this.visible = true; }
  focus() { this.check(); this.focused = true; }
  destroy() { this.destroyed = true; this.webContents.dead = true; this.emit('closed'); }
}
function fixture() {
  const created = []; let quitting = false;
  const windows = new WindowLifecycle({ create: () => { const w = new FakeWindow(); created.push(w); return w; }, canOpen: () => !quitting });
  return { windows, created, quit: () => { quitting = true; } };
}
test('Dock activation reuses a hidden/minimized window and recreates a destroyed window', () => {
  const { windows, created } = fixture(); const first = windows.show();
  first.visible = false; first.minimized = true;
  assert.equal(windows.show(), first); assert.equal(first.minimized, false); assert.equal(first.visible, true);
  first.destroy(); const next = windows.show(); assert.notEqual(next, first); assert.equal(created.length, 2);
  assert.equal(next.focused, true);
});
test('Queued notification delivery ignores an old renderer after the window is destroyed', () => {
  const { windows } = fixture(); const first = windows.show(); first.webContents.loading = true;
  windows.send('notification-open', { id: 'pending' });
  assert.equal(first.messages.length, 0);
  first.destroy(); const next = windows.show(); first.webContents.emit('did-finish-load');
  assert.equal(next.messages.length, 0);
  windows.send('agent-review'); assert.equal(next.messages[0][0], 'agent-review');
});
test('Notifications wait for the new renderer to finish loading', () => {
  const { windows } = fixture(); const target = windows.show(); target.webContents.loading = true;
  windows.send('quick-share'); assert.equal(target.messages.length, 0);
  target.webContents.loading = false; target.webContents.emit('did-finish-load');
  assert.deepEqual(target.messages, [['quick-share']]);
});
test('A dead webContents is replaced, and activation during quit cannot recreate a window', () => {
  const f = fixture(); const first = f.windows.show(); first.webContents.dead = true;
  const next = f.windows.show(); assert.notEqual(next, first); assert.equal(first.destroyed, true);
  f.quit(); next.destroy(); assert.equal(f.windows.show(), null); assert.equal(f.windows.send('quick-share'), false);
  assert.equal(f.created.length, 2);
});
test('Activation before the native window factory is ready is safe', () => {
  const windows = new WindowLifecycle({ create: () => undefined });
  assert.equal(windows.show(), null); assert.equal(windows.send('pair-invitation', 'via://pair'), false);
});
