import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createSecretStore } from './secret-store.js';

const MAGIC = Buffer.from('VIA-VAULT-1\0');
// Linux must have a functioning system keyring: never use a plaintext fallback.
export async function localVaultProtection(directory, store = createSecretStore()) {
  const account = 'vault-' + crypto.createHash('sha256').update(path.resolve(directory)).digest('hex').slice(0,32);
  let encoded = await store.get(account);
  if (!encoded) {
    try { await fs.access(path.join(directory,'vault')); throw Error('No se encontró la llave de este almacén. Desbloqueá o recuperá el llavero del sistema; no se reemplazaron tus datos.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    encoded = crypto.randomBytes(32).toString('base64url');
    await store.set(account,encoded);
    if (await store.get(account) !== encoded) throw Error('No se pudo verificar la llave guardada en el llavero del sistema.');
  }
  const key = Buffer.from(encoded,'base64url');
  if (key.length !== 32) throw Error('La llave del almacén local no es válida.');
  return {
    protect(text) {
      const nonce = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm',key,nonce);
      cipher.setAAD(MAGIC);
      return Buffer.concat([MAGIC,nonce,cipher.update(text,'utf8'),cipher.final(),cipher.getAuthTag()]);
    },
    unprotect(bytes) {
      const body=Buffer.from(bytes);
      if(body.length<MAGIC.length+28 || !body.subarray(0,MAGIC.length).equals(MAGIC))throw Error('El almacén local tiene un formato incompatible. No se modificó.');
      const nonce=body.subarray(MAGIC.length,MAGIC.length+12), decipher=crypto.createDecipheriv('aes-256-gcm',key,nonce);
      decipher.setAAD(MAGIC);decipher.setAuthTag(body.subarray(-16));
      return Buffer.concat([decipher.update(body.subarray(MAGIC.length+12,-16)),decipher.final()]).toString('utf8');
    },
  };
}
