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

// One automatic retry per incident. A renderer must survive 10s to reset the budget.
export function recoverWindow(target, { load, decide, quit, canOpen }) {
  const wc = target.webContents;
  let generation = 0, retried = false, closed = false, timer, waiting = false;
  const live = () => !closed && canOpen() && !target.isDestroyed() && !wc.isDestroyed();
  function fail(stage, code) {
    if (waiting || !live()) return;
    waiting = true;
    generation++;
    clearTimeout(timer);
    console.warn('Vía', stage, /^(-?\d+|ERR_[A-Z_]+)$/.test(String(code)) ? code : 'FAILED', Number(retried));
    if (!retried) {
      retried = true;
      timer = setTimeout(attempt, 400);
      return;
    }
    decide().then(retry => {
      if (!live()) return;
      if (!retry) return quit();
      retried = false;
      attempt();
    }, () => { if (live()) quit(); });
  }
  function attempt() {
    if (!live()) return;
    waiting = false;
    const current = ++generation;
    timer = setTimeout(() => fail('timeout'), 20000);
    try {
      load().then(() => {
        if (current !== generation || !live()) return;
        clearTimeout(timer);
        timer = setTimeout(() => { retried = false; }, 10000);
      }, error => {
        if (current !== generation) return;
        if (error.code === 'ERR_ABORTED') clearTimeout(timer);
        else fail('load', error.code);
      });
    } catch (error) { fail('load', error.code); }
  }
  const failed = (_, code, _description, _url, main) => {
    if (main && code !== -3) fail('frame', code);
  };
  const gone = () => fail('renderer');
  wc.on('did-fail-load', failed);
  wc.on('render-process-gone', gone);
  target.once('closed', () => {
    closed = true;
    clearTimeout(timer);
    wc.off('did-fail-load', failed);
    wc.off('render-process-gone', gone);
  });
  attempt();
}
