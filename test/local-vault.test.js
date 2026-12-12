import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {localVaultProtection} from '../core/local-vault.js';

test('System-keyring vault encrypts, authenticates and survives restart without plaintext fallback',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'via-vault-linux-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const secrets=new Map(),store={get:async id=>secrets.get(id),set:async(id,value)=>secrets.set(id,value)};
 const first=await localVaultProtection(directory,store),data=first.protect('private signing key');await fs.writeFile(path.join(directory,'vault'),data);
 assert.ok(!data.includes(Buffer.from('private signing key')));
 const second=await localVaultProtection(directory,store);assert.equal(second.unprotect(data),'private signing key');
 const altered=Buffer.from(data);altered[altered.length-17]^=1;assert.throws(()=>second.unprotect(altered));
 secrets.clear();await assert.rejects(localVaultProtection(directory,store),/No se encontró la llave/);
 assert.deepEqual(await fs.readFile(path.join(directory,'vault')),data);
});
test('Missing or unverified system keyring stops setup before creating an unprotected vault',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'via-vault-no-keyring-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 await assert.rejects(localVaultProtection(directory,{get:async()=>null,set:async()=>{throw Error('Llavero no disponible');}}),/Llavero/);
 await assert.rejects(localVaultProtection(directory,{get:async()=>null,set:async()=>{}}),/verificar/);
 await assert.rejects(fs.access(path.join(directory,'vault')));
});
