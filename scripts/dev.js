import path from 'node:path';
import { ViaCore } from '../core/service.js';
const directory = path.resolve(process.env.VIA_DATA_DIR || '.via-dev');
const core = await new ViaCore({ directory, protect: text => Buffer.from(text), unprotect: bytes => bytes.toString(), storage: 'development', peerPort: Number(process.env.VIA_PEER_PORT || 47437) }).start();
console.log(`\nVía · desarrollo\n${core.origin}/v2/#session=${core.ownerToken}\n\nDatos: ${directory}\nModo desarrollo: las claves NO están protegidas por el almacén del sistema. Usá npm start para la app segura.\n`);
let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { if (stopping) return; stopping = true; await core.stop(); process.exit(); });
