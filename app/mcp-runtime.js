import fs from 'node:fs/promises';
import path from 'node:path';
const unavailable = (message, code = 'VIA_APP_NOT_RUNNING') => Object.assign(new Error(message), { code, retryable: true });
export async function readLocalRuntime(directory) {
  let raw;
  try { raw = await fs.readFile(path.join(directory, 'runtime.json'), 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') throw unavailable('Vía no está abierta o todavía está iniciando. Abrí la app en este equipo y volvé a intentar.');
    throw unavailable('No se pudo leer el estado local de Vía. Revisá que la app esté abierta.', 'VIA_RUNTIME_UNAVAILABLE');
  }
  let runtime;
  try { runtime = JSON.parse(raw); } catch { throw unavailable('Vía todavía no publicó un estado válido. Esperá unos segundos y volvé a intentar.', 'VIA_RUNTIME_UNAVAILABLE'); }
  if (!Number.isInteger(runtime?.port) || runtime.port < 1 || runtime.port > 65535) throw unavailable('El puerto local de Vía no es válido. Reiniciá la app y volvé a intentar.', 'VIA_RUNTIME_UNAVAILABLE');
  return runtime;
}
export function mcpFailure(error) {
  if (['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT'].includes(error.cause?.code)) error = unavailable('Vía no responde en este equipo. Abrí o reiniciá la app y volvé a intentar.', 'VIA_APP_UNAVAILABLE');
  const known = ['VIA_APP_NOT_RUNNING', 'VIA_RUNTIME_UNAVAILABLE', 'VIA_APP_UNAVAILABLE'].includes(error.code);
  return { isError: true, content: [{ type: 'text', text: known ? `[${error.code}] ${error.message}` : error.message }],
    ...(known ? { structuredContent: { status: 'error', code: error.code, retryable: true } } : {}) };
}
