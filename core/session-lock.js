// A session gate for cooperating local entry points, not an OS access control.
import fs from 'node:fs';
import path from 'node:path';

export const sessionMarker = directory => path.join(directory, 'desktop-signed-out');

export function sessionLocked(directory) {
  return Boolean(fs.lstatSync(sessionMarker(directory), { throwIfNoEntry: false }));
}

export function requireOpenSession(directory) {
  if (sessionLocked(directory)) throw new Error('Sesión cerrada. Abrí Vía en el escritorio para volver a entrar.');
}
