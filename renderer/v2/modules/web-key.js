// The browser's own device key for Vía Web (docs/identity.md): one key for everything this browser does as a device
// (its entry in the account's device map, the @nick registration and the signed relay sessions). Ed25519,
// non-extractable, kept in IndexedDB so the same browser keeps proving it is the same device. Browsers without
// Ed25519 in WebCrypto fall back to P-256, which can register and recover but cannot hold E2EE sessions.
(function () {
  const DB = 'via-web-key', STORE = 'keys', ID = 'device-ed25519', LEGACY_ID = 'device';
  const idb = (mode, fn) => new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { open.result.close(); resolve(req?.result); };
      tx.onerror = () => reject(tx.error);
    };
  });
  const b64 = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  async function ed25519Supported() {
    try { await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']); return true; } catch { return false; }
  }
  let cached = null;
  async function get({ fresh = false } = {}) {
    if (cached && !fresh) return cached;
    const ed = await ed25519Supported();
    const slot = ed ? ID : LEGACY_ID;
    let pair = fresh ? null : await idb('readonly', (st) => st.get(slot)).catch(() => null);
    if (!pair) {
      pair = ed
        ? await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify'])
        : await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
      await idb('readwrite', (st) => st.put(pair, slot)).catch(() => {});
    }
    const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
    const algo = ed ? { name: 'Ed25519' } : { name: 'ECDSA', hash: 'SHA-256' };
    cached = {
      alg: ed ? 'ed25519' : 'p256',
      sessions: ed, // only Ed25519 can sign relay hellos the other platforms verify
      privateKey: pair.privateKey,
      publicKeyObj: pair.publicKey,
      spki: new Uint8Array(spki),
      publicKey: `-----BEGIN PUBLIC KEY-----\n${b64(spki).replace(/(.{64})/g, '$1\n').trim()}\n-----END PUBLIC KEY-----`,
      // Relay mailbox address: sha256(SPKI) in hex, same as core/remote-crypto.js addressOf().
      address: hex(await crypto.subtle.digest('SHA-256', spki)),
      async sign(message) {
        return b64(await crypto.subtle.sign(algo, pair.privateKey, new TextEncoder().encode(message)));
      },
    };
    return cached;
  }
  // Fields the relay needs to accept a web registration: the key, a fresh timestamp and its signature.
  async function registerProof(nick, opts) {
    const key = await get(opts);
    const clean = String(nick || '').trim().toLowerCase().replace(/^@+/, '');
    const ts = Date.now();
    return { publicKey: key.publicKey, address: key.address, ts, signature: await key.sign(`via-web-register-v1\n${clean}\n${ts}`) };
  }
  window.ViaWebKey = { get, registerProof };
})();
