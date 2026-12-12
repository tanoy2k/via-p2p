/**
 * Adaptive keepalive for the relay WebSocket (core/remote.js):
 * - Active traffic resets the idle timer (no pings while frames flow)
 * - Idle 0..5 min: 30s
 * - Idle 5..30 min: 120s
 * - Idle > 30 min: 300s
 */
export class AdaptiveKeepalive {
  constructor({ activeIntervalMs = 30_000, warmIntervalMs = 120_000, deepIdleIntervalMs = 300_000 } = {}) {
    this.activeIntervalMs = activeIntervalMs;
    this.warmIntervalMs = warmIntervalMs;
    this.deepIdleIntervalMs = deepIdleIntervalMs;
    const now = Date.now();
    this.lastTrafficAt = now;
    this.lastPingAt = 0;
    this.lastPongAt = now;
  }

  noteTraffic(now = Date.now()) {
    this.lastTrafficAt = now;
    this.lastPongAt = now;
  }

  notePong(now = Date.now()) {
    this.lastPongAt = now;
  }

  currentIntervalMs(now = Date.now()) {
    const idleMs = Math.max(0, now - this.lastTrafficAt);
    if (idleMs >= 30 * 60_000) return this.deepIdleIntervalMs;
    if (idleMs >= 5 * 60_000) return this.warmIntervalMs;
    return this.activeIntervalMs;
  }

  isDead(now = Date.now()) {
    if (!this.lastPingAt) return false;
    const timeoutMs = Math.max(90_000, this.currentIntervalMs(now) * 2);
    return (now - Math.max(this.lastPongAt, this.lastTrafficAt)) > timeoutMs;
  }

  shouldPing(now = Date.now()) {
    const interval = this.currentIntervalMs(now);
    const lastRef = Math.max(this.lastPingAt, this.lastTrafficAt);
    if (now - lastRef >= interval) {
      this.lastPingAt = now;
      return true;
    }
    return false;
  }
}
