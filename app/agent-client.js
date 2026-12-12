import { readLocalRuntime } from './mcp-runtime.js';
export async function callAgent({directory,credential,action,payload={},fetchImpl=fetch,signal}) {
  if(typeof credential!=='string'||!/^[A-Za-z0-9_-]{16,512}$/.test(credential))throw Error('No hay credencial de integración. Configurala desde Vía → Agentes.');
  const runtime=await readLocalRuntime(directory);
  const response=await fetchImpl(`http://127.0.0.1:${runtime.port}/api/mcp`,{method:'POST',headers:{authorization:`Bearer ${credential}`,'content-type':'application/json'},body:JSON.stringify({action,payload}),signal:signal||AbortSignal.timeout(60000),redirect:'error'});
  const body=await response.json();if(!response.ok)throw Object.assign(Error(body.error||'Vía rechazó la operación.'),{status:response.status});return body;
}
