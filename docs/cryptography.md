# Cryptography

This page lists what protects each part of Vía **today**, layer by layer, and what is still missing. It is a map of
the code, not a guarantee. Vía has **not** been audited by a third party. [SECURITY.md](../SECURITY.md) is the
reference for the threat model and for how to report a vulnerability.

All primitives come from the platform: Node's `crypto` on desktop, WebCrypto plus a vendored ML-KEM implementation
in the browser, and the JDK plus BouncyCastle on Android.

## Summary

| Layer | What protects it | Notes |
| --- | --- | --- |
| Device identity | Ed25519 key per device | Kept in the local vault (see [Keys at rest](#keys-at-rest)). Browsers without Ed25519 in WebCrypto use a P-256 key and cannot hold sealed sessions. |
| Account identity | Ed25519 account key | Signs the device map and the `@nick` claim. See [Identity](identity.md). |
| LAN | HTTPS (TLS) with self-signed P-256 certificates, pinned after pairing; every request signed with the Ed25519 device key | Vía configures nothing post-quantum in TLS. Discovery announcements are unsigned and carry the device name, display name and `@nick` in the clear. |
| Relay sessions | P-256 ECDH signed with Ed25519, HKDF-SHA-256, AES-256-GCM | Adds ML-KEM-768 when both devices support it, which current desktop, Android and web apps do. |
| Mailbox | X25519 + ML-KEM-768 to a long-term mailbox key, AES-256-GCM, Ed25519 signature | No forward secrecy (long-term key). See [Mailbox](mailbox.md). |
| Groups | Signed state chain; per-epoch 32-byte secret, HKDF-SHA-256, AES-256-GCM for the state kept on the relay | Messages are sealed into each recipient device's mailbox. See [Groups](groups.md). |
| Calls | WebRTC (DTLS-SRTP) | Signalling is neither sealed nor authenticated by device keys. |
| Account recovery | PBKDF2-SHA-256 (600,000 iterations) + HKDF-SHA-256 + AES-256-GCM | The relay releases the wrapped key only with a valid authenticator code, but it holds the authenticator secret too. See [Recovery](#recovery). |
| Backups | AES-256-GCM, key derived with HKDF-SHA-256 from the account key | Devices that hold the account key can restore. Without an account key, a key derived from the device's own keys is used. |
| Telegram archive | X25519 per archive, ephemeral X25519 per block, HKDF-SHA-256, AES-256-GCM | See [Telegram archive](../infra/relay/TELEGRAM.md). |
| Agent secrets | X25519 + HKDF-SHA-256 + AES-256-GCM, Ed25519 signature | Kept in memory only, with a TTL. |
| Share links | A random secret in the link (the device keeps only its SHA-256); TLS with the device's self-signed certificate on the LAN, or through a Cloudflare quick tunnel on the internet | Not end-to-end encrypted: Cloudflare terminates TLS for internet links. |
| HITL ledger | SHA-256 hash chain, Ed25519 signature per entry with the device identity key | Desktop only. `verifyChain` checks every link and signature. A local record: whoever controls the device can rewrite it. |

## Keys at rest

| Platform | Where the device keys live |
| --- | --- |
| macOS | Encrypted with the system Keychain (Electron `safeStorage`). |
| Windows | Encrypted with DPAPI (Electron `safeStorage`). |
| Linux | Encrypted with a key kept in the Secret Service keyring (`secret-tool`). There is no plaintext fallback: without a working keyring the app refuses to store keys. |
| Android | `identity.enc`, encrypted with AES-GCM under a key held in the Android Keystore (no user authentication required to use it). The TLS key is a P-256 key generated inside the Keystore. |
| Web | In the browser's IndexedDB. The device key and the mailbox X25519 key are non-extractable WebCrypto keys; the mailbox ML-KEM secret is stored as raw bytes, and an account key created in the browser is stored extractable and only in that browser. There is no OS keychain and no biometric protection. |

`npm run dev` and `npm run web` start a development core whose keys are stored in plaintext in `.via-dev/` (or
`VIA_DATA_DIR`), **not** protected by the OS. Use them only for development.

## Relay sessions

The code is `core/remote-crypto.js`, with the same wire format in the browser (`renderer/web-relay.js`) and on Android
(`RemoteCrypto.java`). Each time a device connects to the relay it makes a new ephemeral P-256 key pair (and, if it
supports ML-KEM, a new ML-KEM-768 key pair). It sends each known device a `hello` with that public key, a session id
and a timestamp, signed with its Ed25519 device key, and repeats it every minute. The receiver checks the signature
against the key it already knows for that device and rejects hellos more than 120 seconds old or ahead.

- Session key: `HKDF-SHA-256(ECDH shared secret, salt = 32 zero bytes, info = "via-remote-v1\n" + context)`.
- Each envelope: AES-256-GCM with a random 12-byte IV and AAD that binds sender, recipient, session, packet id and
  timestamp.
- Replay: envelopes more than 120 seconds old or ahead, or whose id was already seen, are dropped.
- Forward secrecy: the ephemeral keys live only as long as the relay connection, so a later theft of a device's
  long-term keys does not decrypt recorded sessions.
- What is not sealed: the hello itself, which carries the sender's public key, device name, display name, `@nick`
  and platform in the clear. See [Protocol](protocol.md#3-sealed-sessions).

**Post-quantum.** A device that supports ML-KEM-768 advertises it with an unsigned hint (`caps: ["pq1"]`) and puts its
ML-KEM public key in the signed part of the hello. When both sides support it, the device with the larger session id
encapsulates to the other's key, and the session key becomes
`HKDF-SHA-256(ECDH secret ‖ ML-KEM secret, …, "via-remote-v2-pq\n" + context)`. All three cores support it today:
Node through `crypto.encapsulate` (Node 24 and the Electron that ships it), Android through BouncyCastle, and the browser
through a vendored copy of `@noble/post-quantum` (`renderer/vendor/ml-kem.js`). Once a device has completed a hybrid
session with another, it remembers that and refuses a later classical hello from it.

Limits: before that first hybrid session, an attacker who controls the relay could strip the unsigned hint and keep
the session classical; sessions with older versions are classical; and identity signatures (Ed25519, P-256) are not
post-quantum. This layer has not been reviewed externally.

## The relay can see

The relay authenticates devices by signature and forwards sealed envelopes it cannot open. It does see metadata:
IP addresses, device addresses (hashes of public keys), who sends to whom, sizes and timing, and the names in session
hellos. It hosts the public `@nick` directory, the encrypted recovery copies with their authenticator secrets, the
mailbox, group slots and, with nearby discovery on, the names and LAN addresses of nearby devices. The web app no
longer stores message text on the relay; the relay erases what older web versions stored there. The relay
access token shipped in the clients is public; it is a rate-limit key, not a secret. [SECURITY.md](../SECURITY.md)
lists everything the relay stores.

## Recovery

The wrap is described in [Identity](identity.md#recovery). The relay keeps both the phrase-wrapped copy of the account
key and the authenticator secret that gates it, so against whoever controls the relay the account key is protected by
the phrase alone (an offline guess costs 600,000 PBKDF2-SHA-256 iterations). [SECURITY.md](../SECURITY.md#account-recovery)
goes through each attacker.

## Calls

Calls are WebRTC: media is encrypted with DTLS-SRTP between the two endpoints, and only STUN servers are used (no TURN).
Signalling goes through a relay room named after the callee's `@nick` that is protected only by the public relay
token. The ring itself is signed by the calling device's key and checked against the caller's signed device map or a
stored contact ([Identity](identity.md#who-is-calling)); a ring that is unsigned or does not verify shows only the
device label, as "sin verificar". The rest of the signalling is neither sealed nor signed: someone who knows your
`@nick` can still send an unverified ring and see the session description (SDP), which includes IP addresses, and the
DTLS fingerprint in it is not bound to the caller's device key. "Verificado" covers who rang, not the media stream.

## HITL ledger

The desktop core keeps a ledger of human decisions in `hitl-ledger.jsonl` in its data folder
(`core/hitl-ledger.js`). It records:

- approvals and rejections of agent requests (`approval`), with whether a second factor was required and checked;
- approvals and rejections you give to a request from another of your devices (`remote-approval`), with the Ed25519
  signature of your answer;
- answers to decision cards (`decision`), given on this device or on another one whose signed answer checked out.

Each entry carries the SHA-256 of the previous entry (`prevHash`) and of its own canonical JSON (`entryHash`), the
public key of the device identity that signed it (`signerKey`), and an Ed25519 signature over the entry
(`entrySig`). The ledger reads the identity when it records, so it signs with the current device key (also after an
account recovery) and records nothing while no identity is loaded. `verifyChain` checks every link, every hash and
every signature against the key the entry stores. Entries written by the 1.x preview builds have no `signerKey`: they are counted
as legacy, checked by hash only, and accepted only before the first signed entry. Signed entries whose key is not the
current device key are counted apart. The Agents screen shows the ledger, read-only, with the state of the chain.

Limits:

- It is a local record, not proof for anyone else: whoever controls the device and its keys can rewrite and re-sign
  the whole chain.
- It keeps the last 1,000 entries, and a failure to write it does not block the decision it records.
- Android and the web app keep no ledger.

## Agent secrets

`share_secret` (see [MCP](mcp.md)) seals a secret for one authorized device with an ephemeral X25519 key, HKDF-SHA-256
and AES-256-GCM, and signs the envelope with Ed25519 (suite `x25519-hkdf-sha256-aes-256-gcm-ed25519`). The receiving
core keeps it in memory only, for up to 24 hours (one hour by default), and can delete it on first read.

## Known gaps

- No external audit.
- First contact relies on the directory (trust on first use). There is no safety-number comparison on any platform,
  and no warning if a contact's `@nick` later points to another account.
- Post-quantum protection is partial: LAN TLS, call media, identity signatures and sessions with older versions are
  classical, and a first relay session can be kept classical by the relay.
- The mailbox has no forward secrecy.
- Call signalling is neither sealed nor authenticated by device keys.
- The HITL ledger is a desktop-only local record: the device that signs it can also rewrite it.
- macOS and Windows builds are not code-signed. The `curl` installer checks downloads against the release's
  `SHA256SUMS`, which proves integrity, not origin.
- No specific countermeasures against timing side channels.
