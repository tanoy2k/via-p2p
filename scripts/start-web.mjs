import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { ViaCore } from '../core/service.js';

const isLive = process.argv.includes('--live');
// --live opens the desktop app's profile (app/main.js: <appData>/Via/data). The app seals that vault with its
// safeStorage key, which this plain server does not have, so --live only opens a profile created without it.
const appData = process.env.APPDATA
  || (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support') : (process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config')));
const viaDir = path.join(appData, 'Via', 'data');
const customDir = process.env.VIA_DATA_DIR || (isLive ? viaDir : '.via-web');
const directory = path.resolve(customDir);

if (!fs.existsSync(directory)) {
  fs.mkdirSync(directory, { recursive: true });
}

console.log('='.repeat(60));
console.log('  Vía Web Platform · Edición 2026');
console.log('  Directorio de datos:', directory);
console.log('='.repeat(60));

const core = await new ViaCore({
  directory,
  protect: text => Buffer.from(text),
  unprotect: bytes => bytes.toString(),
  storage: 'development',
  peerPort: Number(process.env.VIA_PEER_PORT || 47440)
}).start();

const webUrl = `${core.origin}/v2/#session=${core.ownerToken}`;
console.log('\n🚀 Vía Web está en línea y 100% funcional:');
console.log(`   URL Local: ${webUrl}\n`);
console.log('Podés abrirla en Safari, Chrome, Edge o en el navegador integrado.');

// Auto-open in browser if --open flag is present
if (process.argv.includes('--open')) {
  const opener = process.platform === 'darwin' ? 'open' : (process.platform === 'win32' ? 'start' : 'xdg-open');
  spawn(opener, [webUrl], { shell: true, stdio: 'ignore' });
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    console.log('\nDeteniendo Vía Web...');
    await core.stop();
    process.exit(0);
  });
}
