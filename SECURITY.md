# Vía Security Policy

## Reporting a vulnerability

If you find a security vulnerability in Vía, please report it privately:

- Use **GitHub private vulnerability reporting**: [open a private report](https://github.com/tanoy2k/via-p2p/security/advisories/new)
  (repository **Security** tab → **Report a vulnerability**).
- **Do not** disclose it in public issues, pull requests or discussions until a fix is available.
- Include what you found, the affected version and platform, steps or a proof of concept, and the impact you expect.

We aim to acknowledge reports within 72 business hours, keep you informed while we work on a fix, and coordinate
disclosure with you. We are happy to credit you in the advisory unless you prefer otherwise.

## Supported versions

Vía is a young project maintained on a single release line. Security fixes go into the next release; older releases
are not patched.

| Version | Supported |
| --- | --- |
| Latest release ([releases](https://github.com/tanoy2k/via-p2p/releases/latest)) | Yes |
| Any earlier release | No, please update |

---

## Audit status

> **Vía has not been externally audited.** The cryptographic code uses standard primitives (NIST, IETF) from the
> platform's libraries, but no independent cryptography specialist has reviewed how Vía puts them together.

We plan to seek an external audit once the project is stable enough. Until then the source code is open for public
review. [Cryptography](docs/cryptography.md) maps what protects each layer, with file names.

---

## Threat model

### What Vía protects against

| Threat | Protection |
| --- | --- |
| **Passive interception on the local network** | Devices talk over HTTPS. Each device has a self-signed certificate that its paired devices pin by fingerprint, and every request is signed with the sender's Ed25519 device key. |
| **Passive interception through the relay** | Sealed sessions: ephemeral P-256 ECDH, signed with each device's Ed25519 key, HKDF-SHA-256 and AES-256-GCM. The relay forwards envelopes it cannot open. |
| **"Harvest now, decrypt later" through the relay** | Relay sessions add ML-KEM-768 (FIPS 203) to the P-256 exchange whenever both devices support it, which current desktop, Android and web apps do. Mailbox envelopes always combine X25519 with ML-KEM-768. See the limits below. |
| **Downgrade of a post-quantum session** | Once a device has completed a hybrid exchange with another, it refuses classical hellos from it. |
| **Replayed relay packets** | Hellos and envelopes carry a timestamp and a random id; anything older or newer than 120 seconds, or with an id already seen, is dropped. LAN requests carry a timestamp (60 seconds) and a nonce that is remembered for 2 minutes. |
| **A forged device joining your account** | Your own devices are the ones listed in the device map signed by your account key, and a device adopts an account only after it finds its own key in the published map. |
| **Agents acting beyond their grant** | Each MCP integration has a scoped token that the core checks on every request, and a requests-per-minute limit it enforces. Operations an agent asks for wait for your approval; outside an everyday set of channel, message, file, share-link and transfer operations (agents, devices, pairing, updates and settings), approving needs a second-factor check from the last five minutes. Agents cannot run commands; the closest they get is asking you to approve opening a file in its default application. |
| **Keys at rest** | Desktop: macOS Keychain or Windows DPAPI (through Electron's `safeStorage`), or the Secret Service on Linux (`secret-tool`, no plaintext fallback). Android: `identity.enc`, encrypted with an AES-GCM key held in the Android Keystore. |

### What Vía does NOT protect against (known limitations)

| Scenario | Limitation |
| --- | --- |
| **Compromised device** | An attacker with root or admin access to a device, or who can use your unlocked session, can read its keys and messages. |
| **Trust on first use** | When you add someone by `@nick`, Vía trusts the device keys the directory returns. It does not pin the contact's account key, does not warn if a `@nick` later points to another account, and offers no safety-number comparison on any platform. Whoever controls the directory could impersonate someone you add for the first time. Linking your own devices does require comparing a code on both screens. |
| **Partial post-quantum protection** | The LAN uses whatever TLS key exchange the platform negotiates; Vía configures nothing post-quantum there. Relay sessions with older versions stay classical. Before two devices have completed one hybrid exchange, the post-quantum capability is an unsigned hint, so an attacker who controls the relay could keep that first session classical. Identity signatures (Ed25519, P-256) and call media are not post-quantum. |
| **Metadata** | The relay sees IP addresses, device addresses (hashes of public keys), who sends to whom, sizes and timing. Session hellos carry the device name, display name, `@nick` and platform in the clear, and are sent through the relay every minute to each known device (your contacts' and your own) that is not reachable on the LAN. LAN announcements carry the device id, name, platform, `@nick` and display name in the clear. |
| **Nearby discovery** | Nearby discovery is on by default. While it is on, a desktop or Android device posts its name, `@nick`, display name, public key and LAN address and port to the relay every 15 seconds, and the relay shows them to other devices behind the same public IP address. Turn nearby discovery off in the settings to stop it. A separate setting, off by default, "Mostrarme a personas a menos de 70 km", also shows your display name, `@nick` and public key (not your LAN address or device id) to people who turned it on too and whom Cloudflare's geolocation of the IP address places within about 70 km; the relay uses only that geolocation, rounded to about 11 km, never a location the client sends. "Same network" means the same public IP address as the relay sees it: behind carrier-grade NAT (common on mobile data), a shared VPN exit or a large office or campus network, strangers share that address and see your device name, display name, `@nick`, public key and LAN address. Nearby entries are not signed: anyone with the public relay token can post entries with any name, `@nick` and public key to the list of their network (or of their area, with the 70 km setting), and can remove someone else's entry from it by its device id or public key. |
| **Call signalling** | Calls are WebRTC (DTLS-SRTP media). Signalling goes through a relay room named after your `@nick`. The ring is signed by the calling device's key and checked against the caller's signed device map or a stored contact ([Identity](docs/identity.md#who-is-calling)); a ring that is unsigned or does not verify shows only the device label, as "sin verificar". Nothing else in the signalling is sealed or signed: anyone with the public relay token who knows your `@nick` can still send an unverified ring and read the session descriptions (SDP), which include IP addresses, and the DTLS fingerprint in them is not bound to the caller's device key, so "verificado" covers who rang, not the media stream. There is no TURN server. |
| **Recovery** | See [Account recovery](#account-recovery): against whoever controls the relay, your account key is protected by your recovery phrase alone. |
| **Old web data on the relay** | Older versions of the web app stored message text, contacts and channel lists on the relay, and could store a phrase-encrypted "seed vault". The relay no longer accepts or serves any of it, seed vaults included, and the web app no longer sends text there. The relay erases each account's old copy when a request names that account, and a scheduled job erases the rest, 25 accounts every 10 minutes, for every `@nick` the relay has seen in a sign-in session, a sign-in challenge or the directory. |
| **Web app keys** | In the browser, keys live in IndexedDB with no OS keychain and no biometrics. The device key is non-extractable, but an account key created in the browser is stored as an extractable key and only in that browser: it has no recovery copy, and signing out of the browser deletes it. |
| **Share links** | A temporary link is a bearer secret: anyone who has it can download the files until it expires (1 minute to 24 hours) or you revoke it. Links are served by your desktop or Android device, either on the LAN with the device's self-signed certificate, or on the internet through a Cloudflare quick tunnel (`cloudflared`, a `trycloudflare.com` address), where Cloudflare terminates TLS and could see the files. Links that last more than an hour need a recent second-factor check. |
| **Relay token in the clients** | The relay access token is in the public code (`core/remote.js`, `scripts/build-pages.mjs`, `renderer/v2/v2.js` and the Android app). It limits use of the relay; it is not a secret and not an encryption key. |
| **HITL approval ledger** | On desktop, `core/hitl-ledger.js` records approvals and rejections of agent requests, approvals you give to another device, and answers to decision cards. Each entry is chained to the previous one with SHA-256 and signed with the device's Ed25519 identity key, whose public key the entry stores, and `verifyChain` checks every link and every signature; entries written by the 1.x preview builds carry no signer and are reported as legacy, checked by hash only. It is a local record, not proof for anyone else: whoever controls the device and its keys can rewrite and re-sign it, it keeps the last 1,000 entries, and a failure to write it does not block the decision. Android and the web app keep no ledger. |
| **Denial of service** | An attacker can flood the relay or the local network. Daily quotas per device limit the damage on the relay. |
| **Timing side channels** | No specific countermeasures against timing attacks have been implemented. |
| **Binaries** | macOS (`identity: null`) and Windows (`signExecutable: false`) builds ship without developer signing. `scripts/install.sh` checks each download against the release's `SHA256SUMS`, which comes from the same release: it catches corrupted or swapped downloads, not a compromised release. Android release APKs are signed with the project's release key outside CI, on the maintainer's machine, and attached to the release afterwards; a debug-signed APK is never published. |

---

## Account recovery

Recovery needs your **`@nick`**, your **recovery phrase** and a current code from your **authenticator app**. When you
set the phrase (in the desktop or Android app), the device encrypts your account key and your authenticator secret
with a key derived from the phrase (PBKDF2-SHA-256 with 600,000 iterations, then HKDF-SHA-256 and AES-256-GCM; see
[Identity](docs/identity.md#recovery)). It publishes that encrypted copy to the relay, together with the authenticator
secret itself as the **recovery gate**. The relay hands the encrypted copy out only for a valid authenticator code,
with limits per `@nick` (3 a minute, 10 a day, a lock after 5 failures in a row that grows from 15 minutes to 24
hours) and per IP address. The phrase never leaves your devices. You can bring an account back with these three
things in the desktop, Android or web app.

What different attackers can do:

| Attacker has | Result |
| --- | --- |
| Your phrase only | Nothing, unless they also produce a current authenticator code: the relay will not release the encrypted copy, and guessing 6-digit codes is cut off by the attempt limits. |
| Your authenticator only | The encrypted copy, which they must then crack by guessing your phrase offline. |
| Your phrase and a current code | Your account key and your authenticator secret: a full recovery. |
| Control of the relay (its operator, or someone who breaks into it) | Both the encrypted copy and the authenticator secret, so the gate does not stop them. They can guess your phrase offline, at the cost of 600,000 PBKDF2 iterations per guess. A weak phrase falls; a long, unique one holds. The relay cannot learn the phrase otherwise. |

Whoever obtains your account key can sign a device map that adds a device of theirs. Your other devices treat devices
in that map as yours and mirror your chats and contacts to them, contacts who look you up again add it as one of your
devices, and it can open backups encrypted with the account key. The apps accept any phrase of at least 12 characters
or 3 words, which is not enough against an offline attack: use a long phrase that you use nowhere else.

The attempt limits also mean that someone who knows your `@nick` can use up its daily recovery attempts or trigger a
lock, which delays a recovery of your own.

---

## The relay and what it stores

Every app uses a relay, a Cloudflare Worker with Durable Objects (`infra/relay/`), for what needs a meeting point:
the `@nick` directory, sealed sessions between networks, the mailbox, group slots and call signalling. On the same
local network, desktop and Android talk directly and need the relay only for the directory, the mailbox and group
slots. The relay authenticates devices by Ed25519 signature and forwards sealed envelopes it cannot open.

### What the relay stores

| Data | Purpose | Retention |
| --- | --- | --- |
| **`@nick` directory** | `@nick` → account key, signed device map, display name; or, for entries from before accounts, a device key | Indefinitely (an entry from before accounts that nobody refreshes for 180 days can be claimed by someone else) |
| **Recovery copy (optional)** | Account key and authenticator secret encrypted with your phrase, plus the authenticator secret as the recovery gate | Until replaced |
| **Mailbox** | Envelopes sealed to an offline device's mailbox key: up to 1,000 envelopes and 16 MiB per device, plus a group share of 500 envelopes and 8 MiB | Deleted when the device acknowledges them, or after 7 days |
| **Mailbox keys** | Each device's signed public mailbox key | Until the device publishes a new one |
| **Group slots** | Encrypted versions of each group's state (the last 32 per slot) | 90 days after the last write |
| **Encrypted channel archive (optional)** | For the [Telegram archive](infra/relay/TELEGRAM.md): the Telegram chat id and an index of the encrypted records stored there | Until deleted |
| **Nearby discovery** | Presence of devices with nearby discovery on (see above); for the 70 km setting, also the position Cloudflare estimates, rounded to 0.1° | 65 seconds |
| **Web sign-in** | QR sign-in challenges and the session tokens they produce | Challenges expire after 2 minutes; tokens are not expired by the relay |
| **Daily quotas and attempt limits** | Counters per device, per `@nick` and per IP address | A minute to a day, depending on the counter |

On the live relay path nothing is stored: a packet for a device that is not connected is dropped, and the sender
retries or seals it into the mailbox.

### What the relay cannot see

- **Message and file content** sent through sealed sessions, the mailbox or group slots.
- **Private keys:** they never leave the device; the relay sees only public keys.
- **Your recovery phrase.** It does hold the authenticator secret (see [Account recovery](#account-recovery)).

### Web versus native

| Aspect | Desktop and Android | Web |
| --- | --- | --- |
| Key storage | Keychain, DPAPI or Secret Service; Android Keystore | IndexedDB in the browser, no OS keychain or biometrics |
| LAN transfer | Direct (HTTPS with pinned certificates) | Not available |
| Relay sessions | P-256 + ML-KEM-768 | The same, with ML-KEM from a vendored library; browsers without Ed25519 in WebCrypto cannot hold sessions |
| Second factor and recovery phrase | Set up here | Not available; you can still recover an account in the browser |

---

## Cryptographic architecture

### Primitives

| Component | Algorithm | Where |
| --- | --- | --- |
| Device and account identity | Ed25519 (RFC 8032) | Node `crypto`, WebCrypto, BouncyCastle |
| LAN TLS certificates | ECDSA P-256, self-signed, pinned | Node `https`, Android Keystore |
| Relay session key exchange | Ephemeral P-256 ECDH, plus ML-KEM-768 (FIPS 203) when both sides support it | Node `crypto`, WebCrypto + vendored `@noble/post-quantum`, BouncyCastle |
| Mailbox key exchange | X25519 (RFC 7748) + ML-KEM-768 | Same |
| Key derivation | HKDF-SHA-256 (RFC 5869); PBKDF2-SHA-256 for the recovery phrase | Same |
| Symmetric encryption | AES-256-GCM, 16-byte tags, random 12-byte nonces | Same |
| Hashing | SHA-256 | Same |
| Authenticator codes | TOTP (RFC 6238), HMAC-SHA-1, 6 digits | `otpauth`, WebCrypto on the relay |

### Key files

- `core/identity.js` — device keys, vault, TLS certificate, authenticator codes
- `core/account.js`, `core/account-map.js` — account key, recovery wrap, signed device map
- `core/remote-crypto.js` — sealed relay sessions (P-256 + optional ML-KEM-768)
- `core/mailbox-crypto.js` — mailbox envelopes (X25519 + ML-KEM-768)
- `core/group-state.js` — signed group state chain and group keys
- `core/transport.js`, `core/peer-routes.js` — LAN requests and their signatures
- `core/local-vault.js`, `core/secret-store.js` — keys at rest
- `core/ephemeral-secrets.js` — secrets passed between your devices by agents
- `infra/relay/directory.js` — directory and recovery rules on the relay

---

## Application hardening

### Electron (desktop)

- `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` for every window.
- The screen reaches the core through a local server on `127.0.0.1` that checks the `Host` and `Origin` headers and a
  per-session token, and sends a strict Content-Security-Policy, `frame-ancestors 'none'` and
  `Referrer-Policy: no-referrer`.
- The local media proxy refuses private and local addresses (after DNS resolution).

### Web

- Third-party embeds that are not known players load in a sandboxed iframe.
- The device key is a non-extractable WebCrypto key.

---

## Dependencies and known vulnerabilities

Run `npm audit` for the current status. Vulnerabilities in build-only dependencies (such as `electron-builder`) do not
affect the runtime of the distributed app, but they should be updated regularly. Dependabot proposes npm, Gradle and
GitHub Actions updates every week.

---

## Development practices

- Tokens and secrets must never be committed. Use environment variables or the operating system's secure storage.
- GitHub Actions are pinned to full commit SHAs and workflows get read-only tokens unless a job needs more.
- CI rejects tracked files that look like private data or build material (`scripts/check-public-tree.mjs`).
- Releases publish SHA-256 checksums (`SHA256SUMS`) for their files.
- Cryptographic code should follow the principle of least privilege and zeroize secrets after use.

---

## Verifying a release

Every GitHub release includes a `SHA256SUMS` file with the SHA-256 of each release file (and a `.sha256` next to each
one). Download the file you want and `SHA256SUMS` from the same release, then check them (replace the file name):

```bash
curl -LO https://github.com/tanoy2k/via-p2p/releases/latest/download/SHA256SUMS
curl -LO https://github.com/tanoy2k/via-p2p/releases/latest/download/Via-VERSION-PLATFORM.EXT

# macOS / Linux: prints "Via-VERSION-PLATFORM.EXT: OK" on success
grep ' Via-VERSION-PLATFORM.EXT$' SHA256SUMS | shasum -a 256 -c -
```

```powershell
# Windows PowerShell: prints True on success
$name = 'Via-VERSION-win-x64.exe'
$expected = ((Select-String -Path SHA256SUMS -Pattern $name -SimpleMatch).Line -split '\s+')[0]
(Get-FileHash $name -Algorithm SHA256).Hash.ToLower() -eq $expected
```

`scripts/install.sh` runs the same check automatically and installs nothing if it fails. It installs on Apple Silicon
Macs and on x64 Linux; on an Intel Mac it stops, because releases are built for Apple Silicon only.

> **Note:** the macOS and Windows binaries are currently **not signed** with verified developer certificates. macOS
> shows an "unidentified developer" warning that you can bypass with right-click → Open. This does not affect E2EE,
> but it means that, beyond the checksum, nothing proves the binary comes from the project's maintainers.

---

## Contact

- **Security:** [GitHub private vulnerability reporting](https://github.com/tanoy2k/via-p2p/security/advisories/new)
- **Everything else:** [GitHub issues](https://github.com/tanoy2k/via-p2p/issues)
