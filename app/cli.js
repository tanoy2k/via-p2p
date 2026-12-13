#!/usr/bin/env node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { callAgent } from './agent-client.js';
import { createSecretStore } from '../core/secret-store.js';

// Vía's CLI and MCP launcher. The token lives in the system's secure store:
// never on the command line, in a config file or in a chat.

const SECRET = 'default';
const HELP = `Uso: via <comando> [opciones]

Credencial (se guarda cifrada en el sistema, no en archivos de configuración)
  via auth set [--stdin]      Guarda el token del agente (se pide sin eco o por stdin)
  via auth status             Indica si hay un token guardado y dónde
  via auth clear              Borra el token guardado

Conector MCP
  via mcp                     Inicia el servidor MCP de Vía con el token guardado
  via mcp-config              Muestra la configuración para tu cliente MCP (sin secretos)

Consultas y envíos (usan la API local de Vía)
  via capabilities            Permisos vigentes del agente
  via task-policies           Intercambios autorizados
  via tasks list | show ID    Consulta tareas
  via tasks create --input archivo.json
  via tasks update --input archivo.json
  via events wait [--cursor cursor] [--timeout-ms 25000]
  via devices                 Equipos autorizados y si están en línea
  via channels                Canales autorizados
  via files [--channel id]    Archivos del canal (por defecto «personal»)
  via transfers               Envíos y entradas del agente
  via publish <ruta> [--channel id]   Importa una copia (puede pedir aprobación en Vía)
  via send <archivo> --to <equipo>    Envía un archivo ya importado (por nombre o id)
  via status <id>             Estado de una solicitud pendiente

Mensajes (como cualquier persona del canal, sin interfaz)
  via messages [--channel id] [--room sala] [--limit 20]   Últimos mensajes
  via message <id> [--channel id]       Un mensaje completo (texto, enlace, video, subtítulos)
  via media <id> [--out carpeta] [--video]   Descarga imagen y subtítulos; con --video, el video (como el botón del reproductor)
  via post <texto> [--channel id] [--room sala] [--stdin]   Publica un mensaje como este agente

Opciones globales
  --data-dir <carpeta>        Datos de Vía (o VIA_DATA_DIR)
  --json                      Salida en JSON
  -h, --help                  Esta ayuda
`;

const fail = (message, code = 1) => { throw Object.assign(new Error(message), { exitCode: code }); };

export function parseArgs(argv) {
  const positional = []; const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === '-h' || value === '--help') options.help = true;
    else if (value === '--json' || value === '--stdin' || value === '--video') options[value.slice(2)] = true;
    else if (value.startsWith('--')) {
      const [key, inline] = value.slice(2).split('=', 2);
      if (inline !== undefined) options[key] = inline;
      else { const next = argv[i + 1]; if (next === undefined || next.startsWith('--')) fail(`Falta el valor de --${key}.`); options[key] = next; i += 1; }
    } else positional.push(value);
  }
  return { positional, options };
}

export function defaultDataDir(env = process.env, platform = process.platform, home = os.homedir()) {
  if (env.VIA_DATA_DIR) return env.VIA_DATA_DIR;
  if (platform === 'win32') return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Via', 'data');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Via', 'data');
  return path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Via', 'data');
}

export async function readHidden(prompt, { input = process.stdin, output = process.stderr } = {}) {
  if (!input.isTTY) {
    let data = '';
    for await (const chunk of input) data += chunk;
    return data.trim();
  }
  output.write(prompt);
  return new Promise((resolve, reject) => {
    let value = '';
    input.setRawMode(true); input.resume(); input.setEncoding('utf8');
    const done = result => { input.setRawMode(false); input.pause(); input.off('data', onData); output.write('\n'); result(); };
    const onData = chunk => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return done(() => resolve(value.trim()));
        if (ch === '\u0003') return done(() => reject(Object.assign(new Error('Cancelado.'), { exitCode: 130 })));
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1); else value += ch;
      }
    };
    input.on('data', onData);
  });
}

async function resolveToken({ env, store }) {
  const fromEnv = env.VIA_MCP_TOKEN;
  if (fromEnv) return { token: fromEnv, source: 'variable de entorno' };
  const stored = await store.get(SECRET);
  return stored ? { token: stored, source: store.backend } : { token: null, source: null };
}

export async function callApi({ dataDir, token, action, payload = {}, fetchImpl = fetch }) {
  return callAgent({directory:dataDir,credential:token,action,payload,fetchImpl});
}

const unsafeDisplay = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
export const safeDisplay = text => String(text).replace(unsafeDisplay, ch => `\\u${ch.charCodeAt(0).toString(16).padStart(4,'0')}`);
const line = (out, text) => out.write(`${safeDisplay(text)}\n`);

export async function run(argv, deps = {}) {
  const env = deps.env || process.env;
  const out = deps.stdout || process.stdout;
  const store = deps.store || createSecretStore({ env });
  const { positional, options } = parseArgs(argv);
  const [command, sub] = positional;
  if (options.help || !command) { out.write(HELP); return 0; }
  const dataDir = options['data-dir'] || defaultDataDir(env);
  const print = value => line(out, options.json ? JSON.stringify(value, null, 2) : (typeof value === 'string' ? value : JSON.stringify(value, null, 2)));

  if (command === 'auth') {
    if (sub === 'set') {
      const token = deps.readSecret ? await deps.readSecret() : await readHidden('Pegá el token del agente (no se muestra): ');
      await store.set(SECRET, token);
      line(out, `Token guardado en: ${store.backend}.`);
      line(out, 'No lo pegues en chats ni en archivos. Para rotarlo, generá uno nuevo en Vía → Agentes y repetí este comando.');
      return 0;
    }
    if (sub === 'status') {
      const { token, source } = await resolveToken({ env, store });
      line(out, token ? `Token disponible (${source}).` : `Sin token. Guardalo con «via auth set». Almacén: ${store.backend || 'no disponible en este sistema'}.`);
      return token ? 0 : 1;
    }
    if (sub === 'clear') { await store.delete(SECRET); line(out, 'Token borrado.'); return 0; }
    fail('Usá: via auth set | status | clear');
  }

  if (command === 'mcp-config') {
    const cli = fileURLToPath(import.meta.url);
    const config = { mcpServers: { via: { command: process.execPath, args: [cli, 'mcp', '--data-dir', dataDir], ...(process.versions.electron?{env:{ELECTRON_RUN_AS_NODE:'1'}}:{}) } } };
    print(config);
    if(!options.json)line(out, '// Sin secretos: el token se lee del almacén seguro al iniciar.');
    return 0;
  }

  const { token } = await resolveToken({ env, store });
  if (!token) fail('No hay token. Guardalo con «via auth set» (generalo en Vía → Agentes).');

  if (command === 'mcp') {
    const mcp = fileURLToPath(new URL('./mcp.js', import.meta.url));
    const child = (deps.spawn || spawn)(process.execPath, [mcp, '--data-dir', dataDir], { stdio: 'inherit', env: { ...env, VIA_MCP_TOKEN: token } });
    return new Promise(resolve => { child.on('exit', code => resolve(code ?? 1)); child.on('error', () => resolve(1)); });
  }

  const api = (action, payload) => callApi({ dataDir, token, action, payload, fetchImpl: deps.fetch });
  const channel = options.channel || 'personal';

  if (command === 'task-policies') { print(await api('list_task_policies'));return 0; }
  if (command === 'tasks') {
    if(sub==='list'){print(await api('list_tasks'));return 0;}
    if(sub==='show'&&positional[2]){print(await api('get_task',{id:positional[2]}));return 0;}
    if(['create','update'].includes(sub)&&options.input){const stat=await fs.stat(options.input);if(!stat.isFile()||stat.size>16384)fail('El JSON debe ser un archivo de hasta 16 KB.');const payload=JSON.parse(await fs.readFile(options.input,'utf8'));print(await api(sub==='create'?'create_task':'update_task',payload));return 0;}
    fail('Usá: tasks list | show ID | create --input solicitud.json | update --input resultado.json');
  }
  if(command==='events'&&sub==='wait'){print(await api('wait_for_events',{...(options.cursor?{cursor:options.cursor}:{}),timeoutMs:Number(options['timeout-ms']??25000)}));return 0;}
  if (command === 'capabilities') { print(await api('list_capabilities')); return 0; }
  if (command === 'devices') {
    const devices = await api('list_devices');
    if (options.json) print(devices); else for (const d of devices) line(out, `${d.name}  ${d.online ? 'en línea' : 'sin conexión'}  ${d.id}`);
    return 0;
  }
  if (command === 'channels') { print(await api('list_channels')); return 0; }
  if (command === 'files') {
    const files = await api('list_files', { channelId: channel });
    if (options.json) print(files); else for (const f of files) line(out, `${f.name}  ${f.size} bytes  ${String(f.sha256).slice(0, 12)}…  ${f.id}`);
    return 0;
  }
  if (command === 'transfers') { print(await api('list_transfers')); return 0; }
  if (command === 'status') {
    if (!sub) fail('Indicá el id de la solicitud.');
    print(await api('get_request_status', { id: sub })); return 0;
  }
  if (command === 'publish') {
    if (!sub) fail('Indicá la ruta del archivo.');
    const result = await api('publish_file', { channelId: channel, path: path.resolve(sub) });
    if (result.status === 'requires_human_approval' && !options.json) line(out, `Pendiente de aprobación en Vía (id ${result.approvalId}). Aprobala con tu 2FA y luego «via status ${result.approvalId}».`);
    else print(result);
    return 0;
  }
  if (command === 'send') {
    if (!sub || !options.to) fail('Uso: via send <archivo> --to <equipo>');
    const files = await api('list_files', { channelId: channel });
    const file = files.filter(f => f.id === sub || f.name === sub).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!file) fail(`No encuentro «${sub}» en el canal ${channel}. Importalo antes con «via publish».`);
    const devices = await api('list_devices');
    const wanted = String(options.to).toLowerCase();
    const peers = devices.filter(d => d.id === options.to || d.name.toLowerCase() === wanted);
    if (peers.length !== 1) fail(peers.length ? 'Hay más de un equipo con ese nombre; usá el id.' : `No encuentro el equipo «${options.to}» o no está autorizado para este token.`);
    const result = await api('send_file', { fileId: file.id, peerId: peers[0].id });
    if(options.json)print(result);else line(out, `Envío iniciado a ${peers[0].name} (transferencia ${result.id}). El destinatario puede tener que aceptarlo.`);
    return 0;
  }
  if (['messages', 'message', 'media', 'post'].includes(command)) return messageCommands({ command, sub, positional, options, api, print, out, dataDir, token, fetchImpl: deps.fetch || fetch, stdin: deps.stdin || process.stdin });
  fail(`Comando desconocido: ${command}\n\n${HELP}`);
}

// ---- messages: read and post like any member of an authorized channel ---------------------------

const LINK_KEYS = ['url', 'title', 'description', 'siteName', 'kind', 'videoUrl', 'embedUrl', 'hasVideo', 'duration', 'qualities', 'videoSubtitles'];

// What an agent may see of a message: content and media references, never internal fields.
export function messageView(m) {
  const link = m.link && typeof m.link === 'object'
    ? Object.fromEntries(LINK_KEYS.filter(k => m.link[k] !== undefined && m.link[k] !== '').map(k => [k, m.link[k]]))
    : null;
  return {
    id: m.id, channelId: m.channelId, at: m.at ? new Date(m.at).toISOString() : undefined,
    author: m.persona?.name || m.author || (m.agent || m.bot ? 'agente' : ''),
    ...(m.room ? { room: m.room } : {}),
    text: m.text || '',
    ...(m.image ? { image: m.image, imageName: m.imageName || '' } : {}),
    ...(m.file ? { file: { name: m.file.name, size: m.file.size } } : {}),
    ...(link && Object.keys(link).length ? { link } : {}),
  };
}

// Only public https resources may be fetched from a message (no loopback, no private ranges).
export function isPublicHttps(raw) {
  let u; try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  const h = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return false;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
  if (h === '::1' || /^f[cd]/.test(h) || /^fe80/.test(h)) return false;
  return true;
}

async function readStdin(stream) {
  let data = '';
  for await (const chunk of stream) { data += chunk; if (data.length > 8000) break; }
  return data;
}

async function messageCommands({ command, sub, positional, options, api, print, out, dataDir, token, fetchImpl, stdin }) {
  const channels = async () => {
    if (options.channel) return [options.channel];
    const list = await api('list_channels');
    return (Array.isArray(list) ? list : list?.channels || []).map(c => c.id);
  };
  const listIn = async (channelId) => {
    const res = await api('list_messages', { channelId });
    return (Array.isArray(res) ? res : res?.messages || []).filter(m => !(m.card && m.card.type === 'roster'));
  };
  const find = async (id) => {
    if (!id) fail('Indicá el id del mensaje.');
    for (const channelId of await channels()) {
      const m = (await listIn(channelId)).find(x => x.id === id);
      if (m) return { ...m, channelId: m.channelId || channelId };
    }
    fail(`No encuentro el mensaje ${id} en los canales autorizados para este token.`);
  };

  if (command === 'messages') {
    const ids = await channels();
    if (ids.length !== 1) fail(ids.length ? 'Este token ve varios canales: indicá --channel <id> (ver «via channels»).' : 'El token no tiene canales autorizados.');
    let list = await listIn(ids[0]);
    if (options.room !== undefined) list = list.filter(m => (m.room || '') === String(options.room));
    const limit = Math.min(Math.max(Number(options.limit) || 20, 1), 200);
    const views = list.slice(-limit).map(m => messageView({ ...m, channelId: m.channelId || ids[0] }));
    if (options.json) { print(views); return 0; }
    for (const v of views) {
      const marks = [v.link?.hasVideo || v.link?.videoUrl ? '🎬' : v.link ? '🔗' : '', v.image ? '🖼️' : '', v.file ? '📎' : ''].join('');
      line(out, `${v.id}  ${String(v.at || '').slice(11, 16)}  ${v.author || '—'}${v.room ? ` [${v.room}]` : ''}  ${marks}${marks ? ' ' : ''}${String(v.text || v.link?.title || '').replace(/\s+/g, ' ').slice(0, 120)}`);
    }
    return 0;
  }

  if (command === 'message') { print(messageView(await find(sub))); return 0; }

  if (command === 'media') {
    const m = messageView(await find(sub));
    const dir = path.resolve(options.out || '.');
    await fs.mkdir(dir, { recursive: true });
    const saved = [];
    // Vía's own routes get the token like every other CLI call; public URLs (subtitles) never see it.
    const save = async (url, name, max, local = false) => {
      const res = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(30000), ...(local ? { headers: { authorization: `Bearer ${token}` } } : {}) });
      if (!res.ok) throw Error(`No se pudo descargar ${name} (${res.status}).`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > max) throw Error(`${name} supera ${Math.round(max / 1048576)} MB.`);
      const file = path.join(dir, path.basename(name).replace(/[^\w.-]/g, '_'));
      await fs.writeFile(file, buf);
      saved.push(file);
    };
    if (m.image && /^\/api\/cache\/thumb\/[\w.-]+$/.test(m.image)) {
      const { readLocalRuntime } = await import('./mcp-runtime.js');
      const runtime = await readLocalRuntime(dataDir);
      await save(`http://127.0.0.1:${runtime.port}${m.image}`, m.imageName || path.basename(m.image), 16 * 1048576, true);
    }
    const subs = Array.isArray(m.link?.videoSubtitles) ? m.link.videoSubtitles : [];
    for (const [i, s] of subs.slice(0, 4).entries()) {
      if (isPublicHttps(s.src)) await save(s.src, `subtitulos-${i}-${String(s.lang || 'xx').replace(/\W/g, '')}.vtt`, 2 * 1048576).catch(e => line(out, `⚠️ ${e.message}`));
    }
    // --video: the same download as the player's button (Vía's /api/link-video: allowlisted CDNs, local cache).
    const direct = m.link?.videoUrl || (Array.isArray(m.link?.qualities) ? m.link.qualities.at(-1)?.src : '') || '';
    if (options.video && direct && isPublicHttps(direct)) {
      const { readLocalRuntime } = await import('./mcp-runtime.js');
      const runtime = await readLocalRuntime(dataDir);
      await save(`http://127.0.0.1:${runtime.port}/api/link-video?url=${encodeURIComponent(direct)}`, `video-${m.id.slice(0, 8)}.mp4`, 300 * 1048576, true)
        .catch(e => line(out, `⚠️ ${e.message} (Vía solo descarga videos de X, Instagram y Facebook; YouTube se ve embebido)`));
    }
    const result = { id: m.id, saved, video: m.link?.videoUrl || m.link?.embedUrl || (m.link?.hasVideo ? m.link.url : '') || '', url: m.link?.url || '' };
    if (options.json) print(result);
    else {
      for (const f of saved) line(out, `Guardado: ${f}`);
      if (result.video) line(out, `Video: ${result.video}`);
      if (!saved.length && !result.video) line(out, 'El mensaje no tiene imagen, subtítulos ni video.');
    }
    return 0;
  }

  if (command === 'post') {
    const text = options.stdin ? await readStdin(stdin) : positional.slice(1).join(' ');
    if (!String(text).trim()) fail('Uso: via post <texto> [--channel id] [--room sala]');
    const ids = await channels();
    if (ids.length !== 1) fail('Indicá --channel <id>.');
    const sent = await api('send_message', { channelId: ids[0], text: String(text).slice(0, 4000), ...(options.room ? { room: options.room } : {}) });
    if (options.json) print(sent); else line(out, `Publicado (${sent?.id || 'ok'}).`);
    return 0;
  }
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => { line(process.stderr,error.message); process.exitCode = error.exitCode || 1; });
}
