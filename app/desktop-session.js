import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { sessionLocked, sessionMarker } from '../core/session-lock.js';

export function desktopSession(directory, authenticate) {
  const marker = sessionMarker(directory);
  let starting;
  async function open(launch) {
    if (sessionLocked(directory)) {
      if (await authenticate() !== true) return false;
      await fs.unlink(marker);
    }
    return launch();
  }
  return {
    start(launch) {
      starting ??= open(launch);
      return starting;
    },
    async lock() {
      const tmp = marker + '.' + randomUUID();
      await fs.writeFile(tmp, '1', { flag: 'wx', mode: 0o600, flush: true });
      try { await fs.rename(tmp, marker); }
      catch (error) { await fs.unlink(tmp).catch(() => {}); throw error; }
    }
  };
}
