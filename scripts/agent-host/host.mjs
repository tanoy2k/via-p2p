#!/usr/bin/env node
// The Vía agent host (docs/agent-host.md): runs an AI agent as a Vía contact. A headless Vía core holds one device of
// the agent's own account; messages from its owner (recognised by account key, never by name) go to a pluggable
// brain, everyone else gets one canned reply, and the agent keeps its own memory, limits and kill switch.
//
//   node scripts/agent-host/host.mjs --name <agent> [--network canary|production] [options]   run
//   node scripts/agent-host/host.mjs --name <agent> --register <nick>    once: a new account, this host its device
//   node scripts/agent-host/host.mjs --name <agent> --adopt              once: join the account in the account file
//   node scripts/agent-host/host.mjs --name <agent> --owner <nick>       once: pin the owner's account key
//   node scripts/agent-host/host.mjs --name <agent> --status             what is set up (no network access)
//
// Options: --conf <dir> --profile <dir> --account-file <file> --token-file <file> --persona <file> --config <file>
// --model <model> --ring-socket. Run with --help for the defaults.
//
// - Folders: <conf> (default ~/.config/via-agents/<name>/, mode 700) holds the owner pin, the policy state, the budget,
//   STOP, the audit logs, the memory, the vault key and the login token; the core's profile is separate (default
//   ~/Library/Application Support/ViaAgents/<name>/<network>/ on macOS). One process per profile.
// - The core is opened as a joined device (core/service.js joinedAccount): it never mints an account key and never
//   republishes the directory, and it never auto-accepts a file (autoAcceptFiles: false). No LAN discovery. It still
//   opens its peer HTTPS server on every interface (0.0.0.0, a random port) and its API on 127.0.0.1: ViaCore has no
//   switch for them yet (docs/agent-host.md, "Security model").
// - The account key stays in the account file (mode 600): only --register and --adopt read it, to sign the device map.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ViaCore, profileHolder } from '../../core/service.js';
import { RemoteChat } from '../../core/remote.js';
import { localVaultProtection } from '../../core/local-vault.js';
import { createAccount, deviceEntry, signClaim, signDeviceMap } from '../../core/account.js';
import { cleanNick, deviceIn, spkiB64, verifyDeviceMap } from '../../core/account-map.js';
import { HostError, NETWORKS, checkName, defaultConfDir, defaultProfileDir, privateDir, readJson, writeJson } from './files.mjs';
import { LIMITS, Policy, TEXTS, pinOwner, readOwnerPin, stopFile } from './policy.mjs';
import { Memory, memoryDir } from './memory.mjs';
import { Router } from './router.mjs';
import { serveRing } from './ring.mjs';
import { createClaudeBrain, readTokenFile } from './claude-brain.mjs';

export const DEVICE_NAME = 'AI agent';
export const DEVICE_PLATFORM = 'agent';

// ---- Core ---------------------------------------------------------------------------------------------------------
// The vault key lives in a mode 600 file in the agent's folder, never in the system keychain.
export function fileSecretStore(file) {
  return {
    async get(account) { const all = readJson(file) || {}; return typeof all[account] === 'string' ? all[account] : null; },
    async set(account, value) { const all = readJson(file) || {}; all[account] = value; writeJson(file, all); },
  };
}

// The profile holds the conversations in plain files: mode 700, also when it already existed.
export async function openCore({ profile, network, vaultKeysFile }) {
  privateDir(profile);
  const protection = await localVaultProtection(profile, fileSecretStore(vaultKeysFile));
  const core = new ViaCore({ directory: profile, ...protection, discovery: false, peerPort: 0, network, joinedAccount: true, autoAcceptFiles: false });
  await core.ready;
  return core;
}

// The network's relay ({ endpoint, accessKey }) without opening a core: RemoteChat only reads core.network for this.
export const relayDefaults = (network) => new RemoteChat({ network }).defaults();
export async function directoryLookup(relay, nick) {
  if (!relay?.endpoint || !relay?.accessKey) return null;
  const res = await fetch(`${relay.endpoint.replace(/\/+$/, '')}/v1/web/directory?nick=${encodeURIComponent(nick)}`,
    { headers: { authorization: `Bearer ${relay.accessKey}` }, signal: AbortSignal.timeout(8000) });
  return res.ok ? (await res.json().catch(() => ({})))?.user || null : null;
}

// Set up = this device is in the account's map (as the core keeps it) and knows the account's public key only.
export function adoption(core) {
  const nick = cleanNick(core.state.chatIdentity?.handle);
  const map = core.state.account?.signed?.map;
  const account = core.identity.private.account;
  const no = (code, why) => ({ ok: false, code, why });
  if (!nick || !map || map.nick !== nick || !account?.account) return no('not-joined', 'this host has not joined an account yet');
  if (account.privateKey) return no('own-account-key', 'this profile holds an account key of its own: it is not an agent host profile');
  if (spkiB64(map.account) !== spkiB64(account.account)) return no('other-account', 'the stored device map belongs to another account');
  if (!deviceIn(map, core.identity.public.publicKey)) return no('device-missing', 'this host is not in the stored device map');
  return { ok: true, nick, version: map.version, accountId: account.accountId };
}

// Publishes a signed device map with the account's claim (POST /v1/web/account), as the apps do.
async function publishMap({ relay, acct, signed, person }) {
  if (!relay?.endpoint || !relay?.accessKey) throw new HostError('no-relay', {}, 'No relay to publish to.');
  const res = await fetch(`${relay.endpoint.replace(/\/+$/, '')}/v1/web/account`, {
    method: 'POST',
    headers: { authorization: `Bearer ${relay.accessKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ nick: acct.nick, person, signed, ...signClaim({ privateKey: acct.accountKey, nick: acct.nick, version: signed.map.version }) }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HostError('relay-refused', { error: data.error || res.status }, `The relay did not accept the device map: ${data.error || res.status}`);
}

// The core takes the account's PUBLIC key, the signed map and the @nick; the private key never enters its vault.
async function joinLocally({ core, acct, signed, accountId, deviceName, person }) {
  core.identity.private.account = { account: spkiB64(acct.account), accountId };
  core.identity.public.name = deviceName;   // what hellos say instead of the machine's host name
  await core.vault.save();
  core.state.account = { signed, publishedVersion: signed.map.version };
  core.chat.profile({ person: acct.person || person || acct.nick, device: deviceName, handle: acct.nick });
  core.save();
  await core.vault.flush();
}

// --adopt: adds this core's device to the account's published map (version + 1, signed with the ACCOUNT key from the
// account file) and leaves the core with the account's public key only. Idempotent: a device already in the map is
// not added again. acct: { nick, account, accountKey, person? }. -> { signed, changed }
export async function adoptDevice({ core, acct, relay, deviceName = DEVICE_NAME, platform = DEVICE_PLATFORM, person = '' }) {
  const entry = await directoryLookup(relay, acct.nick).catch(() => null);
  if (!entry?.signed) throw new HostError('no-directory-entry', { nick: acct.nick }, `The directory has no account @${acct.nick}.`);
  const check = await verifyDeviceMap(entry.signed, { nick: acct.nick, account: acct.account });
  if (!check.ok) throw new HostError('map-other-account', { nick: acct.nick, error: check.error }, `The published map of @${acct.nick} is not this account's: ${check.error}`);
  let signed = entry.signed, changed = false;
  if (!deviceIn(check.map, core.identity.public.publicKey)) {
    const dev = await deviceEntry({ key: core.identity.public.publicKey, alg: 'ed25519', name: deviceName, platform, protection: 'software' });
    signed = await signDeviceMap({ privateKey: acct.accountKey, account: acct.account, nick: acct.nick, version: check.map.version + 1, devices: [...check.map.devices, dev] });
    await publishMap({ relay, acct, signed, person: entry.person || acct.person || person });
    changed = true;
  }
  await joinLocally({ core, acct, signed, accountId: check.accountId, deviceName, person });
  return { signed, changed };
}

// --register: a brand-new account for the agent, its map holding this core's device only (version 1). The account
// key is saved (save(acct)) before the request, so a lost answer can be retried with the same key and the @nick is
// not lost. existing: an unfinished registration of the same @nick. -> { acct, signed }
export async function registerAccount({ core, nick, relay, existing = null, save, deviceName = DEVICE_NAME, platform = DEVICE_PLATFORM, person = '' }) {
  const n = cleanNick(nick);
  if (!n) throw new HostError('invalid-nick', { nick: String(nick ?? '') }, 'That @nick is not valid.');
  if (core.identity.private.account) throw new HostError('already-joined', {}, 'This host already belongs to an account.');
  if (existing?.registeredAt) throw new HostError('account-exists', { nick: existing.nick }, `There is already an account (@${existing.nick}) in the account file.`);
  if (existing && existing.nick !== n) throw new HostError('unfinished-account', { nick: existing.nick }, `The account file holds an unfinished registration of @${existing.nick}: finish that one or remove the file.`);
  let acct = existing;
  if (!acct) {
    const a = await createAccount();
    acct = { v: 1, nick: n, person: person || n, account: a.account, accountId: a.accountId, accountKey: a.privateKey, createdAt: Date.now() };
    save(acct);
  }
  const dev = await deviceEntry({ key: core.identity.public.publicKey, alg: 'ed25519', name: deviceName, platform, protection: 'software' });
  const signed = await signDeviceMap({ privateKey: acct.accountKey, account: acct.account, nick: n, version: 1, devices: [dev] });
  await publishMap({ relay, acct, signed, person: acct.person });
  acct = { ...acct, signed, registeredAt: Date.now() };
  save(acct);
  await joinLocally({ core, acct, signed, accountId: acct.accountId, deviceName, person });
  return { acct, signed };
}

// ---- Messages -----------------------------------------------------------------------------------------------------
// What the command line prints. A host can replace any of them (and any error, by its code) with `messages`.
export const MESSAGES = {
  label: ({ network }) => (network === 'production' ? 'main network' : 'test network'),
  registered: ({ nick, label, accountId }) => `ready: @${nick} (${label}) is a new account, ${accountId.slice(0, 16)}…, with this host as its device.`,
  'registered-hint': ({ file }) => `The account key is in ${file} (mode 600). Keep a copy somewhere safe: it is what adds or removes this agent's devices.`,
  adopted: ({ nick, label, version, devices, changed }) => `ready: this host is part of @${nick} (${label}), device map version ${version} with ${devices} devices${changed ? '' : ' (it already was)'}.`,
  'adopted-hint': ({ nick }) => `If @${nick} was already one of your contacts, add it again so your Vía learns this new device.`,
  'owner-pinned': ({ nick, label, accountId, version, devices }) => `owner pinned (${label}): @${nick}, account ${accountId.slice(0, 16)}…, device map version ${version} with ${devices} devices.`,
  'owner-hint': () => 'Compare that account id with the one your Vía shows before you trust it. If you change your @nick, run --owner again.',
  'status-profile': ({ created, label }) => `profile: ${created ? 'created' : 'not created yet'} · ${label}`,
  'status-running': ({ pid }) => `running (pid ${pid})`,
  'status-account': ({ ok, nick, version, why }) => (ok ? `account: @${nick}, device map version ${version}` : `account: ${why}`),
  'status-owner': ({ pin }) => (pin ? `owner: @${pin.nick} (account ${pin.accountId.slice(0, 16)}…)` : 'owner: not pinned (everyone gets the canned reply)'),
  'status-budget': ({ usd, cap }) => `spent today: ${usd.toFixed(4)} of ${cap} USD`,
  'status-stop': ({ stopped }) => (stopped ? 'STOP: on (answers nobody)' : 'STOP: off'),
  'status-login': ({ ok }) => (ok ? 'login: durable token file present' : 'login: no usable token file (run login.sh)'),
  started: ({ nick, label, owner, stopped }) => `@${nick} (${label}) · owner ${owner ? `@${owner}` : 'not pinned: only the canned reply'}${stopped ? ' · STOP on' : ''}`,
  'ring-serving': ({ sock }) => `signs call rings on ${sock}`,
  'ring-taken': () => 'another host already serves the ring socket',
  'ring-failed': ({ error }) => `no ring signing: ${error}`,
  relay: ({ status }) => `relay: ${status}`,
  stopping: ({ signal }) => `stopping (${signal})`,
  'not-set-up': ({ why, name, network }) => `Not starting: ${why}. First: node scripts/agent-host/host.mjs --name ${name}${network === 'production' ? ' --network production' : ''} --adopt (or --register <nick>)`,
  'core-start': ({ error }) => `The core did not start: ${error}`,
  'no-account': ({ file, label }) => `No account file for the ${label} at ${file}: run --register <nick>, or put the agent's account file there.`,
  'host-running': ({ pid }) => `The host is already running (pid ${pid}): stop it first.`,
  incomplete: ({ why }) => `Left half done: ${why}.`,
  'missing-nick': ({ flag }) => `Missing the @nick: ${flag} <nick>.`,
  'no-register': () => 'This host does not register accounts.',
};

// ---- The host -----------------------------------------------------------------------------------------------------
// Everything is configurable: folders and files, the brain, the texts, the limits, the classes. See docs/agent-host.md.
export function createAgentHost(options = {}) {
  const name = checkName(options.name);
  const network = options.network ?? 'canary';
  if (!NETWORKS.includes(network)) throw new HostError('bad-network', { network }, '--network is canary or production.');
  const tag = options.tag || network;                              // how file names spell the network
  const conf = path.resolve(options.conf || defaultConfDir(name));
  const profile = path.resolve(options.profile || defaultProfileDir(name, network));
  const files = {
    account: options.accountFile || path.join(conf, `account-${tag}.json`),
    vaultKeys: options.vaultKeysFile || path.join(conf, 'host-vault-keys.json'),
    token: options.tokenFile === undefined ? path.join(conf, 'claude-oauth-token') : options.tokenFile,
    persona: options.personaFile || path.join(conf, 'persona.md'),
    ring: options.ringSocket === true ? path.join(conf, 'host.sock') : (options.ringSocket || null),
  };
  const accountStore = options.accountStore || {
    load: () => { const a = readJson(files.account); return a?.nick && a.account && a.accountKey ? a : null; },
    save: (a) => writeJson(files.account, a),
  };
  const device = { deviceName: options.deviceName || DEVICE_NAME, platform: options.devicePlatform || DEVICE_PLATFORM, person: options.person || '' };
  const texts = { ...TEXTS, ...options.texts };
  const limits = { ...LIMITS, ...options.limits };
  const messages = { ...MESSAGES, ...options.messages };
  const Classes = { Policy: options.Policy || Policy, Memory: options.Memory || Memory, Router: options.Router || Router };
  const prefix = options.prefix || `[${name}]`;
  const label = messages.label({ network });

  const say = (key, params = {}) => console.log(prefix, messages[key](params));
  const text = (e) => (e?.code && messages[e.code] ? messages[e.code](e.params || {}) : e?.message || String(e));
  const fail = (msg, code = 1) => { console.error(prefix, msg); process.exit(code); };
  const why = (a) => (messages[a.code] ? messages[a.code]({}) : a.why);

  const open = () => openCore({ profile, network, vaultKeysFile: files.vaultKeys });
  const newPolicy = (lookup) => new Classes.Policy({ network: tag, conf, lookup, texts, limits, scrubDirs: [conf, profile] });
  const newMemory = () => new Classes.Memory({ dir: memoryDir(conf), ...(options.memoryChannels ? { channels: options.memoryChannels } : {}) });
  async function loadBrain() {
    if (typeof options.brain === 'function') return options.brain();
    if (options.brain) return options.brain;
    return createClaudeBrain({ personaFile: files.persona, tokenFile: files.token, model: options.model, timeZone: options.timeZone,
      log: (w) => console.error(prefix, `claude run failed: ${w}`) });
  }
  async function notRunning() {
    const pid = await profileHolder(profile);
    if (pid) throw new HostError('host-running', { pid }, `The host is already running (pid ${pid}).`);
  }

  async function adopt() {
    const acct = accountStore.load();
    if (!acct?.accountKey) throw new HostError('no-account', { file: files.account, label, network }, `No account file at ${files.account}.`);
    await notRunning();
    const core = await open();
    const { signed, changed } = await adoptDevice({ core, acct, relay: await relayDefaults(network), ...device });
    if (changed) accountStore.save({ ...acct, signed });
    const a = adoption(core);
    if (!a.ok) throw new HostError('incomplete', { why: why(a) }, `Left half done: ${a.why}.`);
    return { ...a, devices: signed.map.devices.length, changed };
  }

  async function register(nick) {
    if (options.register === false) throw new HostError('no-register', {}, 'This host does not register accounts.');
    const existing = accountStore.load();
    if (existing?.registeredAt) throw new HostError('account-exists', { nick: existing.nick }, `There is already an account (@${existing.nick}) in ${files.account}.`);
    await notRunning();
    const core = await open();
    const { acct, signed } = await registerAccount({ core, nick, relay: await relayDefaults(network), existing, save: accountStore.save, ...device });
    return { nick: acct.nick, accountId: acct.accountId, version: signed.map.version };
  }

  async function owner(nick) {
    const relay = await relayDefaults(network);
    return pinOwner({ nick, network: tag, conf, lookup: (n) => directoryLookup(relay, n) });
  }

  async function status() {
    const out = { network, label, conf, profile, created: fs.existsSync(path.join(profile, 'vault')) };
    if (out.created) {
      out.pid = await profileHolder(profile);
      if (!out.pid) out.adoption = adoption(await open());
    }
    out.pin = readOwnerPin(tag, conf);
    out.budget = newPolicy().budget();
    out.stopped = fs.existsSync(stopFile(conf));
    if (files.token) out.login = Boolean(readTokenFile(files.token));
    return out;
  }

  // Runs until SIGINT or SIGTERM. A host that is not set up exits cleanly (code 0): launchd, which restarts it only
  // after a crash, does not keep starting it.
  async function run() {
    const core = await open();
    const a = adoption(core);
    if (!a.ok) fail(messages['not-set-up']({ why: why(a), name, network }), 0);
    try { await core.start(); } catch (e) {
      fail(e.code === 'PROFILE_IN_USE' ? e.message : messages['core-start']({ error: e.message }), e.code === 'PROFILE_IN_USE' ? 0 : 1);
    }
    const policy = newPolicy((nick) => directoryLookup(core.remoteChat.settings(), nick));
    const memory = newMemory();
    memory.ensure();
    const brain = await loadBrain();
    const router = new Classes.Router({ core, policy, brain, memory }).attach();
    const housekeeping = () => {
      try { memory.prune(); } catch {}
      try { policy.pruneLogs(); } catch {}
      void router.sweep?.().catch(() => {});   // strangers an earlier run left behind
    };
    housekeeping();
    let ring = null;
    if (files.ring) {
      const ops = typeof options.socketOps === 'function' ? options.socketOps({ core, policy, memory, router }) || {} : {};
      ring = await serveRing({ sign: (p) => core.signRing(p), network: tag, sock: files.ring, ops, ...(options.socketMaxBytes ? { maxRequestBytes: options.socketMaxBytes } : {}) })
        .catch((e) => { say('ring-failed', { error: e.message }); return false; });
      if (ring) say('ring-serving', { sock: files.ring });
      else if (ring === null) say('ring-taken');
    }
    const pin = policy.pin();
    say('started', { nick: a.nick, label, owner: pin?.nick || '', stopped: policy.stopped() });
    let last = '';
    core.on('change', () => { const s = core.remoteChat.status; if (s !== last) { last = s; say('relay', { status: s }); } });
    setInterval(housekeeping, 6 * 3600_000).unref();
    let stopping = false;
    const shutdown = async (signal) => {
      if (stopping) return;
      stopping = true;
      say('stopping', { signal });
      router.detach();
      if (ring) await ring.close().catch(() => {});
      await Promise.race([router.idle(), new Promise((r) => setTimeout(r, 5000))]);
      await core.stop().catch(() => {});
      process.exit(0);
    };
    for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => void shutdown(sig));
    return { core, policy, memory, router, ring };
  }

  // The command line: one of --register <nick>, --adopt, --owner <nick>, --status, or nothing to run.
  async function cli(args = []) {
    const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? String(args[i + 1] || '') : ''; };
    try {
      if (args.includes('--register')) {
        if (options.register === false) fail(messages['no-register']());
        if (!cleanNick(opt('--register'))) fail(messages['missing-nick']({ flag: '--register' }));
        const r = await register(opt('--register'));
        say('registered', { ...r, label });
        say('registered-hint', { file: files.account });
        process.exit(0);
      }
      if (args.includes('--adopt')) {
        const r = await adopt();
        say('adopted', { ...r, label });
        say('adopted-hint', { nick: r.nick });
        process.exit(0);
      }
      if (args.includes('--owner')) {
        if (!cleanNick(opt('--owner'))) fail(messages['missing-nick']({ flag: '--owner' }));
        const pin = await owner(opt('--owner'));
        say('owner-pinned', { ...pin, label });
        say('owner-hint');
        process.exit(0);
      }
      if (args.includes('--status')) {
        const s = await status();
        say('status-profile', { created: s.created, label });
        if (s.pid) say('status-running', { pid: s.pid });
        else if (s.adoption) say('status-account', { ...s.adoption, why: s.adoption.ok ? '' : why(s.adoption) });
        say('status-owner', { pin: s.pin });
        say('status-budget', { usd: s.budget.usd, cap: s.budget.capUsd });
        say('status-stop', { stopped: s.stopped });
        if (s.login !== undefined) say('status-login', { ok: s.login });
        process.exit(0);
      }
    } catch (e) { fail(text(e)); }
    return run();
  }

  return { name, network, tag, conf, profile, files, texts, limits, messages, adopt, register, owner, status, run, cli };
}

// ---- Command line -------------------------------------------------------------------------------------------------
const USAGE = `Vía agent host: runs an AI agent as a Vía contact (docs/agent-host.md).

  node scripts/agent-host/host.mjs --name <agent> [--network canary|production] [options]   run the agent
    --register <nick>     once: create the agent's account (@nick) with this host as its device
    --adopt               once: this host joins the account in the account file
    --owner <nick>        once: pin your account key as the owner's (the @nick is used once, to look it up)
    --status              show what is set up (no network access)

  Options (defaults in brackets):
    --conf <dir>          the agent's private folder [~/.config/via-agents/<agent>/]
    --profile <dir>       the core's profile [~/Library/Application Support/ViaAgents/<agent>/<network>/ on macOS,
                          $XDG_DATA_HOME/via-agents/<agent>/<network>/ elsewhere]
    --account-file <file> the agent's account key and @nick [<conf>/account-<network>.json]
    --token-file <file>   the durable login token from login.sh [<conf>/claude-oauth-token]
    --persona <file>      the persona text [<conf>/persona.md, else a built-in one]
    --config <file>       texts, limits, model, deviceName, person, timeZone [<conf>/config.json, optional]
    --model <model>       the Claude model [haiku]
    --ring-socket         let local processes of this user get call rings signed [<conf>/host.sock]`;

// config.json (mode 600): only these keys, checked.
export function readConfigFile(file) {
  const c = readJson(file) || {};
  const out = {};
  const str = (v, max) => (typeof v === 'string' && v.trim() && v.length <= max ? v : undefined);
  if (c.texts && typeof c.texts === 'object') {
    out.texts = Object.fromEntries(Object.entries(c.texts).filter(([k, v]) => k in TEXTS && str(v, 1000)));
  }
  if (c.limits && typeof c.limits === 'object') {
    out.limits = Object.fromEntries(Object.entries(c.limits).filter(([k, v]) => k in LIMITS && Number.isFinite(v) && v > 0));
  }
  for (const k of ['model', 'deviceName', 'person', 'timeZone']) if (str(c[k], 80)) out[k] = c[k];
  return out;
}

async function main(args) {
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? String(args[i + 1] || '') : ''; };
  if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
  if (!opt('--name')) { console.error(USAGE); process.exit(1); }
  try {
    const name = checkName(opt('--name'));
    const network = opt('--network') || 'canary';
    if (!NETWORKS.includes(network)) throw new HostError('bad-network', { network }, '--network is canary or production.');
    const conf = opt('--conf') || defaultConfDir(name);
    const config = readConfigFile(opt('--config') || path.join(conf, 'config.json'));
    const host = createAgentHost({
      ...config, name, network, conf,
      ...(opt('--profile') ? { profile: opt('--profile') } : {}),
      ...(opt('--account-file') ? { accountFile: opt('--account-file') } : {}),
      ...(opt('--token-file') ? { tokenFile: opt('--token-file') } : {}),
      ...(opt('--persona') ? { personaFile: opt('--persona') } : {}),
      ...(opt('--model') ? { model: opt('--model') } : {}),
      ...(args.includes('--ring-socket') ? { ringSocket: true } : {}),
    });
    await host.cli(args);
  } catch (e) {
    console.error('[agent-host]', e.message);
    process.exit(1);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
