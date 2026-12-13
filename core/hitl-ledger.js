import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_LEDGER_ENTRIES = 1000;

export const RBAC_ROLES = ['reader', 'editor', 'operator', 'admin'];

const SENSITIVE_ACTIONS = new Set([
  'channel.delete',
  'channel.update',
  'channel.members',
  'chat.clear',
  'channel.clear',
  'agent.create',
  'agent.revoke',
  'agent.delete',
  'file.remove',
  'deploy',
  'secret.read',
  'transfer.high_value',
]);

export function evaluateHitlPolicy({ role = 'operator', action = '', require2fa = false } = {}) {
  const cleanRole = RBAC_ROLES.includes(role) ? role : 'operator';
  const cleanAction = String(action || '').trim().toLowerCase();
  const isSensitive = Boolean(
    require2fa
    || cleanRole === 'admin'
    || SENSITIVE_ACTIONS.has(cleanAction)
    || /delete|revoke|clear|admin|deploy|secret|2fa|payment/i.test(cleanAction)
  );
  return {
    role: cleanRole,
    action: cleanAction || 'operation',
    required2fa: isSensitive,
    riskLevel: isSensitive ? 'high' : (cleanRole === 'reader' ? 'low' : 'medium'),
  };
}

function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function sha256Hex(input) {
  return crypto.createHash('sha256').update(typeof input === 'string' ? input : canonicalJson(input)).digest('hex');
}

function signEd25519(privateKey, payload) {
  return crypto.sign(null, Buffer.from(canonicalJson(payload), 'utf8'), privateKey).toString('base64url');
}

function verifyEd25519(publicKeyPemOrKey, payload, sigB64Url) {
  try {
    return crypto.verify(
      null,
      Buffer.from(canonicalJson(payload), 'utf8'),
      publicKeyPemOrKey,
      Buffer.from(String(sigB64Url || ''), 'base64url')
    );
  } catch {
    return false;
  }
}

/**
 * Verifies a privacy-preserving Vía HITL approval receipt without requiring the user's raw identity handle.
 * Optionally checks the Vía network issuer certificate signature if `issuerPublicKeyPem` is supplied.
 */
export function verifyHitlReceipt(receipt, issuerPublicKeyPem = null) {
  if (!receipt || typeof receipt !== 'object' || receipt.schema !== 'via.hitl.receipt/1') {
    return { valid: false, reason: 'Esquema de recibo inválido.' };
  }
  const { viaCert, receiptSig, ...body } = receipt;
  if (!viaCert || viaCert.schema !== 'via.net.cert/1' || !viaCert.subjectPubPem || !receiptSig) {
    return { valid: false, reason: 'Falta certificado de red Vía o firma del recibo.' };
  }
  const { certSig, ...certBody } = viaCert;
  const computedCertFp = sha256Hex(certBody).slice(0, 32);
  if (body.certFingerprint !== computedCertFp) {
    return { valid: false, reason: 'Huella del certificado de red Vía alterada.' };
  }
  const receiptOk = verifyEd25519(viaCert.subjectPubPem, { ...body, certFingerprint: computedCertFp }, receiptSig);
  if (!receiptOk) {
    return { valid: false, reason: 'Firma criptográfica del recibo inválida.' };
  }
  let issuerVerified = null;
  if (issuerPublicKeyPem) {
    issuerVerified = verifyEd25519(issuerPublicKeyPem, certBody, certSig);
    if (!issuerVerified) {
      return { valid: false, reason: 'Certificado de red Vía no coincide con la autoridad emisora.' };
    }
  }
  const expired = Boolean(viaCert.expiresAt && Date.now() > Number(viaCert.expiresAt));
  return {
    valid: true,
    expired,
    issuerVerified,
    certFingerprint: computedCertFp,
    decision: body.decision,
    verified2fa: Boolean(body.verified2fa),
    role: body.role,
    channelId: body.channelId || '',
    ledgerEntryHash: body.ledgerEntryHash || '',
  };
}

const clip = (value, max) => String(value ?? '').slice(0, max);

/**
 * Local hash-chained ledger of human decisions (agent approvals and rejections, remote approvals, decision-card
 * answers), each entry signed with this device's Ed25519 identity key, plus ephemeral Vía Network Certificate receipts.
 *
 * `getIdentity` returns the core's identity ({ public.publicKey, private.signingKey }); it is read on every record
 * because the identity loads after the core is built and changes on account recovery. Every entry records the public
 * key that signed it. Entries written before entries were signed with the device key carry no signer key: they are
 * "legacy", checked by hash only, and may only precede the signed ones.
 */
export class HitlLedger {
  constructor(dataDir, getIdentity = () => null) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'hitl-ledger.jsonl');
    this.getIdentity = getIdentity;
    this.entries = [];
    this._load();
  }

  _getIssuerKeys() {
    const identity = this.getIdentity();
    const privateKey = identity?.private?.signingKey, publicKeyPem = identity?.public?.publicKey;
    if (!privateKey || !publicKeyPem) throw new Error('La identidad del equipo todavía no está disponible.');
    return { privateKey, publicKeyPem };
  }

  _load() {
    try {
      if (!fs.existsSync(this.file)) return;
      const lines = fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean);
      for (const line of lines.slice(-MAX_LEDGER_ENTRIES)) {
        try {
          const parsed = JSON.parse(line);
          if (parsed && typeof parsed === 'object') this.entries.push(parsed);
        } catch {}
      }
    } catch {}
  }

  _persist() {
    try {
      const slice = this.entries.slice(-MAX_LEDGER_ENTRIES);
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, slice.map(e => JSON.stringify(e)).join('\n') + (slice.length ? '\n' : ''), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
    } catch {}
  }

  /**
   * Records an immutable device-local ledger entry and mints a Vía Network Certificate receipt
   * using an ephemeral Ed25519 key (never exposing the approver's raw root public key to the requester).
   */
  recordDecision({
    kind = 'record',
    approvalId = '',
    agentId = '',
    agentName = '',
    channelId = '',
    action = 'operation',
    role = '',
    decision = 'approved',
    required2fa = false,
    verified2fa = false,
    detail = '',
    peerId = '',
    answerSig = '',
  } = {}) {
    const now = Date.now();
    const issuer = this._getIssuerKeys();
    const issuerFingerprint = sha256Hex(issuer.publicKeyPem).slice(0, 16);

    // Ephemeral per-approval keypair certified by the Vía node (privacy-preserving handshake proof)
    const eph = crypto.generateKeyPairSync('ed25519');
    const subjectPubPem = eph.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const certBody = {
      schema: 'via.net.cert/1',
      network: 'via-p2p',
      issuerFingerprint,
      subjectPubPem,
      scope: { channelId: String(channelId || ''), role: String(role || ''), action: String(action || 'operation') },
      issuedAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000,
    };
    const certSig = signEd25519(issuer.privateKey, certBody);
    const certFingerprint = sha256Hex(certBody).slice(0, 32);
    const viaCert = { ...certBody, certSig };

    const prev = this.entries[this.entries.length - 1];
    const seq = (prev?.seq || 0) + 1;
    const prevHash = prev?.entryHash || 'GENESIS';
    const receiptId = `rcpt_${crypto.randomBytes(8).toString('hex')}`;

    const coreEntry = {
      seq,
      prevHash,
      at: new Date(now).toISOString(),
      kind: ['approval', 'remote-approval', 'decision', 'record'].includes(kind) ? kind : 'record',
      approvalId: clip(approvalId || `ap_${seq}`, 100),
      agentId: clip(agentId, 100),
      agentName: clip(agentName || 'Agente MCP', 80),
      channelId: clip(channelId, 100),
      action: clip(action || 'operation', 80),
      role: clip(role, 20),
      decision: ['rejected', 'answered'].includes(decision) ? decision : 'approved',
      required2fa: Boolean(required2fa),
      verified2fa: Boolean(verified2fa),
      ...(detail ? { detail: clip(detail, 200) } : {}),
      ...(peerId ? { peerId: clip(peerId, 100) } : {}),
      ...(answerSig ? { answerSig: clip(answerSig, 200) } : {}),
      receiptId,
      certFingerprint,
      signerKey: issuer.publicKeyPem,
    };
    const entryHash = sha256Hex(coreEntry);
    const entrySig = signEd25519(issuer.privateKey, { ...coreEntry, entryHash });
    const ledgerEntry = { ...coreEntry, entryHash, entrySig };

    this.entries.push(ledgerEntry);
    if (this.entries.length > MAX_LEDGER_ENTRIES) this.entries = this.entries.slice(-MAX_LEDGER_ENTRIES);
    this._persist();

    const receiptBody = {
      schema: 'via.hitl.receipt/1',
      receiptId,
      approvalId: coreEntry.approvalId,
      decision: coreEntry.decision,
      channelId: coreEntry.channelId,
      action: coreEntry.action,
      role: coreEntry.role,
      required2fa: coreEntry.required2fa,
      verified2fa: coreEntry.verified2fa,
      issuedAt: now,
      ledgerSeq: seq,
      ledgerEntryHash: entryHash,
      certFingerprint,
    };
    const receiptSig = signEd25519(eph.privateKey, receiptBody);
    const receipt = { ...receiptBody, viaCert, receiptSig };

    return { entry: ledgerEntry, receipt };
  }

  /**
   * Checks the hash links and every signature against the key recorded in its entry. Legacy (unsigned) entries are
   * checked by hash only and are accepted only before the first signed one. `otherKey` counts signed entries whose
   * key is not this device's current identity key (written before an account recovery, or copied from elsewhere).
   */
  verifyChain() {
    let signed = 0, legacy = 0, otherKey = 0;
    let current = null;
    try { current = this._getIssuerKeys().publicKeyPem; } catch {}
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      const expectedPrev = i === 0 ? (e.seq === 1 ? 'GENESIS' : e.prevHash) : this.entries[i - 1].entryHash;
      if (e.prevHash !== expectedPrev) return { valid: false, brokenAt: e.seq, reason: 'chain' };
      const { entryHash, entrySig, ...coreEntry } = e;
      if (sha256Hex(coreEntry) !== entryHash) return { valid: false, brokenAt: e.seq, reason: 'hash' };
      if (!e.signerKey) {
        if (signed) return { valid: false, brokenAt: e.seq, reason: 'unsigned' };
        legacy++;
        continue;
      }
      if (!verifyEd25519(e.signerKey, { ...coreEntry, entryHash }, entrySig)) return { valid: false, brokenAt: e.seq, reason: 'signature' };
      signed++;
      if (current && e.signerKey !== current) otherKey++;
    }
    return { valid: true, count: this.entries.length, signed, legacy, otherKey };
  }

  getSummary() {
    const chain = this.verifyChain();
    return {
      schema: 'via.hitl.ledger/1',
      chainValid: chain.valid,
      ...(chain.valid ? { signed: chain.signed, legacy: chain.legacy, otherKey: chain.otherKey } : { brokenAt: chain.brokenAt, reason: chain.reason }),
      total: this.entries.length,
      entries: this.entries.slice(-100).reverse().map(({ signerKey, entrySig, ...e }) => ({ ...e, signed: Boolean(signerKey) })),
    };
  }
}
