// Runs the relay Worker (infra/relay/worker.js) inside Node for tests: 'cloudflare:workers' becomes a stand-in
// DurableObject class, and every Durable Object namespace keeps its objects and their storage in memory.
import { registerHooks } from 'node:module';

const STUB = 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
let hooked = false;

export function memoryStorage() {
  const data = new Map();
  let alarm = null;
  const keys = (prefix = '') => [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
  return {
    data,
    get: async (k) => structuredClone(data.get(k)),
    put: async (k, v) => { data.set(k, structuredClone(v)); },
    delete: async (k) => (Array.isArray(k) ? k.reduce((n, x) => n + Number(data.delete(x)), 0) : data.delete(k)),
    deleteAll: async () => { data.clear(); },
    list: async ({ prefix = '', startAfter = '', limit = Infinity } = {}) =>
      new Map(keys(prefix).filter((k) => !startAfter || k > startAfter).slice(0, limit).map((k) => [k, structuredClone(data.get(k))])),
    getAlarm: async () => alarm,
    setAlarm: async (t) => { alarm = t; },
    deleteAlarm: async () => { alarm = null; },
  };
}

function namespace(Class, env) {
  const objects = new Map();
  const object = (name) => {
    if (!objects.has(name)) {
      const storage = memoryStorage();
      const ctx = { storage, setWebSocketAutoResponse() {}, getWebSockets: () => [], acceptWebSocket() {}, blockConcurrencyWhile: (f) => f() };
      objects.set(name, { storage, instance: new Class(ctx, env) });
    }
    return objects.get(name);
  };
  return {
    objects,
    idFromName: (name) => name,
    get: (name) => ({ fetch: (input, init) => object(name).instance.fetch(input instanceof Request ? input : new Request(input, init)) }),
    // Test-only: the storage of the object with this name, created empty when it does not exist yet.
    storage: (name) => object(name).storage,
    alarm: (name) => object(name).instance.alarm(),
  };
}

export async function loadRelay(vars = {}) {
  if (!hooked) {
    registerHooks({ resolve: (specifier, context, next) => (specifier === 'cloudflare:workers' ? { url: STUB, shortCircuit: true } : next(specifier, context)) });
    globalThis.WebSocketRequestResponsePair ??= class { constructor(request, response) { this.request = request; this.response = response; } };
    hooked = true;
  }
  const mod = await import('../../infra/relay/worker.js');
  const env = { VIA_RELAY_TOKEN: 'T'.repeat(43), ...vars };
  env.SHARE_ROOM = namespace(mod.ShareRoom, env);
  env.MAILBOX = namespace(mod.Mailbox, env);
  env.TELEGRAM_VAULT = namespace(mod.TelegramVault, env);
  // A request as Cloudflare hands it to the Worker: the caller's IP in cf-connecting-ip and its geolocation in cf.
  const call = (path, { method = 'GET', body, headers = {}, ip = '203.0.113.7', cf = {}, token = env.VIA_RELAY_TOKEN } = {}) => {
    const request = new Request(`https://relay.test${path}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'cf-connecting-ip': ip, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
      ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    });
    Object.defineProperty(request, 'cf', { value: cf });
    return mod.default.fetch(request, env);
  };
  return { mod, env, call, worker: mod.default };
}
