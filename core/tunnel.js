import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';

// This process only receives the isolated guest origin, never the owner API.
export class GuestTunnel extends EventEmitter {
  constructor(binary) { super(); this.binary = binary; }
  phaseChanged(phase) { this.phase = phase; this.emit('progress', phase); }
  async start(origin, onProgress = () => {}) {
    this.on('progress', onProgress);
    onProgress(this.url ? 'ready' : this.phase || 'address');
    try { return await this.ensure(origin); }
    finally { this.off('progress', onProgress); }
  }
  async ensure(origin) {
    if (this.url) return this.url;
    if (this.pending) return this.pending;
    this.phaseChanged('address');
    this.pending = new Promise((resolve, reject) => {
      const child = spawn(this.binary, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', origin], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, shell: false });
      this.child = child;
      let hostname, registered = false, settled = false, tail = '';
      const timer = setTimeout(() => finish(new Error('No se pudo abrir el enlace externo. Revisá tu conexión o usá el enlace local.')), 45000);
      const finish = error => {
        if (settled) return; settled = true; clearTimeout(timer);
        if (error) { error.status = 503; child.kill(); reject(error); }
        else { this.url = hostname; resolve(hostname); }
      };
      const read = chunk => {
        tail = (tail + chunk.toString()).slice(-12000);
        const previous = hostname;
        hostname ||= tail.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0];
        registered ||= tail.includes('Registered tunnel connection');
        if (hostname && !previous) this.phaseChanged('connecting');
        if (hostname && registered) { this.phaseChanged('ready'); finish(); }
      };
      child.stdout.on('data', read); child.stderr.on('data', read);
      child.on('error', () => finish(new Error('No se encontró el componente de acceso externo. Usá el enlace local.')));
      child.on('exit', () => { if (this.child === child) { this.child = null; this.url = null; this.phase = null; this.emit('disconnect'); } finish(new Error('El acceso externo se desconectó. Generá otro enlace.')); });
    });
    try { return await this.pending; } finally { this.pending = null; }
  }
  stop() { this.child?.kill(); this.url = null; }
}
