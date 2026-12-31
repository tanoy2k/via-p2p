// Identity v2 in the browser (docs/identity.md): create an account or bring yours back with @nick + phrase +
// authenticator code. The phrase never leaves the browser; the relay only sees signatures and the encrypted copy.
(function () {
  const subtle = () => crypto.subtle;
  const te = new TextEncoder();
  const mapLib = () => import('/v2/modules/account-map.js');
  const hexBytes = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
  const b64 = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const normalizePhrase = (p) => String(p || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const cleanNick = (n) => String(n || '').trim().toLowerCase().replace(/^@+/, '');

  // Account routes go straight to the relay (it allows CORS), so its per-connection limits see this browser's real
  // IP. The same-origin proxy is only a fallback for builds without /api/relay-config.
  const DIRECT = { '/api/auth/account': '/v1/web/account', '/api/auth/account-recovery': '/v1/web/account-recovery' };
  let relayCfg = null;
  async function relayConfig() {
    if (relayCfg) return relayCfg;
    const r = await fetch('/api/relay-config', { cache: 'no-store' }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    relayCfg = d?.endpoint && d?.accessKey ? { endpoint: String(d.endpoint).replace(/\/+$/, ''), accessKey: String(d.accessKey) } : null;
    return relayCfg;
  }
  async function post(path, body) {
    const cfg = DIRECT[path] ? await relayConfig() : null;
    const r = await fetch(cfg ? `${cfg.endpoint}${DIRECT[path]}` : path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cfg ? { authorization: `Bearer ${cfg.accessKey}` } : {}) },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || `Error ${r.status}`), { status: r.status });
    return data;
  }

  async function unwrap(blob, phrase) {
    if (blob?.v !== 2) throw new Error('Copia de recuperación inválida.');
    const base = await subtle().importKey('raw', te.encode(normalizePhrase(phrase)), 'PBKDF2', false, ['deriveBits']);
    const k1 = await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(blob.salt), iterations: blob.iterations }, base, 256);
    const hk = await subtle().importKey('raw', k1, 'HKDF', false, ['deriveKey']);
    const kw = await subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: hexBytes(blob.accountId), info: te.encode('via-account-wrap-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let plain;
    try {
      plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(blob.nonce), additionalData: hexBytes(blob.accountId) }, kw, fromB64(blob.ct));
    } catch { throw new Error('La frase no coincide.'); }
    return JSON.parse(new TextDecoder().decode(plain));
  }

  async function thisBrowser() {
    const key = await window.ViaWebKey.get();
    const lib = await mapLib();
    const spki = lib.spkiB64(key.publicKey);
    return { id: await lib.keyId(spki), key: spki, alg: key.alg, name: 'Vía Web', platform: 'web', protection: 'software', addedAt: Date.now() };
  }

  // Signs map v+1 with this browser in it and asks the relay for a web session.
  async function claimWithBrowser({ nick, accountKey, account, current, person }) {
    const lib = await mapLib();
    const me = await thisBrowser();
    const devices = [...(current?.map?.devices || []).filter((d) => d.id !== me.id), me];
    if (devices.length > lib.MAX_DEVICES) throw new Error('Tu cuenta ya tiene 5 equipos. Quitá uno desde otro equipo tuyo.');
    const map = { v: 1, account: lib.spkiB64(account), nick, version: (current?.map?.version || 0) + 1, issuedAt: Date.now(), devices };
    const sign = async (msg) => b64(await subtle().sign('Ed25519', accountKey, te.encode(msg)));
    const signed = { map, sig: await sign(lib.mapMessage(map)) };
    const ts = Date.now();
    const res = await post('/api/auth/account', { nick, person: person || nick, device: 'Vía Web', signed, ts, sig: await sign(lib.claimMessage(nick, ts, map.version)), session: true });
    // From now on this browser is a device of the account: its own state, E2EE sessions with the other devices.
    await window.viaBrowserCore?.adopt?.({ nick, person: person || nick, account: map.account, accountId: await lib.keyId(map.account) }).catch(() => {});
    return res;
  }

  async function recover({ nick, phrase, code }) {
    const n = cleanNick(nick);
    const rec = await post('/api/auth/account-recovery', { nick: n, code: String(code || '').replace(/\D/g, '') });
    const lib = await mapLib();
    const check = await lib.verifyDeviceMap(rec.signed, { nick: n, account: rec.account });
    if (!check.ok) throw new Error(check.error);
    const { k } = await unwrap(rec.recovery, phrase);
    const accountKey = await subtle().importKey('pkcs8', fromB64(k), { name: 'Ed25519' }, false, ['sign']);
    return claimWithBrowser({ nick: n, accountKey, account: rec.account, current: rec.signed });
  }

  // Serialize registration and deletion across tabs where Web Locks are available.
  function exclusive(fn) {
    return window.navigator?.locks ? window.navigator.locks.request('via-account-storage', fn) : fn();
  }
  function keyStore(mode, operation) {
    return new Promise((resolve, reject) => {
      const fail = () => reject(new Error('No se pudo verificar la llave en este navegador. Revisá el almacenamiento y reintentá.'));
      const open = indexedDB.open('via-web-key', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('keys');
      open.onerror = fail;
      open.onsuccess = () => {
        const db = open.result;
        db.onversionchange = () => db.close();
        try {
          const tx = db.transaction('keys', mode);
          tx.onerror = tx.onabort = () => { db.close(); fail(); };
          const req = operation(tx.objectStore('keys'));
          tx.oncomplete = () => { db.close(); resolve(req.result); };
        } catch { db.close(); fail(); }
      };
    });
  }
  async function accounts() {
    const keys = await keyStore('readonly', store => store.getAllKeys());
    return keys.filter(k => typeof k === 'string' && k.startsWith('account:')).map(k => k.slice(8));
  }
  function create({ nick, person }) {
    return exclusive(async () => {
      if (window.viaBrowserCore?.disconnecting) throw new Error('El navegador se está desconectando.');
      const n = cleanNick(nick), slot = 'account:' + n;
      const read = () => keyStore('readonly', store => store.get(slot));
      let pair = await read();
      if (!pair) {
        const fresh = await subtle().generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
        await keyStore('readwrite', store => store.add(fresh, slot));
        pair = await read();
      }
      if (!pair?.privateKey || !pair.publicKey) throw new Error('No se pudo recuperar la llave guardada.');
      const account = b64(await subtle().exportKey('spki', pair.publicKey));
      return claimWithBrowser({ nick: n, accountKey: pair.privateKey, account, current: null, person });
    });
  }

  window.ViaWebAccount = { recover, create, accounts, exclusive, supported: () => Boolean(crypto?.subtle && window.ViaWebKey) };
})();
