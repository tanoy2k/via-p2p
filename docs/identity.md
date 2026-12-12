# Identity

How Vía names people and devices, how it proves who is who without a central authority, and how an account comes
back after a lost device. The code lives in `core/account.js`, `core/account-map.js`, `core/identity.js` and
`infra/relay/directory.js`. Android implements the same rules in `AccountCrypto.java`, which is checked against the
Node code and shared vectors. The browser runs `core/account-map.js` itself, with its own account code in
`renderer/v2/modules/web-account.js` (not covered by those cross-checks).

## Principles

1. **`@nick` is the person.** An account belongs to a person. Devices and agents act on its behalf.
2. **No friction to start.** A name and a `@nick` are enough. Nothing has to be configured before there is something
   to lose.
3. **Humans see names, software checks keys.** People share `@ana` or a link such as `https://…/@ana`, never a hash.
   Underneath, every claim is a signature by a key. Fingerprints appear only in verification screens.
4. **No server decides identities.** The relay stores and forwards signed records and checks signatures; clients
   verify the signatures again.

## Keys

### Account key

- Ed25519, generated at random on the account's first device.
- `accountId = sha256(SPKI DER)` in hex.
- Signs only two things: the **device map** and the **`@nick` claim**. It is never used for messages.
- Held only by the device that created the account and by devices where it was recovered with the phrase; linked
  devices do not receive it. On desktop and Android it is stored encrypted in the device vault (see
  [Cryptography](cryptography.md#keys-at-rest)).
- An account created in the web app keeps its account key in that browser's IndexedDB as an extractable key. The
  browser publishes no recovery copy, cannot approve new devices, and signing out deletes the key, so such an account
  cannot be recovered.

### Device keys

- Each device has its own Ed25519 key; its id is `sha256(SPKI DER)` in hex. Each device signs with **its own** key, so
  a device id cannot be copied to another machine.
- The map format also allows P-256 keys. Browsers without Ed25519 in WebCrypto use a P-256 software key
  (`alg: "p256"`, `protection: "software"`); such a browser can be listed in the map but cannot hold sealed sessions.
  The format also allows `protection: "hardware"`, for keys kept in a Secure Enclave, a TPM or Android StrongBox.
  **Hardware-backed device keys are planned, not implemented**: today device keys are software keys protected by the
  OS keychain.

### Signed device map

The account key signs the list of devices that belong to the account:

```json
{
  "v": 1,
  "account": "<SPKI base64 of the account key>",
  "nick": "ana",
  "version": 7,
  "issuedAt": 0,
  "devices": [
    { "id": "<sha256 SPKI DER hex>", "key": "<SPKI base64>", "alg": "ed25519",
      "name": "Laptop", "platform": "darwin", "protection": "software", "addedAt": 0 }
  ]
}
```

- Signature over `"via-devices-v1\n" + canonical JSON` (keys sorted, no whitespace).
- At most **5 devices** per account.
- `version` only grows. A device or contact that has seen version *n* rejects anything older (no rollback).
- Agents do not take a device slot; they act through a device of the account (see [MCP](mcp.md)).

## The `@nick` directory

The relay keeps a directory: `@nick → { account, signed device map, encrypted recovery copy (optional) }`.

- **First come, by signature.** The first valid claim, signed by an account key over
  `"via-account-v1\n{nick}\n{ts}\n{mapVersion}"`, takes the `@nick`.
- **Only the same account can change it**, and only with a device map version that is not older than the published
  one.
- **Clients verify, but do not pin contacts yet.** A lookup is checked against the account key in the same answer,
  so a contact's device list must be signed by that account. Vía does not yet remember a contact's account key or
  warn if a `@nick` later points to another account; only groups pin each member's account (see
  [Groups](groups.md)). Your own devices check your own map against your account key.
- Devices publish again when the `@nick`, the display name or the map changes, and every 6 hours.
- **Older entries.** Before accounts existed, a device published its `@nick` signed with its own key. Such an entry
  moves to an account only when that same device key signs the hand-over; an entry nobody refreshed for 180 days can be
  claimed by someone else.
- **Limits.** New accounts are rate-limited per IP address (2 per minute, 5 per day) to slow down squatting.

What a lookup returns: the `@nick`, the display name, the account key and signed map (or the legacy device key), a
`verified` flag that means "proven by an account", and whether a recovery copy exists. Anyone can look up a `@nick`.

## Linking a new device

1. The new device creates its key and shows a QR code. Between native apps, the QR carries its key and name, and
   both screens then show the same 12-character code derived from both devices' keys. On the web, the relay issues a
   sign-in challenge and the QR is `via://web-login?id=…&code=…&host=…&wid=…&wpub=…&wname=…`, where `code` is a random
   6-character code.
2. A device that holds the account key scans it, and the person confirms that the codes match (for the web, the
   approving device also shows a 12-hex-digit fingerprint of the browser's key). If the account has a second factor,
   it is asked as well.
3. The account key signs version *n + 1* of the map with the new device and publishes it.
4. The new device looks the `@nick` up, **verifies the published map and that it contains its own key**, and only
   then adopts the account. A forged approval from someone without the account key cannot pull it into an account.
5. History and contacts then arrive over the encrypted device sync. See [Sync](sync.md#5-linking-a-device-with-a-qr-code).

The approval itself carries only what the new device needs (`id`, `code`, keys, `@nick`, names, `linked: true`), never
contacts, channels or tokens, because it travels through the web host and the relay.

**Removing a device:** from another device with the account key, publish a new map version without it. Contacts and
the relay accept the higher version, and the removed device loses access to anything that checks the map (for
example, channels hosted by your other devices).

## Recovery

Recovery needs three things: the **`@nick`**, the **recovery phrase** and a current **code from the authenticator
app**. Nobody has to copy the authenticator secret around.

When you set a recovery phrase, your device wraps the account key and the authenticator secret with the phrase:

```text
k1   = PBKDF2-SHA-256(normalized phrase, random 16-byte salt, 600,000 iterations, 32 bytes)
kw   = HKDF-SHA-256(ikm = k1, salt = accountId, info = "via-account-wrap-v1", 32 bytes)
blob = AES-256-GCM(kw, random 12-byte nonce, JSON { k: account key PKCS#8, totp: authenticator secret }, aad = accountId)
```

The device publishes the blob with its account claim, together with the authenticator secret as a **recovery gate**.
The relay hands the blob out only in exchange for a valid authenticator code; the gate is never returned to anyone.
The recovered device decrypts the blob with the phrase and gets the same account key and the same authenticator.
Changing the phrase or the authenticator re-wraps the same key: the identity does not change.

- The phrase must be at least 12 characters or 3 words. That minimum is not enough against an offline attack.
- The phrase is set in the desktop or Android app. The web app can recover an account but cannot set or change a
  phrase.
- PBKDF2, HKDF and AES-GCM are available in Node, WebCrypto and Android without extra dependencies.

**What this protects against, and what not.** Someone who steals your phrase still needs your authenticator to get
the blob; someone who has your authenticator still needs the phrase to open it. **The relay itself, however, holds
both the gate and the blob**: against whoever operates the relay (or breaks into it), your account key is protected by
the phrase alone, through PBKDF2 with 600,000 iterations. Use a long phrase that you do not use anywhere else.
Whoever gets the account key can sign a device map that adds a device of theirs. [SECURITY.md](../SECURITY.md#account-recovery)
goes through each case.

### Attempt limits (enforced by the relay)

| Rule | Per minute | Per day | Lock |
| --- | --- | --- | --- |
| Recovery for one `@nick` | 3 | 10 | after 5 failures in a row |
| Recovery from one IP address | 6 | 30 | after 10 failures in a row |
| New accounts from one IP address | 2 | 5 | none |

Locks escalate from 15 minutes to 1 hour, 4 hours and 24 hours; the level resets 24 hours after the last lock. A
success clears the failure count. Someone who knows your `@nick` can use up its daily attempts or trigger a lock.

## Discovery

How people find each other, from most to least private:

1. **Direct exchange (default, no server):** QR code or invite link. Works even for people who are not in any
   directory.
2. **Nearby devices (on by default):** desktop and Android announce themselves on the LAN over UDP, and every 15
   seconds also post the same details to the relay, which lists them for about a minute to other devices behind the
   same public IP address. Both carry the device id, name, platform, `@nick` and display name in the clear; the relay
   entry also carries the public key and LAN address and port. Turning off nearby discovery in the settings stops
   both. See [Protocol](protocol.md#discovery).
3. **Within about 70 km (off by default, per device):** a person can turn on "Mostrarme a personas a menos de 70 km".
   While it is on, the relay also lists that device's display name, `@nick` and public key (no device id, platform or
   LAN address; the entry's id is the relay address, a hash of the public key) to other devices that turned it on too
   and whose requests Cloudflare geolocates within about 70 km. The area comes only from Cloudflare's geolocation of
   the request's IP address, rounded to 0.1°; nothing the client sends about its location is read. Devices that did
   not turn it on are neither listed nor shown the list, and one answer carries at most 20 people.
4. **`@nick` directory:** described above.

The apps do not show distances or GPS-based "people nearby": approximate distances allow trilateration of someone's
home. The 70 km list carries no distance and no position.

**Not implemented (design notes):**

- **Bluetooth LE proximity** with rotating tags.
- **Own-domain verification**, resolving `ana@example.com` through `https://example.com/.well-known/via.json`.
- **Contact discovery by email or phone** without exposing address books: never plain `SHA-256(email)` (trivially
  reversible); instead an OPRF-based blind lookup (RFC 9497) with strict rate limits, off by default, and every first
  contact arriving as a request.

## Who is calling

A call ring keeps the fields older versions read (`callerName`, a device label anyone can type; `withVideo`; `callId`) and adds
`auth: { v: 1, nick, account, key, alg, ts, sig }`: the caller's `@nick`, its account key (left out by older
single-key entries), the calling device's key and a signature by that **device** key (never the account key) over
`"via-call-ring-v1\n" + canonical({ callId, calleeNick, callerNick, ts, withVideo })`.

The callee checks it against its own `@nick` (never one taken from the ring), a timestamp within 2 minutes, and the
caller's signed device map from the directory (kept 10 minutes, read again once when the key is not in it) or a stored
contact of that `@nick` with that key. Only then does the screen show the contact, or "@nick · verificado" for someone
who is not one yet; anything else shows the device label as "sin verificar". "Agendar" after a call adds a verified
`@nick` as a real contact (the same as adding it by invite link). With "solo contactos" on, a verified stranger
leaves an invitation and an unverified ring is declined without one; a ring that could not be checked in time (1.5 s)
is neither rung nor declined, and the next re-ring asks again. Code: `ringMessage` and `verifyRing` in
`core/account-map.js` (`AccountCrypto` on Android).

On Android the native ring, which can sound before the screen is up, checks only offline (`Account.verifyRingLocal`):
a stored contact of that `@nick` with that key, or, for the account's own `@nick`, a key in its own signed device map.
It shows "@nick" only for such a ring, never "verificado", and with "solo contactos" on it rings only for a contact
or another device of the account. A ring that does not check there cannot end a live call.

"Verificado" covers the ring only: who rang, for which call. It does not cover the media stream. The offer and answer
that set up the call are not signed yet, so the DTLS fingerprint the media is encrypted to is not bound to the
caller's device key; signing it is planned.

## Separation on shared computers

- Each OS user has its own data folder and its own keychain entry, so two people with separate OS accounts on the same
  computer have fully separate Vía identities.
- On a shared OS account, anyone who can open Vía sees your chats. Sensitive actions still ask for the second factor
  if you set one up, but there is no separate app lock yet.

## Post-quantum note

Identity signatures (Ed25519, and P-256 when hardware keys arrive) are **not** post-quantum. Signing the device map
with Ed25519 plus ML-DSA-65 is a possible next step. Session encryption is covered in [Cryptography](cryptography.md).
