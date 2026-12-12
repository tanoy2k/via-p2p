// Keep native callbacks away from destroyed Electron handles. The factory is
// injected so reopening never re-registers IPC handlers or restarts the core.
export class WindowLifecycle {
  constructor({ create, canOpen = () => true, closed = () => {} }) {
    this.create = create; this.canOpen = canOpen; this.closed = closed; this.window = null;
  }
  current() {
    const target = this.window;
    return target && !target.isDestroyed() && !target.webContents.isDestroyed() ? target : null;
  }
  show({ focus = true } = {}) {
    if (!this.canOpen()) return null;
    let target = this.current();
    if (!target) {
      const stale = this.window;
      if (stale && !stale.isDestroyed()) stale.destroy();
      target = this.create();
      if (!target) return null;
      this.window = target;
      target.once('closed', () => {
        if (this.window === target) this.window = null;
        this.closed(target);
      });
    }
    if (target.isMinimized()) target.restore();
    target.show(); if (focus) target.focus();
    return target;
  }
  send(channel, ...args) {
    const target = this.show();
    if (!target) return false;
    const deliver = () => {
      if (this.canOpen() && this.current() === target) target.webContents.send(channel, ...args);
    };
    if (target.webContents.isLoading()) target.webContents.once('did-finish-load', deliver);
    else deliver();
    return true;
  }
}
